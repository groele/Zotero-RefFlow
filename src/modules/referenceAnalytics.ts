import { extractReferenceYear } from "./referenceSearch";
import { resolveJournalName } from "./referenceCardBadges";

export interface YearBucket {
  label: string;
  query: string;
  count: number;
}

export interface FacetItem {
  label: string;
  fullLabel: string;
  query: string;
  count: number;
}

export interface BibliographyAnalytics {
  total: number;
  inLibrary: number;
  oaCount: number;
  doiCount: number;
  anyMentionCount: number;
  multiMentionCount: number;
  highCitedCount: number;
  retractedCount: number;
  yearBuckets: YearBucket[];
  topVenues: FacetItem[];
  topAuthors: FacetItem[];
}

function extractSurnameDisplay(author: string): string {
  const cleaned = String(author || "").trim();
  if (!cleaned) return "";
  const comma = cleaned.indexOf(",");
  const raw = comma > 0 ? cleaned.slice(0, comma) : cleaned.split(/\s+/).pop() || "";
  return raw.replace(/[^\w\u00C0-\u024F\u4e00-\u9fa5-]/g, "").trim();
}

export function makeInteractiveCard(doc: Document, className: string, onClick: () => void): HTMLDivElement {
  const el = doc.createElement("div");
  el.className = className;
  el.setAttribute("role", "button");
  el.tabIndex = 0;
  el.addEventListener("click", onClick);
  el.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      onClick();
    }
  });
  return el;
}

/**
 * Computes zero-latency macro analytics across a loaded reference list.
 */
export function computeBibliographyAnalytics(refs: ItemBaseInfo[]): BibliographyAnalytics {
  const nowYear = Math.max(2025, new Date().getFullYear());
  const cut1 = nowYear - 2; // e.g. 2024-2026
  const cut2 = nowYear - 6; // e.g. 2020-2023
  const cut3 = nowYear - 11; // e.g. 2015-2019

  const buckets: YearBucket[] = [
    { label: `≤${cut3 - 1}`, query: `year:<=${cut3 - 1}`, count: 0 },
    { label: `${cut3}–${String(cut2 - 1).slice(-2)}`, query: `year:${cut3}-${cut2 - 1}`, count: 0 },
    { label: `${cut2}–${String(cut1 - 1).slice(-2)}`, query: `year:${cut2}-${cut1 - 1}`, count: 0 },
    { label: `${cut1}+`, query: `year:>=${cut1}`, count: 0 },
  ];

  let inLibrary = 0;
  let oaCount = 0;
  let doiCount = 0;
  let anyMentionCount = 0;
  let multiMentionCount = 0;
  let highCitedCount = 0;
  let retractedCount = 0;
  const venueCounts = new Map<string, { display: string; count: number }>();
  const authorCounts = new Map<string, { display: string; count: number }>();

  for (const ref of refs) {
    if (ref._item) inLibrary++;
    if (ref.isOA || ref.oaUrl) oaCount++;
    if (ref.identifiers?.DOI) doiCount++;
    if ((ref.mentionCount || 0) >= 1) anyMentionCount++;
    if ((ref.mentionCount || 0) >= 2) multiMentionCount++;
    if (Number((ref as any).citationCount || 0) >= 50) highCitedCount++;
    if (ref.retraction?.isRetracted) retractedCount++;

    const y = extractReferenceYear(ref.year);
    if (y >= cut1) buckets[3].count++;
    else if (y >= cut2) buckets[2].count++;
    else if (y >= cut3) buckets[1].count++;
    else if (y >= 1800) buckets[0].count++;

    const venue = resolveJournalName(ref);
    if (venue.length >= 2) {
      const key = venue.toLowerCase();
      const prev = venueCounts.get(key);
      if (prev) {
        prev.count++;
        if (venue.length > prev.display.length) prev.display = venue;
      } else {
        venueCounts.set(key, { display: venue, count: 1 });
      }
    }

    const seenAuthors = new Set<string>();
    for (const rawAuthor of (ref.authors || []).slice(0, 3)) {
      const surname = extractSurnameDisplay(rawAuthor);
      if (surname.length < 2) continue;
      const key = surname.toLowerCase();
      if (seenAuthors.has(key)) continue;
      seenAuthors.add(key);
      const prev = authorCounts.get(key);
      if (prev) prev.count++;
      else authorCounts.set(key, { display: surname, count: 1 });
    }
  }

  const topVenues: FacetItem[] = [...venueCounts.values()]
    .filter((v) => v.count >= 2 || (refs.length <= 15 && v.count >= 1))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((v) => ({
      label: v.display.length > 26 ? `${v.display.slice(0, 25)}…` : v.display,
      fullLabel: v.display,
      query: /\s/.test(v.display) ? `venue:"${v.display}"` : `venue:${v.display}`,
      count: v.count,
    }));

  const topAuthors: FacetItem[] = [...authorCounts.values()]
    .filter((a) => a.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((a) => ({
      label: a.display,
      fullLabel: a.display,
      query: `author:${a.display}`,
      count: a.count,
    }));

  return {
    total: refs.length,
    inLibrary,
    oaCount,
    doiCount,
    anyMentionCount,
    multiMentionCount,
    highCitedCount,
    retractedCount,
    yearBuckets: buckets,
    topVenues,
    topAuthors,
  };
}
