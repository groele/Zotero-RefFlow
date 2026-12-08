import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import type TipUI from "./tip";
import BatchImporter from "./batchImporter";
import BatchResults from "./batchResults";
import JournalStatus from "./journalStatus";
import { ListIndices } from "./listIndices";
import { referenceIdentity } from "./referenceIdentity";
import { cleanupSync } from "../utils/lifecycle";
import { openReferenceCardMenu, type CardFilterMode } from "./referenceCardMenu";
import { executeCardSettingsAction } from "./cardSettingsActions";
import { createReferenceCardRow, type CardRowContext } from "./referenceCardRow";
import { remountVirtualWindow, measureAverageRowHeight } from "./referenceCardsVirtual";
import { ReferenceToolbar } from "./referenceToolbar";
import { formatReferences } from "./referenceExport";
import { matchesReferenceQuery, parseReferenceQuery } from "./referenceSearch";
import { applyRowLibraryMatch, observeNumberFormat, rememberProviderRetraction } from "./referenceCardBadges";

/** Compact reference cards and selection behavior aligned with the supplied XPI. */
export default class ReferenceCards {
  private migratedParents = new Set<number>();
  private refs: ItemBaseInfo[] = [];
  private batchResults: BatchResults;
  private journalStatus: JournalStatus;
  private selected = new Set<ItemBaseInfo>();
  private anchor = 0;
  private disposed = false;
  private searchTimer?: ReturnType<typeof globalThis.setTimeout>;
  private rows: HTMLElement[] = [];
  private observer?: IntersectionObserver;
  private matchQueue: Array<() => Promise<void>> = [];
  private matchActive = 0;
  private matchedRows = new WeakSet<HTMLElement>();
  private hoverTimer?: ReturnType<typeof globalThis.setTimeout>;
  private tip?: TipUI;
  private empty?: HTMLElement;
  private generation = 0;
  private matchGeneration = 0;
  private matchCurrent?: () => boolean;
  private matchFilterTimer?: ReturnType<typeof globalThis.setTimeout>;
  private providerRetractions = new WeakMap<ItemBaseInfo, ItemBaseInfo["retraction"]>();
  private menus = new Set<Element>();
  private cleanup: Array<() => void> = [];
  private listCurrent?: () => boolean;
  private windowStart = 0;
  private virtualCount = 0;
  private virtual = false;
  private rowHeight = 96;
  private indices = new ListIndices();
  private searchIndex = new WeakMap<ItemBaseInfo, string>();
  private filterMode: CardFilterMode = "all";
  private scrollRaf = 0;
  private toolbar: ReferenceToolbar;

  constructor(private views: Views, private body: HTMLElement, private grid: HTMLElement, private search: HTMLInputElement, listLabel = "Reference list") {
    this.batchResults = new BatchResults(views, body, grid);
    this.journalStatus = new JournalStatus(views, body, grid);
    this.toolbar = new ReferenceToolbar({
      body,
      getFilterMode: () => this.filterMode,
      setFilterMode: (mode) => { this.filterMode = mode; this.filter(); this.toolbar.sync(); },
      getSortBy: () => String(Zotero.Prefs.get(`${config.addonRef}.sortBy`) || "Original"),
      cycleSortBy: async () => {
        const order = ["Original", "Recency", "Cited Count", "Mentions", "Unimported"];
        const next = order[(order.indexOf(String(Zotero.Prefs.get(`${config.addonRef}.sortBy`) || "Original")) + 1) % order.length];
        Zotero.Prefs.set(`${config.addonRef}.sortBy`, next);
        await this.views.sortReferences(this.body);
        this.toolbar.sync();
      },
      getAllRefs: () => this.refs,
      getSelectedRefs: () => [...this.selected],
      selectAllFiltered: () => { for (const r of this.filtered()) this.selected.add(r); this.updateSelection(); },
      clearSelection: () => { this.selected.clear(); this.updateSelection(); },
      importUnimported: async () => {
        const missing = this.refs.filter((r) => !r._item);
        if (!missing.length) return;
        this.selected.clear(); missing.forEach((r) => this.selected.add(r)); this.updateSelection();
        await this.runSettingsAction("import-selected");
      },
      importSelected: async () => { await this.runSettingsAction("import-selected"); },
      copyExport: (fmt) => { const t = this.selected.size ? [...this.selected] : this.filtered(); if (t.length) this.views.utils.copyText(formatReferences(t, fmt), false); },
    });
    const searchAnchor = search.closest?.(".refflow-search-wrap") || search;
    if (this.toolbar.root) searchAnchor.after?.(this.toolbar.root);
    const onInput = () => { globalThis.clearTimeout(this.searchTimer); this.searchTimer = globalThis.setTimeout(() => this.filter(), 80); };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); globalThis.clearTimeout(this.searchTimer); search.value = ""; this.filter(); } };
    const onContextMenu = (event: MouseEvent) => { event.preventDefault(); this.menu(event); };
    search.addEventListener("input", onInput);
    search.addEventListener("keydown", onKeyDown);
    grid.setAttribute("role", "listbox"); grid.setAttribute("aria-multiselectable", "true");
    grid.addEventListener("contextmenu", onContextMenu);
    grid.setAttribute("aria-label", listLabel);
    const win = body.ownerDocument?.defaultView || globalThis;
    const onScroll = () => {
      if (!this.virtual || !this.listCurrent?.()) return;
      if (this.scrollRaf) return;
      this.scrollRaf = win.requestAnimationFrame(() => {
        this.scrollRaf = 0;
        if (!this.virtual || !this.listCurrent?.()) return;
        const start = Math.min(Math.max(0, Math.floor(grid.scrollTop / this.rowHeight) - 8), Math.max(0, this.virtualCount - 60));
        if (Math.abs(start - this.windowStart) < 8) return;
        this.windowStart = start;
        void remountVirtualWindow(this.asVirtualHost(), this.listCurrent);
      });
    };
    grid.addEventListener("scroll", onScroll, { passive: true });
    this.cleanup.push(() => { if (this.scrollRaf) win.cancelAnimationFrame(this.scrollRaf); grid.removeEventListener("scroll", onScroll); });
    this.cleanup.push(() => search.removeEventListener("input", onInput), () => search.removeEventListener("keydown", onKeyDown), () => grid.removeEventListener("contextmenu", onContextMenu), observeNumberFormat(body));
  }

  dispose() { if (this.disposed) return; this.disposed = true; this.toolbar.dispose(); this.cleanup.forEach(cleanupSync); this.cleanup = []; for (const menu of this.menus) cleanupSync(() => menu.remove()); this.menus.clear(); globalThis.clearTimeout(this.searchTimer); globalThis.clearTimeout(this.matchFilterTimer); this.clear(); }
  clear(preserveResults = false) { if (!preserveResults) { this.filterMode = "all"; this.indices = new ListIndices(); this.batchResults.clear(); this.journalStatus.clear(); } this.generation++; this.matchGeneration++; this.matchCurrent = undefined; this.listCurrent = undefined; this.windowStart = 0; this.virtualCount = 0; this.observer?.disconnect(); this.matchQueue = []; globalThis.clearTimeout(this.searchTimer); globalThis.clearTimeout(this.matchFilterTimer); globalThis.clearTimeout(this.hoverTimer); this.clearTip(); this.selected.clear(); this.refs = []; this.rows = []; this.empty?.remove(); this.empty = undefined; this.grid.replaceChildren(); this.search.value = ""; this.toolbar.sync(); }
  private clearTip() { const tip = this.tip; this.tip = undefined; if (tip) { globalThis.clearTimeout(tip.tipTimer); tip.clear(); } }
  private scheduleMatchFilter() { if (this.filterMode !== "unimported" && this.filterMode !== "imported") return; globalThis.clearTimeout(this.matchFilterTimer); this.matchFilterTimer = globalThis.setTimeout(() => { if (!this.disposed && (this.filterMode === "unimported" || this.filterMode === "imported")) this.filter(); }, 60); }
  private drainMatches() { while (this.matchActive < 4 && this.matchQueue.length) { const match = this.matchQueue.shift()!; this.matchActive++; void match().catch(error => ztoolkit.log(error)).finally(() => { this.matchActive--; if (!this.disposed) this.drainMatches(); }); } }
  private queueLibraryMatch(row: HTMLElement, parent: Zotero.Item, current: () => boolean) {
    if (this.matchedRows.has(row)) return;
    this.matchedRows.add(row);
    const ref = (row as any).reference;
    rememberProviderRetraction(this.providerRetractions, ref);
    const generation = this.matchGeneration, importRevision = row.dataset.importRevision;
    this.matchQueue.push(async () => {
      if (!current() || !row.isConnected) return;
      const found = await this.views.utils.searchLibraryItem({ ...ref, _item: undefined }, parent.libraryID);
      if (!current() || !row.isConnected || generation !== this.matchGeneration || importRevision !== row.dataset.importRevision || row.querySelector(".reference-action")?.hasAttribute("aria-busy")) return;
      applyRowLibraryMatch(row, ref, parent, found, this.views, this.providerRetractions);
      this.scheduleMatchFilter();
      this.toolbar.sync();
      (this.body as any)._syncChrome?.();
    });
  }

  private async prematchAllRefs(refs: ItemBaseInfo[], parent: Zotero.Item, current: () => boolean): Promise<void> {
    if (typeof this.views.utils.prematchReferences === "function") {
      await this.views.utils.prematchReferences(refs, parent.libraryID).catch(() => undefined);
    } else if (typeof this.views.utils.findFastMatch === "function") {
      for (const ref of refs) { if (!ref._item || ref._item.deleted) ref._item = this.views.utils.findFastMatch(ref, parent.libraryID) ?? ref._item; }
    }
    if (this.disposed || !current() || this.refs !== refs) return;
    for (const row of this.rows) {
      const ref = (row as any).reference as ItemBaseInfo | undefined;
      if (!ref || !row.isConnected || !ref._item || ref._item.deleted || row.querySelector(".reference-action")?.hasAttribute("aria-busy")) continue;
      rememberProviderRetraction(this.providerRetractions, ref);
      applyRowLibraryMatch(row, ref, parent, ref._item, this.views, this.providerRetractions);
    }
    if (this.filterMode === "unimported" || this.filterMode === "imported") this.filter();
    this.toolbar.sync();
    (this.body as any)._syncChrome?.();
  }

  public syncProviderRetractions() { for (const ref of this.refs) { if (ref.enriched) rememberProviderRetraction(this.providerRetractions, ref); } }
  public invalidateLibraryMatches() {
    if (this.disposed || !this.matchCurrent?.() || !this.body.isConnected) return;
    const parent = this.parent(); if (!parent || parent.deleted) return;
    this.matchGeneration++; this.matchQueue = []; this.matchedRows = new WeakSet();
    for (const ref of this.refs) { if (ref._item?.deleted) ref._item = undefined; if (ref.enriched) rememberProviderRetraction(this.providerRetractions, ref); }
    for (const [index, row] of this.rows.entries()) {
      if (index < 8) this.queueLibraryMatch(row, parent, this.matchCurrent);
      else this.observer?.observe(row);
    }
    this.drainMatches();
  }

  private parent(): Zotero.Item { return Zotero.Items.get(Number(this.body.getAttribute("data-refflow-item-id"))) as Zotero.Item; }
  private label(): HTMLElement { return this.body.querySelector("#reference-num")!; }
  private visible() { return this.rows.filter(row => !row.hidden); }
  private matches(ref: ItemBaseInfo): boolean {
    if (this.filterMode === "unimported" && ref._item) return false;
    if (this.filterMode === "imported" && !ref._item) return false;
    if (this.filterMode === "oa" && !ref.isOA && !ref.oaUrl) return false;
    if (this.filterMode === "retracted" && !ref.retraction?.isRetracted) return false;
    const query = this.search.value.trim();
    if (!query) return true;
    const parsed = parseReferenceQuery(query);
    return matchesReferenceQuery(ref, parsed, (item) => {
      let hay = this.searchIndex.get(item);
      if (hay === undefined) {
        hay = [item.text, item.title, ...(item.authors || []), item.year, item.publicationVenue, item.identifiers?.DOI].join(" ").toLocaleLowerCase();
        this.searchIndex.set(item, hay);
      }
      return hay;
    });
  }
  private filtered() { return this.refs.filter(ref => this.matches(ref)); }
  private subset(): ItemBaseInfo[] { return this.selected.size ? [...this.selected] : this.filtered(); }
  private updateSelection() { for (const row of this.rows) { const selected = this.selected.has((row as any).reference); row.classList.toggle("selected", selected); row.setAttribute("aria-selected", String(selected)); } this.toolbar.sync(); }
  private select(index: number, event: MouseEvent | KeyboardEvent) {
    const ref = this.refs[index];
    if (!ref) return;
    if (event.shiftKey) { if (!event.ctrlKey && !event.metaKey) this.selected.clear(); for (let i = Math.min(index, this.anchor); i <= Math.max(index, this.anchor); i++) if (this.matches(this.refs[i])) this.selected.add(this.refs[i]); }
    else if (event.ctrlKey || event.metaKey) { if (this.selected.has(ref)) this.selected.delete(ref); else this.selected.add(ref); this.anchor = index; }
    else { this.selected.clear(); this.selected.add(ref); this.anchor = index; }
    this.updateSelection();
  }
  private filter() {
    if (this.virtual) { this.windowStart = 0; this.grid.scrollTop = 0; for (const ref of this.selected) if (!this.matches(ref)) this.selected.delete(ref); if (this.listCurrent) void this.render(this.refs, this.listCurrent); return; }
    for (const row of this.rows) { const ref = (row as any).reference as ItemBaseInfo; row.hidden = !this.matches(ref); if (row.hidden) this.selected.delete(ref); }
    const visible = this.visible(); visible.forEach((row, index) => { row.setAttribute("aria-posinset", String(index + 1)); row.setAttribute("aria-setsize", String(visible.length)); });
    this.updateSelection(); this.label().textContent = `${visible.length} / ${this.rows.length} · ${this.body.getAttribute("data-refflow-result-source") || ""}`;
    const hitEl = this.body.querySelector<HTMLElement>(".refflow-search-hit");
    if (hitEl) { const active = Boolean(this.search.value.trim() || this.filterMode !== "all"); hitEl.hidden = !active; hitEl.parentElement?.classList?.toggle?.("has-hit", active); if (active) hitEl.textContent = `${visible.length}/${this.rows.length}`; }
    if (this.empty) this.empty.hidden = this.visible().length > 0 || this.rows.length === 0;
  }

  public focusReference(target: ItemBaseInfo) {
    if (this.disposed || !this.refs.length) return;
    if (this.filterMode !== "all" || this.search.value.trim()) { this.filterMode = "all"; this.search.value = ""; this.filter(); }
    const idx = this.refs.findIndex((r) => r === target || (target.number && r.number === target.number) || (target.title && r.title === target.title));
    if (idx < 0) return;
    const ref = this.refs[idx];
    this.selected.clear(); this.selected.add(ref); this.anchor = idx; this.updateSelection();
    const focusNode = () => { const row = this.rows.find((n) => (n as any).reference === ref); row?.scrollIntoView?.({ block: "center", behavior: "smooth" }); row?.focus?.({ preventScroll: true }); };
    if (this.virtual && !this.rows.some((n) => (n as any).reference === ref) && this.listCurrent) {
      this.windowStart = Math.max(0, idx - 8); this.grid.scrollTop = this.windowStart * this.rowHeight;
      void remountVirtualWindow(this.asVirtualHost(), this.listCurrent).then(focusNode);
    } else focusNode();
  }

  private rowContext(): CardRowContext {
    const self = this;
    return {
      views: this.views, body: this.body, virtual: this.virtual, get rowHeight() { return self.rowHeight; },
      batchResults: this.batchResults, selected: this.selected, rows: this.rows, refs: this.refs,
      getTip: () => this.tip, setTip: (tip) => { this.tip = tip; }, clearTip: () => this.clearTip(),
      setHoverTimer: (timer) => { this.hoverTimer = timer; }, getHoverTimer: () => this.hoverTimer,
      select: (index, event) => this.select(index, event), open: (ref) => this.open(ref),
      filtered: () => this.filtered(), visible: () => this.visible(), updateSelection: () => this.updateSelection(),
      showJournal: () => { void this.journalStatus.show(); }, label: () => this.label(),
      invalidateLibraryMatches: () => this.invalidateLibraryMatches(), parent: () => this.parent(),
      onVirtualJump: (refNext, focus) => {
        if (!this.listCurrent) return;
        this.windowStart = Math.max(0, this.filtered().indexOf(refNext) - 8);
        this.grid.scrollTop = this.windowStart * this.rowHeight;
        void remountVirtualWindow(this.asVirtualHost(), this.listCurrent).then(focus);
      },
    };
  }

  private asVirtualHost() {
    return this as unknown as import("./referenceCardsVirtual").VirtualWindowHost;
  }

  async render(refs: ItemBaseInfo[], current: () => boolean) {
    if (this.disposed) return;
    const parent = this.parent();
    const warmPromise = parent?.libraryID && typeof this.views.utils.warmLibraryIndex === "function"
      ? this.views.utils.warmLibraryIndex(parent.libraryID)
      : undefined;
    if (this.grid.dataset) this.grid.dataset.density = String(Zotero.Prefs.get(`${config.addonRef}.cardDensity`) || "standard");
    if (parent?.id && !this.migratedParents.has(parent.id) && String(parent.getField("extra") || "").includes("refnexus_record_")) {
      try { await BatchImporter.migrateLegacy(parent); this.migratedParents.add(parent.id); } catch (error) { ztoolkit.log("Batch journal migration failed", error); new ztoolkit.ProgressWindow(getString("cards-batch-storage-error")).createLine({ text: getString("cards-batch-storage-preserved"), type: "fail" }).show(); }
      if (this.disposed || !current()) return;
    }
    const query = this.search.value;
    const sameList = refs === this.refs;
    const sameSelection = sameList ? [...this.selected] : [];
    const selected = new Set(sameList ? [] : [...this.selected].map(referenceIdentity));
    const active = this.grid.ownerDocument.activeElement as HTMLElement | null;
    const focused = active?.closest?.(".reference-item") as any;
    const focusKey = focused && this.grid.contains(focused) ? referenceIdentity(focused.reference) : undefined;
    const focusAction = active?.classList.contains("reference-action");
    const anchorKey = this.refs[this.anchor] ? referenceIdentity(this.refs[this.anchor]) : undefined;
    const scrollTop = this.grid.scrollTop;
    this.virtual = refs.length > 200;
    if (this.virtual) { const fontSize = parseFloat(this.body.ownerDocument.defaultView?.getComputedStyle(this.grid)?.fontSize || "13") || 13; this.rowHeight = Math.max(84, Math.ceil(fontSize * 6.5 + 10)); }
    const { indices, numbers, width } = this.indices.forList(refs, (this.body as any).references || refs, this.virtual ? query : "", ref => this.matches(ref), this.filterMode);
    const start = this.virtual ? Math.min(this.windowStart, Math.max(0, indices.length - 60)) : 0;
    const displayIndices = this.virtual ? indices.slice(start, start + 60) : indices;
    this.clear(true); this.search.value = query; this.refs = refs;
    this.listCurrent = current; this.windowStart = start; this.virtualCount = indices.length;
    const externalCurrent = current, generation = this.generation;
    current = () => externalCurrent() && this.generation === generation && !this.disposed;
    this.matchCurrent = current;
    const fragment = this.body.ownerDocument.createDocumentFragment();
    this.grid.style.maxHeight = this.virtual ? "65vh" : "";
    const spacer = (height: number) => { const node = this.body.ownerDocument.createElement("div"); node.style.height = `${height}px`; node.style.flexShrink = "0"; node.setAttribute("aria-hidden", "true"); return node; };
    const topSpacer = this.virtual ? spacer(start * this.rowHeight) : undefined;
    if (topSpacer) fragment.append(topSpacer);
    this.grid.style.setProperty("--refflow-number-width", width + "ch");
    if ((this.body.ownerDocument.defaultView as any).IntersectionObserver) this.observer = new (this.body.ownerDocument.defaultView as any).IntersectionObserver((entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) if (entry.isIntersecting) { this.observer?.unobserve(entry.target); this.queueLibraryMatch(entry.target as HTMLElement, parent, current); }
      this.drainMatches();
      if (warmPromise && parent) {
        void warmPromise.then(() => {
          if (!this.disposed && current() && this.refs === refs) void this.prematchAllRefs(refs, parent, current);
        });
      }
      this.toolbar.sync();
    }, { rootMargin: "80px" });

    const ctx = this.rowContext();
    for (const [offset, index] of displayIndices.entries()) {
      const row = createReferenceCardRow(ctx, refs[index], numbers[index], this.virtual ? start + offset + 1 : index + 1, this.virtual ? indices.length : refs.length, current);
      this.rows.push(row);
      fragment.append(row);
      if (!this.virtual && index % 40 === 39) { await Zotero.Promise.delay(0); if (!current() || this.disposed) return; }
    }
    if (current() && !this.disposed) {
      const bottomSpacer = this.virtual ? spacer(Math.max(0, indices.length - start - displayIndices.length) * this.rowHeight) : undefined;
      if (bottomSpacer) fragment.append(bottomSpacer);
      this.grid.append(fragment);
      if (this.virtual) {
        const measured = measureAverageRowHeight(this.rows);
        if (measured > 0) {
          this.rowHeight = measured;
          if (topSpacer) topSpacer.style.height = `${start * measured}px`;
          if (bottomSpacer) bottomSpacer.style.height = `${Math.max(0, indices.length - start - displayIndices.length) * measured}px`;
        }
        this.grid.scrollTop = scrollTop;
      }
      this.empty = this.body.ownerDocument.createElement("p"); this.empty.className = "refflow-empty-result"; this.empty.setAttribute("role", "status"); this.empty.textContent = getString("cards-no-search-results"); this.empty.hidden = true; this.grid.after(this.empty);
      if (sameList) for (const ref of sameSelection) this.selected.add(ref);
      else {
        if (selected.size) for (const ref of refs) if (selected.has(referenceIdentity(ref))) this.selected.add(ref);
        this.anchor = anchorKey ? Math.max(0, refs.findIndex(ref => referenceIdentity(ref) === anchorKey)) : 0;
      }
      this.updateSelection();
      if ((query || this.filterMode !== "all") && !this.virtual) this.filter();
      if (this.virtual) { this.label().textContent = `${indices.length} / ${this.refs.length} · ${this.body.getAttribute("data-refflow-result-source") || ""}`; this.empty.hidden = indices.length > 0 || !this.refs.length; }
      const now = this.grid.ownerDocument.activeElement;
      if (focusKey && (!now || now === this.grid.ownerDocument.body || now === this.grid.ownerDocument.documentElement)) {
        const row = this.rows.find(row => !row.hidden && referenceIdentity((row as any).reference) === focusKey);
        (focusAction ? row?.querySelector<HTMLElement>(".reference-action") : row)?.focus();
      }
      for (const [index, row] of this.rows.entries()) {
        if (index < 8) this.queueLibraryMatch(row, parent, current);
        else this.observer?.observe(row);
      }
      this.drainMatches();
      if (warmPromise && parent) {
        void warmPromise.then(() => {
          if (!this.disposed && current() && this.refs === refs) void this.prematchAllRefs(refs, parent, current);
        });
      }
      this.toolbar.sync();
    }
  }
  updateStatus() { if (this.search.value.trim() && !this.virtual) this.filter(); }
  private open(ref: ItemBaseInfo) { if (ref._item) this.views.utils.selectItemInLibrary(ref._item, this.body.ownerDocument.defaultView!); else { const url = ref.url || (ref.identifiers?.DOI ? `https://doi.org/${ref.identifiers.DOI}` : undefined); if (url && /^https?:\/\//i.test(url)) Zotero.launchURL(url); } }
  public async runSettingsAction(action: string) {
    return executeCardSettingsAction(action, {
      disposed: this.disposed, body: this.body, parent: this.parent(), refs: [...this.refs], subset: this.subset(),
      selectedCount: this.selected.size, views: this.views, batchResults: this.batchResults,
      invalidateLibraryMatches: () => this.invalidateLibraryMatches(), label: () => this.label(), open: (ref) => this.open(ref),
    });
  }
  public closeQuickMenu() { for (const menu of this.menus) { (menu as any).hidePopup?.(); menu.remove(); } this.menus.clear(); }
  menu(event?: MouseEvent) {
    if (this.disposed) return;
    openReferenceCardMenu({
      views: this.views, body: this.body, menus: this.menus, parent: () => this.parent(), subset: () => this.subset(),
      all: () => [...this.refs], selectedCount: () => this.selected.size, label: () => this.label(),
      journalStatus: this.journalStatus, batchResults: this.batchResults,
      invalidateLibraryMatches: () => this.invalidateLibraryMatches(), openRef: (ref) => this.open(ref),
      getFilterMode: () => this.filterMode, setFilterMode: (mode) => { this.filterMode = mode; this.filter(); this.toolbar.sync(); },
      isDisposed: () => this.disposed,
    }, event);
  }
}
