/** The subset of a Zotero 11 <library-view> that RefFlow uses. */
export interface LibraryView extends HTMLElement {
  readonly tabID: string;
  readonly loaded: boolean;
  readonly itemsView?: {
    id: string;
    getSelectedItems(): Zotero.Item[];
    onSelect?: {
      addListener(listener: () => void): void;
      removeListener(listener: () => void): void;
    };
  };
  getElement(id: string): HTMLElement | null;
}

interface HostPane {
  readonly libraryViews?: LibraryView[];
  readonly libraryView?: LibraryView | null;
  readonly itemsView?: LibraryView["itemsView"];
  selectItem(id: number, options?: { libraryView: LibraryView; noTabSwitch: boolean }): Promise<boolean>;
}

export function hostPane(win: Window): HostPane | undefined {
  return (win as Window & { ZoteroPane?: HostPane }).ZoteroPane;
}

export function owningView(node: Element): LibraryView | undefined {
  return node.closest?.<LibraryView>("library-view") ?? undefined;
}

/** Each reader deck retains its own PDF when another tab becomes active. */
export function readerForPane(body: Element, utils: { getReader(win: Window): _ZoteroTypes.ReaderInstance | undefined }) {
  if (owningView(body)) return undefined;
  const tab = body.closest?.("#zotero-context-pane-item-deck > [data-tab-id]");
  const tabID = tab?.getAttribute("data-tab-id");
  if (tabID) return Zotero.Reader.getByTabID(tabID);
  const win = body.ownerDocument.defaultView;
  return win ? utils.getReader(win) : undefined;
}

/** A reader's context deck has a distinct, sometimes hidden panel for each PDF tab. */
export function readerContext(doc: Document, tabID?: string): Element | null {
  const inner = doc?.getElementById("zotero-context-pane-inner");
  if (!inner || !tabID) return inner;
  const deck = doc.getElementById("zotero-context-pane-item-deck");
  if (!deck) return inner;
  return Array.from(deck.children).find(node => node.getAttribute("data-tab-id") === tabID) ?? null;
}

export function readerWindow(reader: { tabID?: string }, doc: Document): Window | undefined {
  const tabID = reader?.tabID;
  if (!tabID) return doc.defaultView ?? undefined;
  return Zotero.getMainWindows().find(win => !win.closed && (win as any).Zotero_Tabs?.selectedID === tabID);
}

export async function selectLibraryItem(item: Zotero.Item, win: Window, origin?: Element): Promise<boolean> {
  const pane = hostPane(win);
  if (!pane || win.closed || item.deleted || origin?.isConnected === false) return false;
  const source = origin ? owningView(origin) : undefined;
  const view = source ?? ((win as any).Zotero_Tabs?.selectedIsLibrary ? pane.libraryView : undefined);
  if (view) {
    if (!view.loaded || !view.isConnected || view !== pane.libraryView) return false;
    // Zotero resolves its default view after awaiting the item. Pin library actions
    // before that await, and never switch back over a more recent tab selection.
    const noTabSwitch = (win as any).Zotero_Tabs?.selectedIsLibrary === true;
    if (source && !noTabSwitch) return false;
    return pane.selectItem(item.id, { libraryView: view, noTabSwitch });
  }
  // Zotero 11 opens a library when needed, including in reader-only windows.
  // Zotero 10 selects its single library as part of selectItem().
  return pane.selectItem(item.id);
}
