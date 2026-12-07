import { getString } from "../utils/locale";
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

function makeInteractiveCard(doc: Document, className: string, onClick: () => void): HTMLDivElement {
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
  const venueCounts = new Map<string, { display: string; count: number }>();
  const authorCounts = new Map<string, { display: string; count: number }>();

  for (const ref of refs) {
    if (ref._item) inLibrary++;
    if (ref.isOA || ref.oaUrl) oaCount++;
    if (ref.identifiers?.DOI) doiCount++;
    if ((ref.mentionCount || 0) >= 1) anyMentionCount++;
    if ((ref.mentionCount || 0) >= 2) multiMentionCount++;
    if (Number((ref as any).citationCount || 0) >= 50) highCitedCount++;

    const y = Number(String(ref.year || "").match(/\b(19|20)\d{2}\b/)?.[0] || 0);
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
    yearBuckets: buckets,
    topVenues,
    topAuthors,
  };
}

export class ReferenceInsightsDrawer {
  public readonly root?: HTMLDetailsElement;
  private summaryBrief?: HTMLElement;
  private bodyWrap?: HTMLElement;
  private lastRefs: ItemBaseInfo[] = [];

  constructor(
    private doc: Document,
    private getSearchValue: () => string,
    private onToggleQueryToken: (token: string) => void,
    private onStateChange?: (open: boolean) => void,
  ) {
    if (typeof doc?.createElement !== "function") return;
    const details = doc.createElement("details");
    details.className = "refflow-insights-panel";
    details.hidden = true;
    details.open = false;

    const summary = doc.createElement("summary");
    summary.className = "refflow-insights-summary";
    const titleSpan = doc.createElement("span");
    titleSpan.textContent = getString("insights-summary-title") || "Literature Insights";
    const briefSpan = doc.createElement("span");
    briefSpan.className = "refflow-insights-brief";
    summary.append(titleSpan, briefSpan);

    const body = doc.createElement("div");
    body.className = "refflow-insights-body";

    details.append(summary, body);
    details.addEventListener?.("toggle", () => {
      if (details.open) this.renderBody();
      this.onStateChange?.(details.open);
    });

    this.root = details;
    this.summaryBrief = briefSpan;
    this.bodyWrap = body;
  }

  public isOpen(): boolean {
    return Boolean(this.root?.open);
  }

  public toggle(force?: boolean): void {
    if (!this.root) return;
    const next = force !== undefined ? force : !this.root.open;
    this.root.open = next;
    if (next) this.renderBody();
    this.onStateChange?.(next);
  }

  public sync(refs: ItemBaseInfo[]): void {
    this.lastRefs = refs;
    const root = this.root;
    if (!root) return;
    if (refs.length === 0) {
      root.hidden = true;
      return;
    }
    root.hidden = false;

    const stats = computeBibliographyAnalytics(refs);
    const pct = stats.total ? Math.round((stats.inLibrary / stats.total) * 100) : 0;
    const inLibBase = getString("toolbar-filter-imported") || "In Lib";
    const oaBase = getString("toolbar-filter-oa") || "OA";
    if (this.summaryBrief) {
      this.summaryBrief.textContent = `· ${inLibBase} ${stats.inLibrary}/${stats.total} (${pct}%) · ${oaBase} ${stats.oaCount} · DOI ${stats.doiCount}`;
    }
    if (root.open) {
      this.renderBody(stats);
    }
  }

  private renderBody(precomputed?: BibliographyAnalytics): void {
    const container = this.bodyWrap;
    const refs = this.lastRefs;
    if (!container || !refs.length) return;
    container.replaceChildren();

    const stats = precomputed || computeBibliographyAnalytics(refs);
    const currentQ = this.getSearchValue();

    // 1. 4-Column Unclipped KPI Grid (auto-switches 4th card to High-Cited >=50 when PDF mentions are absent)
    const kpiGrid = this.doc.createElement("div");
    kpiGrid.className = "refflow-insights-kpis";
    const addKpi = (val: string, lbl: string, token: string, tip: string) => {
      const card = makeInteractiveCard(
        this.doc,
        currentQ.includes(token) ? "refflow-kpi-card is-active" : "refflow-kpi-card",
        () => this.onToggleQueryToken(token),
      );
      card.title = tip;
      const v = this.doc.createElement("span");
      v.className = "refflow-kpi-val";
      v.textContent = val;
      const l = this.doc.createElement("span");
      l.className = "refflow-kpi-lbl";
      l.textContent = lbl;
      card.append(v, l);
      kpiGrid.append(card);
    };
    const pct = stats.total ? Math.round((stats.inLibrary / stats.total) * 100) : 0;
    const inLibBase = getString("toolbar-filter-imported") || "In Lib";
    addKpi(`${stats.inLibrary}/${stats.total}`, `${inLibBase} (${pct}%)`, "inlib:true", `${inLibBase}: ${stats.inLibrary} / ${stats.total} (${pct}%)`);
    addKpi(String(stats.oaCount), getString("toolbar-filter-oa") || "OA", "oa:true", `Open Access: ${stats.oaCount} / ${stats.total}`);
    addKpi(String(stats.doiCount), "DOI", "doi:true", `DOI: ${stats.doiCount} / ${stats.total}`);
    if (stats.anyMentionCount > 0) {
      const mLabel = getString("insights-core-mentions") || "Cited ≥2×";
      addKpi(String(stats.multiMentionCount), mLabel, "mentions:>=2", `${mLabel}: ${stats.multiMentionCount}`);
    } else {
      const cLabel = getString("insights-high-cited") || "Cited ≥50";
      addKpi(String(stats.highCitedCount), cLabel, "cited:>=50", `${cLabel}: ${stats.highCitedCount}`);
    }
    container.append(kpiGrid);

    // 2. Year Distribution Histogram (count on top, bar in middle, full year label on bottom — zero clipping)
    const maxBucket = Math.max(1, ...stats.yearBuckets.map((b) => b.count));
    if (stats.yearBuckets.some((b) => b.count > 0)) {
      const yearSec = this.doc.createElement("div");
      yearSec.className = "refflow-insights-sec";
      const head = this.doc.createElement("div");
      head.className = "refflow-insights-head";
      head.textContent = getString("insights-year-dist") || "Publication Timeline";
      const bars = this.doc.createElement("div");
      bars.className = "refflow-year-bars";
      for (const b of stats.yearBuckets) {
        const card = makeInteractiveCard(
          this.doc,
          currentQ.includes(b.query) ? "refflow-year-btn is-active" : "refflow-year-btn",
          () => this.onToggleQueryToken(b.query),
        );
        card.title = `${b.label}: ${b.count}`;
        const cnt = this.doc.createElement("span");
        cnt.className = "refflow-year-count";
        cnt.textContent = String(b.count);
        const track = this.doc.createElement("div");
        track.className = "refflow-year-track";
        const fill = this.doc.createElement("div");
        fill.className = "refflow-year-fill";
        fill.style.height = `${b.count ? Math.max(18, Math.round((b.count / maxBucket) * 100)) : 5}%`;
        track.append(fill);
        const lbl = this.doc.createElement("span");
        lbl.className = "refflow-year-lbl";
        lbl.textContent = b.label;
        card.append(cnt, track, lbl);
        bars.append(card);
      }
      yearSec.append(head, bars);
      container.append(yearSec);
    }

    // 3. Top Venues & Top Authors Facet Pills
    const appendFacets = (headingKey: string, fallback: string, items: FacetItem[]) => {
      if (!items.length) return;
      const sec = this.doc.createElement("div");
      sec.className = "refflow-insights-sec";
      const head = this.doc.createElement("div");
      head.className = "refflow-insights-head";
      head.textContent = getString(headingKey) || fallback;
      const wrap = this.doc.createElement("div");
      wrap.className = "refflow-facet-pills";
      for (const item of items) {
        const pill = makeInteractiveCard(
          this.doc,
          currentQ.includes(item.query) ? "refflow-facet-pill is-active" : "refflow-facet-pill",
          () => this.onToggleQueryToken(item.query),
        );
        pill.textContent = `${item.label} · ${item.count}`;
        pill.title = `${item.fullLabel} (${item.count})`;
        wrap.append(pill);
      }
      sec.append(head, wrap);
      container.append(sec);
    };

    appendFacets("insights-top-venues", "Top Venues", stats.topVenues);
    appendFacets("insights-top-authors", "Frequent Authors", stats.topAuthors);
  }

  public dispose(): void {
    this.root?.remove?.();
  }
}
