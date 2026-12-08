import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import { enrichReferencesMetadata } from "./referenceEnricher";
import { ReferenceInsightsDrawer } from "./referenceInsights";
import { createReferenceReadyCard } from "./referenceReadyState";

export interface ReferenceModeBarHost {
  views: Views;
  body: HTMLElement;
  resetPane: () => void;
  toggleInsights: () => void;
  isInsightsOpen: () => boolean;
  onEnriched: () => Promise<void>;
}

const MODES: ReadonlyArray<{ type: "References" | "Citations" | "Related"; l10n: string }> = [
  { type: "References", l10n: "cards-type-references" },
  { type: "Citations", l10n: "cards-type-citations" },
  { type: "Related", l10n: "cards-type-related" },
];

export class ReferenceModeBar {
  public readonly root?: HTMLElement;
  private tabButtons = new Map<string, HTMLButtonElement>();
  private insightsBtn?: HTMLButtonElement;
  private enrichBtn?: HTMLButtonElement;
  private enriching = false;
  private enrichController?: AbortController;

  constructor(private host: ReferenceModeBarHost) {
    const doc = host.body?.ownerDocument;
    if (!doc || typeof doc.createElement !== "function") return;

    this.root = doc.createElement("div");
    this.root.className = "refflow-mode-row";

    const tabsWrap = doc.createElement("div");
    tabsWrap.className = "refflow-mode-tabs";
    tabsWrap.setAttribute("role", "tablist");

    for (const { type, l10n } of MODES) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "refflow-mode-tab";
      btn.setAttribute("role", "tab");
      btn.dataset.literatureType = type;
      btn.textContent = getString(l10n) || type;
      btn.addEventListener("click", () => {
        if (this.host.views.isDisposed() || !this.host.body.isConnected) return;
        if (this.host.body.getAttribute("data-refflow-type") === type && ((this.host.body as any).references?.length || this.host.body.hasAttribute("aria-busy"))) {
          return;
        }
        const itemID = Number(this.host.body.getAttribute("data-refflow-item-id"));
        const item = itemID ? (Zotero.Items?.get?.(itemID) as Zotero.Item | undefined) : undefined;
        this.host.resetPane();
        this.host.body.setAttribute("data-refflow-type", type);
        Zotero.Prefs.set(`${config.addonRef}.type`, type);
        this.host.body.setAttribute(
          "source",
          type === "References" ? String(Zotero.Prefs.get(`${config.addonRef}.prioritySource`) || "Auto") : "API",
        );
        this.sync();
        if (item?.isRegularItem?.()) {
          void this.host.views.refreshReferences(this.host.body as any, true, false, false, item);
        }
      });
      this.tabButtons.set(type, btn);
      tabsWrap.append(btn);
    }

    const toolsWrap = doc.createElement("div");
    toolsWrap.className = "refflow-mode-tools";

    const enrichBtn = doc.createElement("button");
    enrichBtn.type = "button";
    enrichBtn.className = "refflow-tool-pill";
    enrichBtn.textContent = getString("modebar-enrich-btn") || "✨ Enrich";
    enrichBtn.title = getString("modebar-enrich-tip") || "Backfill citation counts, Open Access links, and DOIs via online APIs without altering PDF order";
    enrichBtn.hidden = true;
    enrichBtn.addEventListener("click", () => { void this.runEnrich(); });
    this.enrichBtn = enrichBtn;

    const insightsBtn = doc.createElement("button");
    insightsBtn.type = "button";
    insightsBtn.className = "refflow-tool-pill";
    insightsBtn.textContent = getString("modebar-insights-btn") || "Insights";
    insightsBtn.title = getString("modebar-insights-tip") || "Show publication timeline, library coverage, and top venues/authors";
    insightsBtn.addEventListener("click", () => {
      this.host.toggleInsights();
      this.sync();
    });
    this.insightsBtn = insightsBtn;

    toolsWrap.append(enrichBtn, insightsBtn);
    this.root.append(tabsWrap, toolsWrap);
    this.sync();
  }

  public isEnriching(): boolean {
    return this.enriching;
  }

  public cancelEnrich(): void {
    this.enrichController?.abort();
    this.enrichController = undefined;
    if (this.enriching) {
      this.enriching = false;
      this.sync();
    }
  }

  public async runEnrich(): Promise<void> {
    if (this.enriching || this.host.views.isDisposed() || !this.host.body.isConnected) return;
    const refs: ItemBaseInfo[] = (this.host.body as any).references || [];
    if (!refs.length) return;
    const itemID = Number(this.host.body.getAttribute("data-refflow-item-id"));
    const parent = itemID ? (Zotero.Items?.get?.(itemID) as Zotero.Item | undefined) : undefined;
    const label = this.host.body.querySelector<HTMLElement>("#reference-num");
    const cancelBtn = this.host.body.querySelector<HTMLElement>("#refflow-cancel");

    this.enrichController?.abort();
    const controller = new AbortController();
    this.enrichController = controller;
    this.enriching = true;
    this.sync();
    if (cancelBtn) cancelBtn.hidden = false;
    if (label) label.textContent = getString("enrich-running") || "Enriching metadata…";
    try {
      const res = await enrichReferencesMetadata(this.host.views, parent, refs, {
        signal: controller.signal,
        onProgress: (done, total) => {
          if (!controller.signal.aborted && label && this.host.body.isConnected) {
            label.textContent = `${getString("enrich-running") || "Enriching…"} (${done}/${total})`;
          }
        },
      });
      if (!controller.signal.aborted && !this.host.views.isDisposed() && this.host.body.isConnected && Number(this.host.body.getAttribute("data-refflow-item-id")) === itemID) {
        await this.host.onEnriched();
        if (label) {
          label.textContent = getString("enrich-done-summary", {
            args: { enriched: res.enrichedCount, oa: res.oaFoundCount, doi: res.doiResolvedCount },
          }) || `Enriched ${res.enrichedCount} entries`;
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) ztoolkit.log("Metadata enrichment failed", err);
    } finally {
      if (this.enrichController === controller) {
        this.enrichController = undefined;
        this.enriching = false;
      }
      this.sync();
      if (cancelBtn) {
        const busy = this.host.body.hasAttribute("aria-busy");
        const pending = Boolean(this.host.views.getPendingImports().get(this.host.body)?.get(itemID));
        cancelBtn.hidden = !busy && !pending && !this.enriching;
      }
    }
  }

  public sync(): void {
    if (!this.root) return;
    const currentType = this.host.body.getAttribute("data-refflow-type") || "References";
    for (const [type, btn] of this.tabButtons.entries()) {
      const active = type === currentType;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    }

    const refs: ItemBaseInfo[] = (this.host.body as any).references || [];
    if (this.insightsBtn) {
      this.insightsBtn.disabled = refs.length === 0;
      const open = this.host.isInsightsOpen() && refs.length > 0;
      this.insightsBtn.classList.toggle("is-active", open);
      this.insightsBtn.setAttribute("aria-pressed", String(open));
    }

    if (this.enrichBtn) {
      const resultSource = String(this.host.body.getAttribute("data-refflow-result-source") || "");
      const needsEnrich =
        refs.length > 0 &&
        currentType === "References" &&
        (/^PDF\b/i.test(resultSource) || refs.some((r) => (r as any).citationCount === undefined || !r.identifiers?.DOI));
      this.enrichBtn.hidden = !needsEnrich && !this.enriching;
      this.enrichBtn.disabled = this.enriching;
      this.enrichBtn.textContent = this.enriching
        ? getString("enrich-btn-busy") || "…"
        : getString("modebar-enrich-btn") || "✨ Enrich";
    }
  }
}

export function createSearchSyntaxDrawer(doc: Document, search: HTMLInputElement): {
  button?: HTMLButtonElement;
  drawer?: HTMLElement;
} {
  if (!doc || typeof doc.createElement !== "function") return {};
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "refflow-search-syntax-btn";
  button.textContent = "?";
  button.title = getString("search-syntax-tip") || "Quick search filters (mentions:, venue:, doi:, year:, cited:)";

  const drawer = doc.createElement("div");
  drawer.className = "refflow-syntax-drawer";
  drawer.hidden = true;

  const presets = ["mentions:>=2", "oa:true", "inlib:false", "doi:false", "year:>=2023", "cited:>=50"];
  for (const token of presets) {
    const chip = doc.createElement("button");
    chip.type = "button";
    chip.className = "refflow-syntax-chip";
    chip.textContent = token;
    chip.addEventListener("click", () => {
      const cur = search.value.trim();
      search.value = cur.includes(token)
        ? cur.replace(token, "").replace(/\s+/g, " ").trim()
        : [cur, token].filter(Boolean).join(" ");
      search.dispatchEvent(new (doc.defaultView as any).Event("input", { bubbles: true }));
      search.focus();
    });
    drawer.append(chip);
  }

  button.addEventListener("click", () => {
    drawer.hidden = !drawer.hidden;
    button.classList.toggle("is-active", !drawer.hidden);
  });

  return { button, drawer };
}

/**
 * Mounts the v17.3.0 segmented mode switcher, search syntax drawer, insights drawer,
 * and interactive ready-state card onto a reference sidebar pane body.
 */
export function mountReferenceSidebarChrome(
  views: Views,
  body: HTMLElement,
  searchWrap: HTMLElement,
  search: HTMLInputElement,
  sourceDetails: HTMLElement,
  grid: HTMLElement,
  resetPane: () => void,
): void {
  const doc = body.ownerDocument;
  const toggleQueryToken = (token: string) => {
    const cur = search.value.trim();
    const cleaned = token.startsWith("year:")
      ? cur.replace(/\byear:\S+/gi, "").replace(/\s+/g, " ").trim()
      : cur;
    search.value = cur.includes(token)
      ? cur.replace(token, "").replace(/\s+/g, " ").trim()
      : [cleaned, token].filter(Boolean).join(" ");
    search.dispatchEvent(new (doc.defaultView as any).Event("input", { bubbles: true }));
  };

  const insights = new ReferenceInsightsDrawer(
    doc,
    () => search.value,
    toggleQueryToken,
    () => modeBar.sync(),
  );
  const readyCard = createReferenceReadyCard(views, body);
  const modeBar = new ReferenceModeBar({
    views,
    body,
    resetPane,
    toggleInsights: () => insights.toggle(),
    isInsightsOpen: () => insights.isOpen(),
      onEnriched: async () => {
      await views.sortReferences(body);
      (body as any)._cards?.syncProviderRetractions?.();
      (body as any)._cards?.invalidateLibraryMatches?.();
      (body as any)._syncChrome?.();
    },
  });
  const syntax = createSearchSyntaxDrawer(doc, search);
  if (syntax.button) searchWrap.append(syntax.button);

  const nodes: HTMLElement[] = [];
  if (modeBar.root) nodes.push(modeBar.root);
  nodes.push(searchWrap);
  if (syntax.drawer) nodes.push(syntax.drawer);
  if (insights.root) nodes.push(insights.root);
  nodes.push(sourceDetails);
  if (readyCard.root) nodes.push(readyCard.root);
  nodes.push(grid);
  body.append(...nodes);

  (body as any)._syncChrome = () => {
    modeBar.sync();
    readyCard.sync();
    insights.sync((body as any).references || []);
  };
  (body as any)._runEnrich = () => modeBar.runEnrich();
  (body as any)._cancelEnrich = () => modeBar.cancelEnrich();
  (body as any)._isEnriching = () => modeBar.isEnriching();
}
