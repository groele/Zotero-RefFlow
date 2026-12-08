import CitationVerifier from "./verifier";
import type Views from "./views";
import type { OpenAlexWorkSummary } from "./openalex";
import { cacheReferenceResult } from "./referenceCache";
import { cacheEnabled } from "./cachePolicy";

export interface EnrichmentSummary {
  enrichedCount: number;
  doiResolvedCount: number;
  oaFoundCount: number;
}

export interface EnrichmentOptions {
  resolveMissingDOIs?: boolean;
  maxMissingLookups?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

function applyOpenAlexSummary(ref: ItemBaseInfo, summary: OpenAlexWorkSummary): boolean {
  let changed = false;
  if (summary.doi && !ref.identifiers?.DOI) {
    ref.identifiers = { ...(ref.identifiers || {}), DOI: summary.doi };
    if (!ref.url) ref.url = `https://doi.org/${summary.doi}`;
    changed = true;
  }
  if (typeof summary.citationCount === "number" && Number.isFinite(summary.citationCount)) {
    const prev = Number((ref as any).citationCount);
    if (!Number.isFinite(prev) || summary.citationCount > prev) {
      (ref as any).citationCount = summary.citationCount;
      changed = true;
    }
  }
  if (summary.isOA && !ref.isOA) {
    ref.isOA = true;
    changed = true;
  }
  if (summary.oaUrl && !ref.oaUrl) {
    ref.oaUrl = summary.oaUrl;
    changed = true;
  }
  if (summary.venue && (!ref.publicationVenue || summary.venue.length > String(ref.publicationVenue).length)) {
    ref.publicationVenue = summary.venue;
    changed = true;
  }
  if (summary.year && !ref.year) {
    ref.year = summary.year;
    changed = true;
  }
  if (!ref.authors?.length && summary.authors?.length) {
    ref.authors = [...summary.authors];
    changed = true;
  }
  if (summary.isRetracted && !ref.retraction?.isRetracted) {
    ref.retraction = { isRetracted: true, checked: true, reason: "OpenAlex retraction flag" };
    changed = true;
  }
  if (changed) {
    ref.enriched = true;
    const sources = Array.isArray(ref.sources) ? [...ref.sources] : ["PDF"];
    if (!sources.includes("OpenAlex")) sources.push("OpenAlex");
    ref.sources = sources;
  }
  return changed;
}

/**
 * Non-destructively enriches an extracted reference list in place with citation counts,
 * Open Access links, retraction flags, and verified missing DOIs while preserving
 * exact bibliography numbering, ordering, PDF page coordinates, and mention contexts.
 */
export async function enrichReferencesMetadata(
  views: Views,
  parent: Zotero.Item | undefined,
  references: ItemBaseInfo[],
  options: EnrichmentOptions = {},
): Promise<EnrichmentSummary> {
  const summary: EnrichmentSummary = { enrichedCount: 0, doiResolvedCount: 0, oaFoundCount: 0 };
  if (!references.length || options.signal?.aborted || views.isDisposed()) return summary;

  const api = views.utils.API;
  const withDoi: Array<{ ref: ItemBaseInfo; doi: string }> = [];
  const withoutDoi: ItemBaseInfo[] = [];

  for (const ref of references) {
    const doi = CitationVerifier.normalizeDOI(ref.identifiers?.DOI || "");
    if (doi) {
      ref.identifiers = { ...(ref.identifiers || {}), DOI: doi };
      withDoi.push({ ref, doi });
    } else if (options.resolveMissingDOIs !== false && (ref.title || "").trim().length >= 12 && (ref.authors?.length || ref.year)) {
      withoutDoi.push(ref);
    }
  }

  const maxMissing = Math.max(0, Math.min(20, options.maxMissingLookups ?? 12));
  const missingCandidates = withoutDoi.slice(0, maxMissing);
  const totalSteps = (withDoi.length ? 1 : 0) + missingCandidates.length;
  let completedSteps = 0;

  // Stage 1: Single-request batched OpenAlex DOI hydration + bounded Semantic Scholar fallback
  if (withDoi.length && typeof api?.openAlex?.hydrateByDOIs === "function") {
    const map = await api.openAlex.hydrateByDOIs(
      withDoi.map((x) => x.doi),
      options.signal,
    );
    if (options.signal?.aborted || views.isDisposed()) return summary;

    let s2Fallbacks = 0;
    for (const { ref, doi } of withDoi) {
      const hit = map.get(doi);
      if (hit) {
        const hadOA = Boolean(ref.isOA || ref.oaUrl);
        if (applyOpenAlexSummary(ref, hit)) {
          summary.enrichedCount++;
          if (!hadOA && (ref.isOA || ref.oaUrl)) summary.oaFoundCount++;
        }
      } else if (s2Fallbacks < 6 && typeof api?.semanticScholar?.byDOI === "function" && !options.signal?.aborted) {
        s2Fallbacks++;
        const s2Paper = await api.semanticScholar.byDOI(doi, options.signal).catch(() => undefined);
        if (s2Paper) {
          let changed = false;
          if (typeof s2Paper.citationCount === "number" && (ref as any).citationCount === undefined) {
            (ref as any).citationCount = s2Paper.citationCount;
            changed = true;
          }
          const pdfUrl = s2Paper.openAccessPdf?.url;
          if ((s2Paper.isOpenAccess || pdfUrl) && !ref.isOA) {
            ref.isOA = true;
            if (pdfUrl && !ref.oaUrl) ref.oaUrl = pdfUrl;
            summary.oaFoundCount++;
            changed = true;
          }
          if (changed) {
            ref.enriched = true;
            const sources = Array.isArray(ref.sources) ? [...ref.sources] : ["PDF"];
            if (!sources.includes("Semantic Scholar")) sources.push("Semantic Scholar");
            ref.sources = sources;
            summary.enrichedCount++;
          }
        }
      }
    }
    completedSteps++;
    options.onProgress?.(completedSteps, totalSteps);
  }

  // Stage 2: Strict identity-verified DOI & metric resolution for entries without printed DOIs (bounded concurrency)
  if (missingCandidates.length && typeof api?.resolveWork === "function") {
    let cursor = 0;
    const workerCount = Math.min(3, missingCandidates.length);
    const worker = async () => {
      while (cursor < missingCandidates.length) {
        if (options.signal?.aborted || views.isDisposed()) return;
        const ref = missingCandidates[cursor++];
        const resolved = await api.resolveWork(ref.title, ref.authors?.[0], ref.year, options.signal).catch(() => undefined);
        if (options.signal?.aborted || views.isDisposed()) return;
        if (resolved?.doi) {
          const normDoi = CitationVerifier.normalizeDOI(resolved.doi);
          if (normDoi) {
            const hadOA = Boolean(ref.isOA || ref.oaUrl);
            const rInfo: any = resolved.info || resolved;
            ref.identifiers = { ...(ref.identifiers || {}), DOI: normDoi };
            if (!ref.url) ref.url = `https://doi.org/${normDoi}`;
            const cited = typeof rInfo?.citationCount === "number" ? rInfo.citationCount : undefined;
            if (cited !== undefined && (ref as any).citationCount === undefined) {
              (ref as any).citationCount = cited;
            }
            const oaLink = resolved.oaUrl || rInfo?.oaUrl;
            if (oaLink && !ref.oaUrl) {
              ref.oaUrl = oaLink;
              ref.isOA = true;
            } else if (rInfo?.isOA) {
              ref.isOA = true;
            }
            const venue = rInfo?.primaryVenue || rInfo?.publicationVenue || rInfo?.venue;
            if (venue && !ref.publicationVenue) ref.publicationVenue = String(venue);
            ref.enriched = true;
            summary.enrichedCount++;
            summary.doiResolvedCount++;
            if (!hadOA && (ref.isOA || ref.oaUrl)) summary.oaFoundCount++;
          }
        }
        completedSteps++;
        options.onProgress?.(completedSteps, totalSteps);
      }
    };
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  // Persist enriched PDF snapshot back to per-paper cache when allowed, preserving existing metadata
  if (summary.enrichedCount > 0 && parent && cacheEnabled("PDF") && views.storage) {
    const sig = await views.pdfCacheSignature(parent).catch(() => "");
    if (sig && !options.signal?.aborted && !views.isDisposed()) {
      const prevRaw = typeof views.storage.getAsync === "function"
        ? await views.storage.getAsync(parent, "pdf").catch(() => undefined)
        : undefined;
      const prevSnap = prevRaw?.snapshot && typeof prevRaw.snapshot === "object" ? prevRaw.snapshot : undefined;
      const nextCache = cacheReferenceResult(
        {
          references,
          source: prevSnap?.source || "PDF",
          partial: prevSnap?.partial,
          expected: prevSnap?.expected,
          status: prevSnap?.status,
          attempts: prevRaw?.attempts ?? prevSnap?.attempts,
        },
        sig,
      ) as any;
      if (prevRaw?.attempts !== undefined || prevSnap?.attempts !== undefined) {
        nextCache.attempts = prevRaw?.attempts ?? prevSnap?.attempts;
      }
      if (prevRaw?.sourceEvidence !== undefined) {
        nextCache.sourceEvidence = prevRaw.sourceEvidence;
      }
      await views.storage.set(parent, "pdf", nextCache).catch(() => undefined);
    }
  }

  return summary;
}
