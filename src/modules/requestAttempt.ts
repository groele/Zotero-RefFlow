export type TransportOptions = {
  responseType?: string;
  headers?: Record<string, string>;
  body?: string;
};

export function serverDelay(response: any, now: number): number {
  const header = response.getResponseHeader?.("Retry-After")?.trim();
  const value = !header ? 0 : /^\d+(?:\.\d+)?$/.test(header)
    ? Number(header) * 1000 : Date.parse(header) - now;
  let delay = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (response.status === 429) {
    const remaining = response.getResponseHeader?.("X-RateLimit-Remaining");
    const reset = Number(response.getResponseHeader?.("X-RateLimit-Reset"));
    if (remaining != null && remaining !== "" && Number(remaining) === 0 && Number.isFinite(reset) && reset > 0)
      delay = Math.max(delay, reset * 1000);
  }
  return Math.min(delay, Number.MAX_SAFE_INTEGER - now);
}

/** A single physical attempt. Never hold a scheduler permit across backoff. */
export async function requestAttempt(
  method: "GET" | "POST", url: string, options: TransportOptions, timeout: number,
  signal: AbortSignal, onTimeout: () => void,
) {
  if (signal.aborted) {
    const error = new Error("Request cancelled");
    error.name = "AbortError";
    throw error;
  }
  let cancel: (() => void) | undefined;
  let stopped = false;
  let timer: ReturnType<typeof globalThis.setTimeout> | undefined;
  let stop!: () => void;
  const cancelTransport = () => {
    const fn = cancel;
    cancel = undefined;
    // Host cleanup errors must never block settlement of the local deadline.
    try { fn?.(); } catch { /* The native channel may already have closed. */ }
  };
  const cancelled = new Promise<never>((_, reject) => {
    const finish = (timeoutReached: boolean) => {
      if (stopped) return;
      stopped = true;
      if (timeoutReached) onTimeout();
      const error = new Error(timeoutReached ? "Request timeout" : "Request cancelled");
      error.name = timeoutReached ? "TimeoutError" : "AbortError";
      reject(error);
      cancelTransport();
    };
    stop = () => finish(false);
    signal.addEventListener("abort", stop, { once: true });
    timer = globalThis.setTimeout(() => finish(true), timeout);
  });
  try {
    const request = Zotero.HTTP.request(method, url, {
      responseType: options.responseType || "json",
      headers: options.headers,
      body: options.body,
      timeout,
      noCache: false,
      successCodes: false,
      errorDelayMax: 0,
      noRetryOnThrottle: true,
      cancellerReceiver: (fn: () => void) => {
        cancel = fn;
        if (stopped || signal.aborted) cancelTransport();
      },
    } as any);
    return await Promise.race([request, cancelled]);
  } finally {
    globalThis.clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}
