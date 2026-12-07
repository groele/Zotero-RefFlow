import { config } from "../../package.json";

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

function defaultTransport(): ProbeTransport {
  return {
    async fetch(url, init) {
      const fn = (globalThis as any).fetch as ((u: string, o?: any) => Promise<any>) | undefined;
      if (typeof fn === "function") {
        const res = await fn(url, { method: "GET", headers: init.headers, signal: init.signal });
        return { status: Number(res.status || 0), ok: Boolean(res.ok) };
      }
      const xhr = await (Zotero as any).HTTP.request("GET", url, {
        headers: init.headers,
        timeout: DEFAULT_TIMEOUT_MS,
        successCodes: false,
      });
      const status = Number(xhr?.status || 0);
      return { status, ok: status >= 200 && status < 300 };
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
    const url = key
      ? `https://api.openalex.org/works/https://doi.org/${PROBE_DOI}?select=id&api_key=${encodeURIComponent(key)}`
      : `https://api.openalex.org/works/https://doi.org/${PROBE_DOI}?select=id`;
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
  const transport = options?.transport ?? defaultTransport();
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  options?.signal?.addEventListener("abort", onAbort, { once: true });
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const res = await transport.fetch(url, { headers, signal: controller.signal });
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
    const aborted = controller.signal.aborted || error?.name === "AbortError";
    return {
      provider,
      ok: false,
      status: 0,
      latencyMs,
      code: aborted && !options?.signal?.aborted ? "timeout" : "network",
      authenticated,
    };
  } finally {
    globalThis.clearTimeout(timer);
    options?.signal?.removeEventListener("abort", onAbort);
  }
}
