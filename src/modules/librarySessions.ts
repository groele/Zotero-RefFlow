import { config } from "../../package.json";
import { cleanupSync } from "../utils/lifecycle";
import ConnectedPapers from "./connectedpapers";
import { addGraphStyles } from "./graphStyles";
import { hostPane, owningView, type LibraryView } from "./libraryView";
import { restoreLegacySidebarLayout } from "./sidebarLayout";
import type Views from "./views";

export interface LibraryContext {
  readonly win: Window;
  readonly view?: LibraryView;
  readonly signal: AbortSignal;
}

/** One lifetime per native view. A reader-only window owns no library session. */
class LibrarySession implements LibraryContext {
  private readonly controller: AbortController;
  readonly signal: AbortSignal;
  graph?: ConnectedPapers;

  constructor(private views: Views, readonly win: Window, readonly view?: LibraryView) {
    this.controller = new (win as any).AbortController();
    this.signal = this.controller.signal;
  }

  async mount() {
    // Zotero 11 emits onLibraryViewLoad before restoring the first collection.
    // The tab promise settles after that restore, even during a hot reload.
    if (this.view) await (this.win as any).Zotero_Tabs?.getLoadPromise?.(this.view.tabID);
    if (this.signal.aborted || this.win.closed || this.views.isDisposed()) return;
    if (this.view && (!this.view.loaded || !this.view.isConnected)) return;
    this.graph = new ConnectedPapers(this.views, this.win, this.view, this.signal);
    this.graph.init();
  }

  dispose() {
    if (this.signal.aborted) return;
    this.controller.abort();
    cleanupSync(() => this.graph?.shutdown());
    if (this.view) this.views.detachLibraryView(this.view);
  }
}

/** Window resources and view resources have different owners in Zotero 11. */
export class LibrarySessions {
  private windows = new Map<Window, Map<LibraryView | Window, LibrarySession>>();

  constructor(private readonly views: Views) {}

  attachWindow(win: Window) {
    if (win.closed || this.windows.has(win) || this.views.isDisposed()) return;
    this.windows.set(win, new Map());
    try {
      restoreLegacySidebarLayout(win.document);
      this.views.attachWindow(win);
      addGraphStyles(win.document);
      const existing = hostPane(win)?.libraryViews;
      if (existing) {
        for (const view of existing) this.attach(win, view);
      } else {
        // Only Zotero 10 lacks the libraryViews API. Its one tree belongs to the window.
        this.attach(win);
      }
    } catch (error) {
      this.detachWindow(win);
      throw error;
    }
  }

  attach(win: Window, view?: LibraryView) {
    const sessions = this.windows.get(win);
    const key = view ?? win;
    if (!sessions || sessions.has(key) || win.closed || this.views.isDisposed()) return;
    if (view && (!view.loaded || !view.isConnected || view.ownerDocument !== win.document ||
        !hostPane(win)?.libraryViews?.includes(view))) return;
    const session = new LibrarySession(this.views, win, view);
    sessions.set(key, session);
    void session.mount().catch(error => {
      if (session.signal.aborted) return;
      cleanupSync(() => session.graph?.shutdown());
      Zotero.logError(error instanceof Error ? error : new Error(String(error)));
    });
  }

  graphFor(body: Element) {
    const win = body.ownerDocument.defaultView;
    return win ? this.windows.get(win)?.get(owningView(body) ?? win)?.graph : undefined;
  }

  commandContext(win: Window, tabID: string): LibraryContext | undefined {
    const sessions = this.windows.get(win);
    const pane = hostPane(win);
    if (!sessions || !pane || win.closed) return;
    const view = pane.libraryView;
    const tabs = (win as any).Zotero_Tabs;
    if (pane.libraryViews && (!view?.loaded || !view.isConnected || view.tabID !== tabID ||
        !tabs?.selectedIsLibrary || tabs.selectedID !== tabID)) return;
    return sessions.get(view ?? win);
  }

  detach(win: Window, view: LibraryView) {
    const sessions = this.windows.get(win);
    const session = sessions?.get(view);
    sessions?.delete(view);
    session?.dispose();
  }

  detachWindow(win: Window) {
    const sessions = this.windows.get(win);
    if (!sessions) return;
    this.windows.delete(win);
    for (const session of sessions.values()) cleanupSync(() => session.dispose());
    cleanupSync(() => this.views.detachWindow(win));
    cleanupSync(() => win.document.getElementById(`${config.addonRef}-graph-style`)?.remove());
  }

  dispose() {
    for (const win of this.windows.keys()) this.detachWindow(win);
  }
}
