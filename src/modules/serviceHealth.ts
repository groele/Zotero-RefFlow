import { config } from "../../package.json";
import { runFlowNetwork } from "./flowNetwork";
import { requestAttempt, serverDelay } from "./requestAttempt";

export type ServiceProviderId = "openalex" | "semanticscholar" | "crossref" | "unpaywall";

export interface ServiceProbeResult {
  provider: ServiceProviderId;
  ok: boolean;
  status: number;
  latencyMs: number;
  code: "ok" | "rate-limited" | "unauthorized" | "timeout" | "network" | "missing-config";
  authenticated: boolean;
}

const PROBE_DOI = "10.1038/nature12373";
const DEFAULT_TIMEOUT_MS = 8000;

export interface ProbeTransport {
  fetch(url: string, init: { headers?: Record<string, string>; signal?: AbortSignal }): Promise<{ status: number; ok?: boolean }>;
}

async function untilStopped<T>(signal: AbortSignal, start: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  let abort!: () => void;
  const stopped = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
  });
  try {
    const response = await Promise.race([start(), stopped]);
    signal.throwIfAborted();
    return response;
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

function defaultTransport(signal: AbortSignal, deadline: number): ProbeTransport {
  return {
    fetch(url, init) {
      const endpoint = new URL(url);
      const privateRequest = Boolean(init.headers?.["x-api-key"] || init.headers?.Authorization);
      return runFlowNetwork(endpoint.origin, signal, deadline, async defer => {
        const win = Zotero.getMainWindow?.() as unknown as { fetch?: typeof globalThis.fetch } | undefined;
        const send = typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : win?.fetch?.bind(win);
        if (send) {
          const response = await untilStopped(signal, () => send(url, {
            method: "GET", headers: init.headers, signal, credentials: "omit",
            referrerPolicy: "no-referrer", redirect: "error", cache: "no-store",
          }));
          try {
            const delay = serverDelay({ status: response.status, getResponseHeader: (name: string) => response.headers?.get(name) }, Date.now());
            defer(response.status, delay || 1000);
            return { status: response.status };
          } finally {
            void response.body?.cancel().catch(() => {});
          }
        }
        // The desktop HTTP logger may include the full request URL and headers.
        if (privateRequest || endpoint.searchParams.has("email"))
          throw new Error("Private probe transport unavailable");
        const xhr = await requestAttempt("GET", url, { responseType: "text", headers: init.headers },
          Math.max(1, deadline - Date.now()), signal, () => {});
        defer(xhr.status, serverDelay(xhr, Date.now()) || 1000);
        return { status: xhr.status };
      }, privateRequest);
    },
  };
}

export function buildProbeRequest(provider: ServiceProviderId): {
  url: string;
  headers: Record<string, string>;
  authenticated: boolean;
} {
  const pref = (name: string) => String(Zotero.Prefs.get(`${config.addonRef}.${name}`) || "").trim();
  const headers: Record<string, string> = { Accept: "application/json" };

  if (provider === "openalex") {
    const key = pref("openAlexKey");
    if (key) headers.Authorization = `Bearer ${key}`;
    const url = `https://api.openalex.org/works/https://doi.org/${PROBE_DOI}?select=id`;
    return { url, headers, authenticated: Boolean(key) };
  }

  if (provider === "semanticscholar") {
    const key = pref("semanticScholarKey");
    if (key) headers["x-api-key"] = key;
    return {
      url: `https://api.semanticscholar.org/graph/v1/paper/DOI:${PROBE_DOI}?fields=paperId`,
      headers,
      authenticated: Boolean(key),
    };
  }

  if (provider === "unpaywall") {
    const email = pref("unpaywallEmail") || "refflow@users.noreply.github.com";
    return {
      url: `https://api.unpaywall.org/v2/${PROBE_DOI}?email=${encodeURIComponent(email)}`,
      headers,
      authenticated: Boolean(pref("unpaywallEmail")),
    };
  }

  return {
    url: `https://api.crossref.org/works/${PROBE_DOI}?select=DOI`,
    headers,
    authenticated: false,
  };
}

export async function probeServiceHealth(
  provider: ServiceProviderId,
  options?: { timeoutMs?: number; signal?: AbortSignal; transport?: ProbeTransport },
): Promise<ServiceProbeResult> {
  const { url, headers, authenticated } = buildProbeRequest(provider);
  const timeoutMs = Math.max(1000, options?.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const controller = new AbortController();
  if (options?.signal?.aborted) controller.abort();
  const onAbort = () => controller.abort();
  options?.signal?.addEventListener("abort", onAbort, { once: true });
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const transport = options?.transport ?? defaultTransport(controller.signal, startedAt + timeoutMs);
    const res = await untilStopped(controller.signal, () => transport.fetch(url, { headers, signal: controller.signal }));
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const status = res.status;
    if (status >= 200 && status < 300) {
      return { provider, ok: true, status, latencyMs, code: "ok", authenticated };
    }
    if (status === 429) {
      return { provider, ok: false, status, latencyMs, code: "rate-limited", authenticated };
    }
    if (status === 401 || status === 403) {
      return { provider, ok: false, status, latencyMs, code: "unauthorized", authenticated };
    }
    return { provider, ok: false, status, latencyMs, code: "network", authenticated };
  } catch (error: any) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const aborted = controller.signal.aborted || error?.name === "AbortError" || error?.name === "TimeoutError";
    const status = !aborted && [429, 503].includes(error?.status) ? Number(error.status) : 0;
    return {
      provider,
      ok: false,
      status,
      latencyMs,
      code: status === 429 ? "rate-limited" : aborted && !options?.signal?.aborted ? "timeout" : "network",
      authenticated,
    };
  } finally {
    globalThis.clearTimeout(timer);
    options?.signal?.removeEventListener("abort", onAbort);
  }
}
