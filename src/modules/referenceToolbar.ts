import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type { CardFilterMode } from "./referenceCardMenu";

export interface ReferenceToolbarHost {
  body: HTMLElement;
  getFilterMode: () => CardFilterMode;
  setFilterMode: (mode: CardFilterMode) => void;
  getSortBy: () => string;
  cycleSortBy: () => Promise<void>;
  getAllRefs: () => ItemBaseInfo[];
  getSelectedRefs: () => ItemBaseInfo[];
  selectAllFiltered: () => void;
  clearSelection: () => void;
  importUnimported: () => Promise<void>;
  importSelected: () => Promise<void>;
  copyExport: (format: "bibtex" | "markdown") => void;
}

const FILTER_MODES: ReadonlyArray<{ mode: CardFilterMode; l10n: string }> = [
  { mode: "all", l10n: "toolbar-filter-all" },
  { mode: "unimported", l10n: "toolbar-filter-unimported" },
  { mode: "imported", l10n: "toolbar-filter-imported" },
  { mode: "oa", l10n: "toolbar-filter-oa" },
  { mode: "retracted", l10n: "toolbar-filter-retracted" },
];

export class ReferenceToolbar {
  public readonly root?: HTMLElement;
  private filterBar?: HTMLElement;
  private selectionBar?: HTMLElement;
  private chipButtons = new Map<CardFilterMode, HTMLButtonElement>();
  private sortBtn?: HTMLButtonElement;
  private importBtn?: HTMLButtonElement;
  private selCountLabel?: HTMLElement;
  private cleanup: Array<() => void> = [];

  constructor(private host: ReferenceToolbarHost) {
    const doc = host.body?.ownerDocument;
    if (!doc || typeof doc.createElement !== "function") return;
    this.root = doc.createElement("div");
    this.root.className = "refflow-toolbar-wrap";

    this.filterBar = doc.createElement("div");
    this.filterBar.className = "refflow-filter-bar";
    this.filterBar.setAttribute("role", "toolbar");

    const chipsWrap = doc.createElement("div");
    chipsWrap.className = "refflow-filter-chips";
    for (const { mode, l10n } of FILTER_MODES) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = mode === "retracted" ? "refflow-filter-chip is-danger" : "refflow-filter-chip";
      if (btn.dataset) btn.dataset.filterMode = mode;
      btn.setAttribute("aria-pressed", String(mode === "all"));
      btn.textContent = getString(l10n) || mode;
      const onClick = () => this.host.setFilterMode(mode);
      btn.addEventListener("click", onClick);
      this.cleanup.push(() => btn.removeEventListener("click", onClick));
      this.chipButtons.set(mode, btn);
      chipsWrap.append(btn);
    }

    const actionsWrap = doc.createElement("div");
    actionsWrap.className = "refflow-filter-actions";
    const sortBtn = doc.createElement("button");
    sortBtn.type = "button";
    sortBtn.className = "refflow-mini-btn";
    const onSort = () => { void this.host.cycleSortBy(); };
    sortBtn.addEventListener("click", onSort);
    this.cleanup.push(() => sortBtn.removeEventListener("click", onSort));
    this.sortBtn = sortBtn;

    const importBtn = doc.createElement("button");
    importBtn.type = "button";
    importBtn.className = "refflow-mini-btn is-accent";
    const onImport = () => { void this.host.importUnimported(); };
    importBtn.addEventListener("click", onImport);
    this.cleanup.push(() => importBtn.removeEventListener("click", onImport));
    this.importBtn = importBtn;

    actionsWrap.append(sortBtn, importBtn);
    this.filterBar.append(chipsWrap, actionsWrap);

    this.selectionBar = doc.createElement("div");
    this.selectionBar.className = "refflow-selection-bar";
    this.selectionBar.hidden = true;
    this.selCountLabel = doc.createElement("span");
    this.selCountLabel.className = "refflow-sel-count";

    const selActions = doc.createElement("div");
    selActions.className = "refflow-sel-actions";
    const addSelBtn = (l10n: string, fallback: string, fn: () => void, accent = false) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = accent ? "refflow-mini-btn is-accent" : "refflow-mini-btn";
      b.textContent = getString(l10n) || fallback;
      b.addEventListener("click", fn);
      this.cleanup.push(() => b.removeEventListener("click", fn));
      selActions.append(b);
    };
    addSelBtn("toolbar-select-all", "All", () => this.host.selectAllFiltered());
    addSelBtn("toolbar-import-selected", "Import", () => { void this.host.importSelected(); }, true);
    addSelBtn("toolbar-copy-bibtex", "BibTeX", () => this.host.copyExport("bibtex"));
    addSelBtn("toolbar-copy-md", "MD", () => this.host.copyExport("markdown"));
    addSelBtn("toolbar-clear-selection", "Clear", () => this.host.clearSelection());

    this.selectionBar.append(this.selCountLabel, selActions);
    this.root.append(this.filterBar, this.selectionBar);
    if (typeof Zotero?.Prefs?.registerObserver === "function") {
      const obs = Zotero.Prefs.registerObserver(`${config.addonRef}.showFilterBar`, () => this.sync());
      this.cleanup.push(() => { try { Zotero.Prefs.unregisterObserver(obs); } catch {} });
    }
    this.sync();
  }

  public sync(): void {
    if (!this.root || !this.sortBtn || !this.importBtn || !this.selectionBar || !this.selCountLabel) return;
    const showBar = Zotero.Prefs.get(`${config.addonRef}.showFilterBar`) === true;
    const refs = this.host.getAllRefs();
    const selected = this.host.getSelectedRefs();
    this.root.hidden = !showBar || refs.length === 0;
    if (this.root.hidden) return;

    let imported = 0;
    let oa = 0;
    let retracted = 0;
    for (const ref of refs) {
      if (ref._item) imported++;
      if (ref.isOA || ref.oaUrl) oa++;
      if (ref.retraction?.isRetracted) retracted++;
    }
    const unimported = refs.length - imported;
    const counts: Record<CardFilterMode, number> = {
      all: refs.length,
      unimported,
      imported,
      oa,
      retracted,
    };

    const currentMode = this.host.getFilterMode();
    for (const { mode, l10n } of FILTER_MODES) {
      const btn = this.chipButtons.get(mode)!;
      const active = currentMode === mode;
      btn.hidden = mode === "retracted" && retracted === 0 && !active;
      btn.classList?.toggle?.("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
      const base = getString(l10n) || mode;
      btn.textContent = `${base} ${counts[mode]}`;
    }

    const sort = this.host.getSortBy();
    const sortKey =
      sort === "Recency" ? "toolbar-sort-recency"
      : sort === "Cited Count" ? "toolbar-sort-cited"
      : sort === "Mentions" ? "toolbar-sort-mentions"
      : sort === "Unimported" ? "toolbar-sort-unimported"
      : "toolbar-sort-original";
    this.sortBtn.textContent = getString(sortKey) || sort;
    this.sortBtn.title = getString("toolbar-sort-tooltip") || "Switch sort order";

    this.importBtn.disabled = unimported === 0;
    this.importBtn.textContent = getString("toolbar-import-unimported", { args: { count: unimported } }) || `+${unimported}`;

    const hasSel = selected.length > 0;
    this.selectionBar.hidden = !hasSel;
    if (hasSel) {
      this.selCountLabel.textContent = getString("toolbar-selected-count", { args: { count: selected.length } }) || `${selected.length} selected`;
    }
  }

  public dispose(): void {
    for (const fn of this.cleanup.splice(0)) fn();
    this.root?.remove?.();
  }
}
