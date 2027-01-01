/**
 * 健壮的学术网络请求器 (Robust Academic HTTP Client)
 * 具备请求超时控制、429/503 指数退避自动重试、500项 LRU 内存容量限制与 RFC 5854 内容协商支持
 */

import {isFresh} from "./cachePolicy";
import { version, homepage } from "../../package.json";
import {encodeData,utf8Bytes} from "./jsonData";
import {SharedRequestScheduler} from './requestScheduler';
import { requestAttempt, serverDelay, type TransportOptions } from "./requestAttempt";
import { runFlowNetwork } from "./flowNetwork";

export interface RequestOptions { timeoutMs?: number; budgetMs?: number; retryDelayMs?: number; cacheTTL?: number; maxConcurrent?: number; maxQueued?: number; cacheMaxBytes?:number; cacheEntryMaxBytes?:number; }
interface Flight {promise:Promise<string | undefined>;controller:AbortController;consumers:number;settled:boolean;fresh:boolean;}

export default class Requests {
  private static scheduler=new SharedRequestScheduler();
  public static get sharedUsage(){return this.scheduler.usage;}
  private cache: Map<string, any> = new Map();
  private cacheTimes = new Map<string, number>();
  private cacheSizes=new Map<string,number>();
  private cacheBytes=0;
  private inFlight = new Map<string, Flight>();
  private controllers = new Set<AbortController>();
  private readonly MAX_CACHE_ENTRIES: number = 500;
  private options: Required<RequestOptions>;
  private active=0;
  private readonly lane = { waiting: 0, limit: 64 };
  private queue: Array<() => void> = [];
  private cancellers = new Set<() => void>();
  private disposed=false;
  private cacheGeneration=0;
  public lastFailure?: {status:number;endpoint:string;message:string;retryAfterMs?:number};
  private static cooldowns=new Map<string,{until:number;message:string}>();
  public readonly metrics={requests:0,cacheHits:0,deduplicated:0,retries:0,timeouts:0,cooldownHits:0,cancellations:0};

  constructor(options: RequestOptions={}) {
    this.lane.limit = options.maxQueued ?? 64;
    this.options={timeoutMs:15000,budgetMs:25000,retryDelayMs:600,cacheTTL:10*60*1000,maxConcurrent:4,maxQueued:64,cacheMaxBytes:8*1024*1024,cacheEntryMaxBytes:2*1024*1024,...options};
  }

  clearCache(): void {this.cacheGeneration++;this.cache.clear();this.cacheTimes.clear();this.cacheSizes.clear();this.cacheBytes=0;}
  private evictCache(key:string){this.cacheBytes-=this.cacheSizes.get(key)||0;this.cache.delete(key);this.cacheTimes.delete(key);this.cacheSizes.delete(key);}
  public get cacheUsage(){return {entries:this.cache.size,bytes:this.cacheBytes,maxBytes:this.options.cacheMaxBytes};}
  dispose(): void {
    this.disposed=true;
    for(const controller of this.controllers)controller.abort();
    for(const cancel of this.cancellers) cancel();
    this.cancellers.clear();this.clearCache();
    for(const resume of this.queue.splice(0)) resume();
  }

  private async limited<T>(run:()=>Promise<T>,signal:AbortSignal,deadline:number):Promise<T|undefined> {
    if(this.disposed||signal.aborted||Date.now()>=deadline) return undefined;
    if(this.active>=this.options.maxConcurrent) {
      if(this.queue.length>=this.options.maxQueued){this.lastFailure={status:0,endpoint:"scheduler",message:"Request queue capacity reached"};return undefined;}
      const admitted=await new Promise<boolean>(resolve=>{
        // Reserve the slot before waking the waiter, so a new arrival cannot
        // steal it between promise resolution and continuation.
        const cleanup=()=>{globalThis.clearTimeout(timer);signal?.removeEventListener('abort',abort);};
        const resume=()=>{cleanup();if(this.disposed||signal?.aborted){resolve(false);return;}this.active++;resolve(true);};
        const abort=()=>{const index=this.queue.indexOf(resume);if(index>=0)this.queue.splice(index,1);cleanup();resolve(false);};
        const timer=globalThis.setTimeout(()=>{this.metrics.timeouts++;abort();},Math.max(1,deadline-Date.now()));
        this.queue.push(resume);
        signal?.addEventListener('abort',abort,{once:true});
      });
      if(!admitted)return undefined;
    } else this.active++;
    try {return this.disposed||signal.aborted||Date.now()>=deadline?undefined:await run();}
    finally {this.active--;this.queue.shift()?.();}
  }

  /** A caller can cancel its subscription without aborting other panes' work. */
  private shared(
    cacheKey: string, cacheable: boolean, signal: AbortSignal | undefined,
    run: (signal: AbortSignal) => Promise<unknown>
  ): Promise<any> {
    const generation = this.cacheGeneration;
    const key = `${generation}:${cacheable ? 'cache' : 'fresh'}:${cacheKey}`;
    let flight=this.inFlight.get(key);
    const fresh = isFresh(signal);
    // Older subscribers keep their original promise, but only the latest
    // request can populate the cache. Concurrent refreshes still coalesce.
    if(flight?.controller.signal.aborted || (fresh && !flight?.fresh))flight=undefined;
    if(flight)this.metrics.deduplicated++;
    else {
      const Controller=globalThis.AbortController;
      const controller:AbortController=new Controller();
      flight={controller,consumers:0,settled:false,fresh,promise:Promise.resolve(undefined)};
      this.controllers.add(controller);
      const entry=flight;
      this.inFlight.set(key,entry);
      // Snapshot the transport result once. The cache only stores immutable text,
      // and each live subscriber parses its own copy without sharing Zotero items.
      entry.promise = run(controller.signal).then(value => {
        if (value === undefined || controller.signal.aborted || this.disposed) return undefined;
        const encoded = encodeData(value);
        if (encoded !== undefined && cacheable && generation === this.cacheGeneration && this.inFlight.get(key) === entry) {
          this.storeEncoded(cacheKey, encoded);
        }
        return encoded;
      }).finally(()=>{
        entry.settled=true;
        this.controllers.delete(controller);
        if(this.inFlight.get(key)===entry)this.inFlight.delete(key);
      });
    }
    const entry=flight;
    entry.consumers++;
    return new Promise((resolve,reject)=>{
      let finished=false;
      const cleanup=()=>{if(finished)return false;finished=true;signal?.removeEventListener('abort',abort);entry.consumers--;if(!entry.consumers&&!entry.settled)entry.controller.abort();return true;};
      const abort = () => {
        if (!cleanup()) return;
        this.metrics.cancellations++;
        // The last subscriber owns teardown. Wait until the cancellable transport
        // and both admission layers have released their permits before returning.
        if (!entry.consumers && !entry.settled)
          void entry.promise.then(() => resolve(undefined), () => resolve(undefined));
        else resolve(undefined);
      };
      signal?.addEventListener('abort',abort,{once:true});
      if(signal?.aborted)abort();
      entry.promise.then(encoded => {
        if (cleanup()) resolve(encoded === undefined ? undefined : JSON.parse(encoded));
      }, error => { if (cleanup()) reject(error); });
    });
  }

  /** Cooldowns are scoped to the origin and credential, not individual URLs. */
  private requestScope(url: string, headers: Record<string, string>) {
    const parsed = new URL(url);
    const credentials = Object.entries(headers)
      .filter(([name]) => /^(authorization|x-api-key|token|cookie)$/i.test(name))
      .map(([name, value]) => ["header", name.toLowerCase(), value]);
    parsed.searchParams.forEach((value, name) => {
      if (/^(api_?key|token|secretkey|access_token)$/i.test(name))
        credentials.push(["query", name.toLowerCase(), value]);
    });
    // Only the origin and privacy flag may reach the cross-plugin scheduler.
    const endpoint = parsed.origin;
    return { endpoint, privateRequest: credentials.length > 0, key: JSON.stringify([endpoint, credentials.sort()]) };
  }

  private coolingDown(key:string,url:string):boolean {
    const entry=Requests.cooldowns.get(key);
    if(!entry)return false;
    const remaining=entry.until-Date.now();
    if(remaining<=0){Requests.cooldowns.delete(key);return false;}
    this.metrics.cooldownHits++;
    this.lastFailure={status:429,endpoint:new URL(url).origin,message:entry.message,retryAfterMs:remaining};
    return true;
  }

  private pause(ms:number,signal?:AbortSignal):Promise<boolean> {
    return new Promise(resolve=>{
      const cleanup=()=>{globalThis.clearTimeout(timer);this.cancellers.delete(stop);signal?.removeEventListener('abort',stop);};
      const stop=()=>{cleanup();resolve(false);};
      const timer=globalThis.setTimeout(()=>{cleanup();resolve(true);},ms);
      this.cancellers.add(stop);
      signal?.addEventListener('abort',stop,{once:true});
      if(this.disposed||signal?.aborted)stop();
    });
  }

  // 遵守学术 API 规范的 Polite Headers
  private defaultHeaders: Record<string, string> = {
    "User-Agent": `ZoteroRefFlow/${version} (${homepage})`,
    "Accept": "application/json"
  };

  /**
   * 构造缓存键
   */
  private getCacheKey(method: string, url: string, extra?: any): string {
    return `${method}:${url}:${extra ? JSON.stringify(extra) : ""}`;
  }

  /**
   * 读取缓存项
   */
  public getCache(key: string): any {
    if (!this.cache.has(key)) {
      return undefined;
    }
    if(Date.now()-(this.cacheTimes.get(key)||0)>this.options.cacheTTL){this.evictCache(key);return undefined;}
    this.metrics.cacheHits++;
    const value = this.cache.get(key);
    // Map keeps insertion order, so delete/reinsert moves the hit to MRU.
    this.cache.delete(key);
    this.cache.set(key, value);
    return JSON.parse(value);
  }

  /**
   * 写入带容量上限的 LRU 缓存，防止内存无限膨胀
   */
  public setCache(key: string, value: any): void {
    if(this.disposed) return;
    const encoded=encodeData(value);
    if (encoded !== undefined) this.storeEncoded(key, encoded);
  }

  private storeEncoded(key: string, encoded: string): void {
    const bytes=utf8Bytes(encoded)+utf8Bytes(key);
    if(bytes>this.options.cacheEntryMaxBytes||bytes>this.options.cacheMaxBytes){if(this.cache.has(key))this.evictCache(key);return;}
    if (this.cache.has(key)) {
      this.evictCache(key);
    }
    while (this.cache.size >= this.MAX_CACHE_ENTRIES || this.cacheBytes+bytes>this.options.cacheMaxBytes) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey === undefined) break;
      this.evictCache(oldestKey);
    }
    this.cache.set(key, encoded);this.cacheSizes.set(key,bytes);this.cacheBytes+=bytes;
    this.cacheTimes.set(key,Date.now());
  }

  private async executeWithRetry(
    method: "GET" | "POST", url: string, options: TransportOptions,
    signal: AbortSignal, maxRetries: number, scope: ReturnType<Requests["requestScope"]>,
  ): Promise<any> {
    const { key, endpoint, privateRequest } = scope;
    const deadline = Date.now() + this.options.budgetMs;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const backoff = this.options.retryDelayMs * 2 ** attempt;
      // Admit only when the shared origin, credential and local client all have
      // capacity. Never hold a local permit while another plugin owns the origin.
      const result = await runFlowNetwork(endpoint, signal, deadline, defer =>
        this.limited(() => Requests.scheduler.run(key, async () => {
        if (this.coolingDown(key, url)) return;
        const timeout = Math.max(1, Math.min(this.options.timeoutMs, deadline - Date.now()));
        let status = 0;
        let retryAfter = 0;
        let timedOut = false;
        try {
          this.metrics.requests++;
          const res = await requestAttempt(method, url, options, timeout, signal, () => this.metrics.timeouts++);
          if (this.disposed || signal.aborted) return;
          status = res.status;
          if (status >= 200 && status < 300) {
            this.lastFailure = undefined;
            return { value: res.response !== undefined ? res.response : res.responseText };
          }
          retryAfter = serverDelay(res, Date.now());
        } catch (error: any) {
          if (this.disposed || signal.aborted || error?.name === "AbortError") return;
          status = Number(error?.status || error?.xmlhttp?.status || 0);
          timedOut = /timeout|timed out/i.test(String(error?.name) + " " + String(error?.message));
          if (error?.xmlhttp) retryAfter = serverDelay(error.xmlhttp, Date.now());
        }

        // Response bodies, raw exceptions and URL paths can contain credentials.
        const message = timedOut ? "Request timeout" : status ? "HTTP " + status : "Network error";
        this.lastFailure = { status, endpoint, message };
        let wait = Math.max(backoff, retryAfter);
        if (status === 429) {
          const now = Date.now();
          const until = Math.max(now + wait, Requests.cooldowns.get(key)?.until ?? 0);
          Requests.cooldowns.delete(key);
          if (Requests.cooldowns.size >= 128)
            Requests.cooldowns.delete(Requests.cooldowns.keys().next().value!);
          Requests.cooldowns.set(key, { until, message });
          wait = until - now;
          this.lastFailure.retryAfterMs = wait;
        }
        defer(status, wait);
        if (!timedOut && [0, 429, 500, 502, 503, 504].includes(status)) return { wait };
      }, deadline, signal, this.options.maxConcurrent), signal, deadline), privateRequest, {
        lane: this.lane,
        ready: () => this.active < this.options.maxConcurrent && Requests.scheduler.available(key, this.options.maxConcurrent),
      }).catch(error => {
        if (!signal.aborted) this.lastFailure = { endpoint, status: Number(error?.status || 0),
          retryAfterMs: error?.retryAfterMs, message: "Network admission unavailable" };
        return undefined;
      });
      if (!result || signal.aborted || this.disposed) return;
      if ("value" in result) return result.value;
      if (attempt >= maxRetries || Date.now() + result.wait >= deadline) return;
      this.metrics.retries++;
      if (!await this.pause(result.wait, signal)) return;
    }
  }

  /**
   * 发送 GET 请求
   */
  async get(url: string, responseType: string = "json", headers: Record<string, string> = {},signal?:AbortSignal): Promise<any> {
    if(this.disposed||signal?.aborted)return undefined;
    const cacheKey = this.getCacheKey("GET", url, { responseType, headers });
    if (isFresh(signal)) this.evictCache(cacheKey);
    const cached = this.getCache(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    const mergedHeaders = Object.assign({}, this.defaultHeaders, headers);
    const scope = this.requestScope(url, mergedHeaders);
    if (this.disposed || this.coolingDown(scope.key, url)) return undefined;
    return this.shared(cacheKey, true, signal, transportSignal =>
      this.executeWithRetry("GET", url, { responseType, headers: mergedHeaders }, transportSignal, 2, scope));
  }

  /**
   * 发送 POST 请求
   */
  async post(url: string, body: object | string = {}, responseType: string = "json", headers: Record<string, string> = {},signal?:AbortSignal,policy:{cache?:boolean}={}): Promise<any> {
    if(this.disposed||signal?.aborted)return undefined;
    const mergedHeaders = Object.assign({
      "Content-Type": "application/json"
    }, this.defaultHeaders, headers);
    // The caller may edit its filters before this request leaves the queue.
    const payload = typeof body === "string" ? body : JSON.stringify(body);
    const cacheKey = this.getCacheKey("POST", url, { body: payload, responseType, headers: mergedHeaders });
    const cacheable=policy.cache!==false;
    if (isFresh(signal)) this.evictCache(cacheKey);
    const cached = cacheable?this.getCache(cacheKey):undefined;
    if (cached !== undefined) {
      return cached;
    }
    const scope = this.requestScope(url, mergedHeaders);
    if (this.disposed || this.coolingDown(scope.key, url)) return undefined;
    return this.shared(cacheKey, cacheable, signal, transportSignal =>
      this.executeWithRetry("POST", url, { responseType, headers: mergedHeaders, body: payload }, transportSignal, 0, scope));
  }

  /**
   * 规范化 DOI 解析路径，保留斜杠并在必要时对特殊字符编码
   */
  formatDOIPath(doi: string): string {
    const cleanDOI = doi.trim().replace(/^https?:\/\/doi\.org\//i, "").replace(/^doi:\s*/i, "");
    return cleanDOI.split("/").map(seg => encodeURIComponent(seg)).join("/");
  }
}
