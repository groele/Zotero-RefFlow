import { getString } from "../utils/locale";
import {
  computeBibliographyAnalytics,
  makeInteractiveCard,
  type BibliographyAnalytics,
  type FacetItem,
  type YearBucket,
} from "./referenceAnalytics";

export { computeBibliographyAnalytics, type BibliographyAnalytics, type FacetItem, type YearBucket };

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
      const warn = stats.retractedCount > 0 ? ` · ⚠ ${getString("insights-retracted-warn", { args: { count: stats.retractedCount } }) || stats.retractedCount}` : "";
      this.summaryBrief.textContent = `· ${inLibBase} ${stats.inLibrary}/${stats.total} (${pct}%) · ${oaBase} ${stats.oaCount} · DOI ${stats.doiCount}${warn}`;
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
    const addKpi = (val: string, lbl: string, token: string, tip: string, progressPct?: number) => {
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
      if (progressPct !== undefined) {
        const bar = this.doc.createElement("div");
        bar.className = "refflow-kpi-progress";
        const fill = this.doc.createElement("div");
        fill.className = "refflow-kpi-progress-fill";
        fill.style.width = `${progressPct}%`;
        bar.append(fill);
        card.append(bar);
      }
      kpiGrid.append(card);
    };
    const pct = stats.total ? Math.round((stats.inLibrary / stats.total) * 100) : 0;
    const inLibBase = getString("toolbar-filter-imported") || "In Lib";
    addKpi(`${stats.inLibrary}/${stats.total}`, `${inLibBase} (${pct}%)`, "inlib:true", `${inLibBase}: ${stats.inLibrary} / ${stats.total} (${pct}%)`, pct);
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

    if (stats.retractedCount > 0) {
      const token = "retracted:true";
      const alertBtn = makeInteractiveCard(
        this.doc,
        currentQ.includes(token) ? "refflow-retracted-alert is-active" : "refflow-retracted-alert",
        () => this.onToggleQueryToken(token),
      );
      const label = getString("insights-retracted-warn", { args: { count: stats.retractedCount } }) || `${stats.retractedCount} retracted`;
      alertBtn.textContent = `⚠ ${label}`;
      alertBtn.title = getString("insights-retracted-filter-tip") || token;
      container.append(alertBtn);
    }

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
        const isPeak = b.count > 0 && b.count === maxBucket;
        const cls = ["refflow-year-btn", currentQ.includes(b.query) ? "is-active" : "", isPeak ? "is-peak" : ""].filter(Boolean).join(" ");
        const card = makeInteractiveCard(
          this.doc,
          cls,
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
