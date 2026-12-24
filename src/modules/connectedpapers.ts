import { config } from "../../package.json";
import Views from "./views";
import buildGraphData from "./GraphData";
import { getString } from "../utils/locale";
import { cleanupSync } from "../utils/lifecycle";
import BatchImporter from "./batchImporter";
import { buildConnectedPapersPipeline } from "./connectedPapersPipeline";
import { hostPane, type LibraryView } from "./libraryView";
import { createGraphViewer, waitForGraphRenderer } from "./graphViewer";
import { setGraphNodeState } from "./graphVisualState";
import { renderGraphCard } from "./graphCard";
import { buildGraphRelatedPanel } from "./graphPanel";

export default class ConnectedPapers {
  private doc: Document;
  private win: any;
  private frame!: HTMLIFrameElement;
  private views!: Views;
  private graphContainer?: HTMLDivElement;
  private relatedContainer?: HTMLDivElement;
  private boxAfter!: XUL.Box;
  private itemIDs: number[] = [];
  private zoteroColor: boolean = true;
  private cleanup: Array<() => void> = [];
  private disposed = false;
  private button?: Element;
  private selection?: NonNullable<LibraryView["itemsView"]>["onSelect"];
  private graphController?: AbortController;
  private graphSelectedID = "";
  private graphEventCleanup?: () => void;
  private selectListener = () => {
    this.updateAddOrRemove();
    this.syncRelatedPane(this.graphVisible);
  };

  constructor(views: Views, win: Window, private readonly view: LibraryView | undefined, private readonly signal: AbortSignal) {
    this.doc = win.document;
    this.win = win;
    this.views = views;
  }

  public init() {
    // The first collection is restored after onLibraryViewLoad. React may
    // create the default tree later, even though the view is already loaded.
    const mount = () => {
      const tree = this.getElement("item-tree-main-default" + this.suffix);
      if (!tree || this.disposed || this.graphContainer) return false;
      this.selection = this.itemsView?.onSelect;
      this.selection?.addListener(this.selectListener);
      this.initItemsPane(tree);
      this.registerButton();
      return true;
    };
    if (mount()) return;
    const observer: MutationObserver = new this.win.MutationObserver(() => {
      try { if (mount()) observer.disconnect(); }
      catch (error) {
        observer.disconnect();
        this.shutdown();
        Zotero.logError(error instanceof Error ? error : new Error(String(error)));
      }
    });
    observer.observe(this.getElement("zotero-items-tree") ?? this.view ?? this.doc.documentElement, { childList: true, subtree: true });
    this.cleanup.push(() => observer.disconnect());
  }

  public shutdown() {
    if (this.disposed) return;
    this.disposed = true;
    cleanupSync(() => BatchImporter.cancelImports(undefined, this));
    cleanupSync(() => this.graphController?.abort());
    cleanupSync(() => this.graphEventCleanup?.());
    cleanupSync(() => this.selection?.removeListener(this.selectListener));
    this.cleanup.forEach(cleanupSync);
    this.cleanup = [];
    cleanupSync(() => this.graphContainer?.remove());
    cleanupSync(() => this.boxAfter?.remove());
    cleanupSync(() => this.button?.remove());
  }

  private get itemsView() {
    return this.view ? this.view.itemsView : hostPane(this.win)?.itemsView;
  }

  private getElement(id: string) {
    return this.view ? this.view.getElement(id) : this.doc.getElementById(id);
  }

  private get suffix() {
    return this.getElement("zotero-items-toolbar")?.id.slice("zotero-items-toolbar".length) || "";
  }

  private updateAddOrRemove() {
    const removeNode = this.relatedContainer?.querySelector("#remove-origin") as HTMLDivElement;
    const addNode = this.relatedContainer?.querySelector("#add-origin") as HTMLDivElement;
    const selected = this.itemsView?.getSelectedItems()?.[0]?.id ?? 0;
    if (this.itemIDs.indexOf(selected) >= 0) {
      if (removeNode) removeNode.style.display = "flex";
      if (addNode) addNode.style.display = "none";
    } else {
      if (removeNode) removeNode.style.display = "none";
      if (addNode) addNode.style.display = "flex";
    }
  }

  private registerButton() {
    const toolbar = this.getElement("zotero-items-toolbar");
    if (!toolbar) throw new Error("RefFlow: missing library toolbar");
    const newNode = (this.doc as any).createXULElement("toolbarbutton") as XUL.ToolBarButton;
    this.button = newNode;
    newNode.setAttribute("id", `${config.addonRef}-show-hide-graph-view${this.suffix}`);
    newNode.setAttribute("class", "zotero-tb-button refflow-graph-toggle");
    newNode.setAttribute("tooltiptext", getString("graph-toggle-tooltip") || (Zotero.locale?.startsWith("zh") ? "显示 / 隐藏文献关系图" : "Show / hide citation graph"));
    newNode.setAttribute("aria-label", newNode.getAttribute("tooltiptext")!);
    newNode.setAttribute("tabindex", "0");
    newNode.addEventListener("click", async () => {
      const node = this.graphContainer;
      if (!node) return;
      if (node.style.display === "none") {
        if (!this.frame.isConnected) {
          this.frame.setAttribute("src", `chrome://${config.addonRef}/content/dist/index.html`);
          node.append(this.frame);
        }
        node.style.display = "";
        this.syncRelatedPane(true);
        Zotero.Prefs.set(`${config.addonRef}.graphView.enable`, true);
      } else {
        node.style.display = "none";
        this.syncRelatedPane(false);
        Zotero.Prefs.set(`${config.addonRef}.graphView.enable`, false);
      }
    }, { signal: this.signal });
    newNode.style.listStyleImage = `url(chrome://${config.addonRef}/content/icons/connectedpapers.png)`;
    const search = this.getElement("zotero-tb-search");
    toolbar.insertBefore(newNode, search?.parentElement === toolbar ? search : null);
  }

  public get graphVisible(): boolean {
    return Boolean(this.graphContainer && this.graphContainer.style.display !== "none");
  }

  /** Own only a native custom section's body, never Zotero's deck or icon rail. */
  public mountRelatedPane(body: HTMLElement) {
    if (this.boxAfter?.parentElement === body) return;
    this.boxAfter?.remove();
    const boxAfter = this.boxAfter = this.doc.createElement("div") as any;
    boxAfter.id = "connected-papers-relatedsplit-after";
    boxAfter.style.overflow = "hidden";
    boxAfter.style.backgroundColor = "var(--material-background, #ffffff)";
    body.append(boxAfter);
    const parsedHeight = Number.parseInt(String(Zotero.Prefs.get(`${config.addonRef}.graphView.height`) || ""), 10);
    boxAfter.style.height = `${Number.isFinite(parsedHeight) ? Math.min(1600, Math.max(200, parsedHeight)) : 400}px`;
    (boxAfter.style as any)["padding-top"] = "0";
    this.buildRelatedPanel(boxAfter);
  }

  public unmountRelatedPane(body: HTMLElement) {
    if (this.boxAfter?.parentElement !== body) return;
    this.boxAfter.remove();
    this.relatedContainer = undefined;
  }

  private syncRelatedPane(visible: boolean) {
    const item = this.itemsView?.getSelectedItems()?.[0];
    const enabled = visible && Boolean(item?.isRegularItem?.());
    const section = (this.view ?? this.doc).querySelector('#zotero-item-details item-pane-custom-section[data-pane$="-refflow-graph"]') as HTMLElement | null;
    if (!section) return;
    section.hidden = !enabled;
    const body = section.querySelector('[data-type="body"]') as HTMLElement | null;
    if (enabled && body) this.mountRelatedPane(body);
  }

  public buildRelatedPanel(box: XUL.Box) {
    this.relatedContainer = buildGraphRelatedPanel(box, {
      doc: this.doc,
      signal: this.signal,
      views: this.views,
      frame: this.frame,
      getItemIDs: () => this.itemIDs,
      setItemIDs: (ids) => { this.itemIDs = ids; },
      getSelectedItems: () => this.itemsView?.getSelectedItems() ?? [],
      getPaperID: (item) => this.getPaperID(item, this.signal),
      addItem: (parent, info, color) => this.addItem(parent as HTMLDivElement, info, color),
      refresh: (items) => this.refresh(items),
      paper2Info: (paper) => this.paper2Info(paper),
      updateAddOrRemove: () => this.updateAddOrRemove(),
      invalidateGraph: () => this.invalidateGraph(),
      isDisposed: () => this.disposed,
    });
  }

  private setNodeState(arg: { state: "selected" | "hover"; paperID: string }) {
    setGraphNodeState(arg, {
      relatedContainer: this.relatedContainer,
      frame: this.frame,
      getSelectedID: () => this.graphSelectedID,
      setSelectedID: (id) => { this.graphSelectedID = id; },
      setZoteroColor: (color) => { this.zoteroColor = color; },
    });
  }

  public addItem(parent: HTMLDivElement, info: ItemInfo, color?: string): any {
    return renderGraphCard(parent, info, color, {
      owner: this,
      signal: this.signal,
      views: this.views,
      win: this.win,
      doc: this.doc,
      getItemIDs: () => this.itemIDs,
      setItemIDs: (ids) => { this.itemIDs = ids; },
      updateAddOrRemove: () => this.updateAddOrRemove(),
      setNodeState: (arg) => this.setNodeState(arg),
      isDisposed: () => this.disposed,
      getRelatedContainer: () => this.relatedContainer,
    });
  }

  private async getPaperID(item: Zotero.Item, signal?: AbortSignal) {
    const DOI = (item.getField("DOI") as string) || "";
    const title = (item.getField("title") as string) || "";
    const provider = this.views.utils.API.semanticScholar;
    try {
      const paper = DOI
        ? await provider.byDOI(DOI, signal)
        : await provider.byTitle(title, (item.getCreators()[0] as any)?.lastName, String(item.getField("date")), signal);
      return paper?.paperId;
    } catch (error) {
      if (!signal?.aborted) ztoolkit.log("Graph origin resolution failed", error);
    }
  }

  private async buildGraphData(items: Zotero.Item[], signal?: AbortSignal) {
    const indexingLabel = getString("graph-indexing") || "Indexing";
    const popupWin = new ztoolkit.ProgressWindow("Connected Papers", { window: this.win, signal, closeTime: -1 })
      .createLine({ text: getString("graph-initializing") || "Initializing", type: "connectedpapers" })
      .show();
    const result = await buildConnectedPapersPipeline(items, {
      resolvePaperID: (item, requestSignal) => this.getPaperID(item, requestSignal),
      fetchGraph: (originKey, requestSignal) => buildGraphData(originKey, popupWin, 0, requestSignal),
      findLocalItem: (paper, libraryID) => this.views.utils.searchLibraryItem(this.paper2Info(paper), libraryID),
      onProgress: (complete, total) => popupWin.changeLine({ text: `[${complete}/${total}] ${indexingLabel}`, progress: total ? 100 * complete / total : 0 }),
    }, signal);
    if (result.status === "cancelled" || signal?.aborted) { popupWin.close(); return; }
    if (result.status === "origins-unavailable") {
      popupWin.changeLine({ text: getString("graph-origin-resolution-failed"), type: "fail" });
      popupWin.startCloseTimer(4000);
      return;
    }
    if (result.status === "graph-unavailable") { popupWin.startCloseTimer(4000); return; }
    const graphData = result.graph;
    if (!graphData) { popupWin.startCloseTimer(4000); return; }
    ztoolkit.log(graphData);
    popupWin.changeLine({ text: `[${Object.keys(graphData.nodes).length}/${Object.keys(graphData.nodes).length}] ${indexingLabel}`, type: "success" });
    popupWin.startCloseTimer(3000);
    return { graphData, partialOrigins: result.origins.unresolvedItemIDs.length, source: result.source };
  }

  private initItemsPane(tree: HTMLElement) {
    const viewer = createGraphViewer(this.doc, () => this.boxAfter as any, tree, this.suffix, this.signal);
    this.graphContainer = viewer.graphContainer;
    this.frame = viewer.frame;
    this.cleanup.push(viewer.cleanup);
  }

  private paper2Info(paper: any): ItemInfo {
    return {
      identifiers: { DOI: paper.doi, paperID: paper.paperId },
      title: paper.title,
      year: paper.year,
      authors: paper.authors?.map((i: any) => i.name) || [],
      abstract: paper.abstract,
      primaryVenue: paper.venue,
      source: "Connected Papers",
      tags: paper.fieldsOfStudy,
      type: "",
      _itemID: paper._itemID
    };
  }

  private async refresh(items: Zotero.Item[]): Promise<{ graphData: Graph; partialOrigins: number; source: string } | undefined> {
    if (this.disposed || !items.length || items.some((item) => !item || item.deleted || !item.isRegularItem())) return;
    this.graphController?.abort();
    const controller = this.graphController = new this.win.AbortController() as AbortController;
    const origins = this.itemIDs.join(",");
    const current = () => !this.disposed && !controller.signal.aborted && this.graphController === controller && this.itemIDs.join(",") === origins;
    ztoolkit.log("refresh", items);
    const result = await this.buildGraphData(items, controller.signal) as { graphData: Graph; partialOrigins: number; source: string } | undefined;
    if (!result?.graphData?.nodes || !current()) return;
    const graphData = result.graphData;
    await waitForGraphRenderer(this.frame, controller.signal);
    if (!current()) return;
    const frameWindow = this.frame.contentWindow as any, bridge = frameWindow?.RefFlowGraph;
    if (bridge?.version !== 1) throw new Error("Graph view did not load the supported rendering interface");
    const partialOrigins = result.partialOrigins;
    bridge.setGraph(graphData, { origins: this.itemIDs.map(String), retrievedAt: new Date().toISOString(), partialOrigins, source: result.source });
    this.graphEventCleanup?.();
    const onGraphEvent = (event: any) => {
      const detail = event.detail;
      if (!current() || detail?.version !== 1 || !["select", "hover", "open"].includes(detail.type)) return;
      const matchedPaper = detail.paperId
        ? (Object.values(graphData.nodes).find((paper: any) => paper.paperId === detail.paperId) as any)
        : undefined;
      if (detail.paperId && !matchedPaper) return;
      if (detail.type === "open" && matchedPaper) {
        const localItem = matchedPaper._itemID ? Zotero.Items.get(Number(matchedPaper._itemID)) : undefined;
        if (localItem && !localItem.deleted) {
          void this.views.utils.selectItemInLibrary(localItem, this.win, this.graphContainer);
        } else {
          const url = matchedPaper.doi ? `https://doi.org/${matchedPaper.doi}` : matchedPaper.url;
          if (url && /^https?:\/\//i.test(url)) Zotero.launchURL(url);
        }
        return;
      }
      this.setNodeState({ state: detail.type === "select" ? "selected" : "hover", paperID: detail.paperId });
      const target = this.relatedContainer?.querySelector(`.normal-items .${detail.type === "select" ? "selected" : "hover"}`) as HTMLElement;
      target?.scrollIntoView({ block: "nearest" });
    };
    frameWindow.addEventListener("refflow-graph-event", onGraphEvent);
    this.graphEventCleanup = () => frameWindow.removeEventListener("refflow-graph-event", onGraphEvent);
    return { graphData, partialOrigins, source: result.source };
  }

  private invalidateGraph() {
    this.graphController?.abort();
    this.graphEventCleanup?.();
    this.graphEventCleanup = undefined;
    this.graphSelectedID = "";
    (this.frame?.contentWindow as any)?.RefFlowGraph?.clear(getString("graph-origins-changed"));
    this.relatedContainer?.querySelectorAll(".normal-items .item,.prior-items .item,.deriv-items .item").forEach((node) => node.remove());
  }
}
