import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { selectLibraryItem, readerContext, readerWindow, readerForPane } from "../src/modules/libraryView";
import { registerMultiItemMenu } from "../src/modules/multiItemActions";
import { LibrarySessions } from "../src/modules/librarySessions";
import { waitForGraphRenderer } from "../src/modules/graphViewer";
import { navigateToPdfPage } from "../src/modules/readerNavigation";
import Views from "../src/modules/views";
import BatchImporter from "../src/modules/batchImporter";

test("native item selection stays with the owning library and never selects a hard-coded tab", async () => {
  const original = { loaded: true, isConnected: true };
  const other = { ...original };
  const calls: any[] = [];
  const win: any = {
    Zotero_Tabs: { selectedIsLibrary: true, select: () => assert.fail("forced tab switch") },
    ZoteroPane: { libraryView: original, selectItem: async (...args: any[]) => { calls.push(args); return true; } }
  };
  const row: any = { isConnected: true, closest: () => original };
  const item: any = { id: 73 };
  assert.ok(await selectLibraryItem(item, win, row));
  assert.equal(calls[0][1].libraryView, original);
  assert.equal(calls[0][1].noTabSwitch, true);
  win.ZoteroPane.libraryView = other;
  assert.equal(await selectLibraryItem(item, win, row), false);
  win.ZoteroPane.libraryView = original;
  original.loaded = false;
  assert.equal(await selectLibraryItem(item, win, row), false);
  assert.equal(calls.length, 1);
  win.ZoteroPane.libraryView = null;
  win.Zotero_Tabs.selectedIsLibrary = false;
  assert.ok(await selectLibraryItem(item, win));
  delete win.ZoteroPane.libraryView;
  assert.ok(await selectLibraryItem(item, win));
  assert.deepEqual(calls.slice(1), [[73], [73]]);
});

test("two reader windows and two context panels resolve by tab ID without a first-window fallback", () => {
  const z: any = Zotero, previous = z.getMainWindows;
  const windows = ["first", "second"].map(selectedID => ({ Zotero_Tabs: { selectedID } }));
  const children = ["first", "second"].map(id => ({ getAttribute: () => id }));
  const doc: any = { getElementById: (id: string) => id.endsWith("item-deck") ? { children } : {} };
  try {
    z.getMainWindows = () => windows;
    assert.equal(readerWindow({ tabID: "second" }, doc), windows[1]);
    assert.equal(readerContext(doc, "second"), children[1]);
    assert.equal(readerWindow({ tabID: "closed" }, doc), undefined);
    assert.equal(readerContext(doc, "closed"), null);
  } finally { z.getMainWindows = previous; }
});

test("background refresh never borrows the foreground tab's PDF or a closed reader", () => {
  const z: any = Zotero, previous = z.Reader;
  const utils: any = { getReader: () => assert.fail("queried active reader") };
  const pane: any = { closest: (selector: string) => selector === "library-view" ? null : { getAttribute: () => "tab-A" } };
  try {
    z.Reader = { getByTabID: (id: string) => id === "tab-A" ? { itemID: 81 } : undefined };
    assert.equal(readerForPane(pane, utils)?.itemID, 81);
    z.Reader.getByTabID = () => undefined;
    assert.equal(readerForPane(pane, utils), undefined);
    assert.equal(readerForPane({ closest: () => ({}) } as any, utils), undefined);
  } finally { z.Reader = previous; }
});

test("native batch menu uses the supplied selection, drops duplicate parents and rejects stale contexts", () => {
  const z: any = Zotero, previous = z.MenuManager;
  const win = {}, view = {}, context = { win, view, signal: new AbortController().signal };
  const first = { isRegularItem: () => true, id: 1 };
  const second = { isRegularItem: () => true, id: 2 };
  const attachment = { isAttachment: () => true, parentItem: first };
  let options: any, removed = "", visible = false;
  const ctx: any = { tabID: "A", menuElem: { ownerDocument: { defaultView: win } },
    setVisible: (value: boolean) => visible = value };
  const sessions: any = { commandContext: (owner: object, tabID: string) =>
    owner === win && tabID === "A" ? context : undefined };
  try {
    z.MenuManager = { registerMenu: (value: any) => { options = value; return "registered"; },
      unregisterMenu: (id: string) => removed = id };
    const dispose = registerMultiItemMenu({} as any, sessions);
    assert.equal(options.target, "main/library/item");
    const menu = options.menus[0];
    ctx.items = [first, attachment, { ...second, deleted: true }];
    menu.onShowing({}, ctx);
    assert.equal(visible, false);
    ctx.items.push(second);
    menu.onShowing({}, ctx);
    assert.equal(visible, true);
    ctx.tabID = "B";
    menu.onShowing({}, ctx);
    assert.equal(visible, false);
    for (const command of menu.menus) command.onCommand({}, ctx);
    dispose();
    assert.equal(removed, "registered");
  } finally { z.MenuManager = previous; }
});

test("a detached view cannot mount after its delayed layout restore or accept stale menu commands", async () => {
  let finish!: () => void, mountAttempts = 0, detached = 0;
  const restore = new Promise<void>(resolve => { finish = resolve; });
  const doc = { getElementById: () => null };
  const view: any = { loaded: true, isConnected: true, tabID: "A", ownerDocument: doc,
    getElement: () => { mountAttempts++; return null; } };
  const win: any = { document: doc, AbortController, ZoteroPane: { libraryViews: [view], libraryView: view },
    Zotero_Tabs: { selectedID: "A", selectedIsLibrary: true, getLoadPromise: () => restore } };
  const views: any = { isDisposed: () => false, attachWindow() {}, detachWindow() {}, detachLibraryView: () => detached++ };
  const sessions = new LibrarySessions(views);
  const toolkit: any = ztoolkit, previous = toolkit.UI;
  try {
    toolkit.UI = { appendElement() {} };
    sessions.attachWindow(win);
    const first = sessions.commandContext(win, "A");
    assert.ok(first);
    sessions.attach(win, view);
    assert.equal(sessions.commandContext(win, "A"), first);
    win.Zotero_Tabs.selectedIsLibrary = false;
    assert.equal(sessions.commandContext(win, "A"), undefined);
    sessions.detach(win, view);
    assert.equal(first.signal.aborted, true);
    finish();
    await restore;
    assert.equal(mountAttempts, 0);
    assert.equal(detached, 1);
  } finally { sessions.dispose(); toolkit.UI = previous; }
});

test("renderer readiness handles preloaded frames, load events and cancellation without polling", async () => {
  const frame: any = Object.assign(new EventTarget(), { ownerDocument: { defaultView: globalThis }, contentWindow: {} });
  const controller = new AbortController();
  const loading = waitForGraphRenderer(frame, controller.signal);
  frame.dispatchEvent(new Event("load"));
  await loading;
  const cancelled = waitForGraphRenderer(frame, controller.signal);
  controller.abort();
  await cancelled;
  frame.contentWindow.RefFlowGraph = { version: 1 };
  await waitForGraphRenderer(frame, new AbortController().signal);
});

test("a failed PDF open never navigates the old reader or an instance in another window", async () => {
  const z: any = Zotero, saved = z.Reader;
  const win: any = {};
  let moved = 0, opened = 0;
  const unrelated = { itemID: 1, navigate: () => moved++ };
  const views: any = { utils: { getReader: () => unrelated }, pdfAttachment: async () => ({ id: 2 }) };
  try {
    z.Reader = { _readers: [{ itemID: 2, navigate: () => moved++ }],
      open: async (id: number, loc: any, options: any) => {
        opened++;
        assert.equal(id, 2);
        assert.equal(options.window, win);
        assert.equal(loc.pageIndex, 2);
        return undefined;
      } };
    assert.equal(await navigateToPdfPage(views, { id: 4 } as any, 3, win), false);
    assert.equal(opened, 1);
    assert.equal(moved, 0);
  } finally { z.Reader = saved; }
});

test("an action on the same paper in two libraries uses only the initiating tab's cards", async () => {
  const z: any = Zotero, previous = z.getMainWindow;
  const item = { id: 42, isRegularItem: () => true, getField: () => "Same article" };
  const win: any = { ZoteroPane: { getSelectedItems: () => [item] }, Zotero_Tabs: { selectedID: "B" } };
  const used: string[] = [];
  const bodies = ["A", "B"].map(id => ({
    ownerDocument: { defaultView: win }, isConnected: true, references: [{}],
    getAttribute: () => "42", _cards: { runSettingsAction: () => used.push(id) }
  }));
  const views: any = Object.create(Views.prototype);
  views.utils = { getReader: () => undefined };
  views.panes = new Set(bodies);
  win.ZoteroPane.libraryView = { contains: (body: any) => body === bodies[1] };
  try {
    z.getMainWindow = () => win;
    await views.runSettingsAction("copy-text");
    assert.deepEqual(used, ["B"]);
    bodies[1].references = [];
    views.refreshReferences = async () => { bodies[1].references = [{}]; win.Zotero_Tabs.selectedID = "A"; };
    await assert.rejects(views.runSettingsAction("import-all"));
    assert.deepEqual(used, ["B"]);
  } finally { z.getMainWindow = previous; }
});

test("concurrent identical imports coalesce per owner without sharing cancellation across panes", async () => {
  const views: any = Object.create(Views.prototype);
  Object.assign(views, { importJobs: new Map(), importOwnerIDs: new WeakMap(), importOwnerSequence: 0,
    pendingImports: new WeakMap(), panes: new Set() });
  const importer: any = BatchImporter, original = importer.importAll;
  const parent = { libraryID: 2, id: 44, getCollections: () => [] };
  const first = {}, second = {}, jobs = new Map<object, Function>();
  const start = (owner: object) => views.importReferences(parent,
    [{ title: "same article", identifiers: { DOI: "10.1234/one" } }], { owner });
  try {
    importer.importAll = (_item: any, _refs: any, opts: any) => new Promise(resolve => jobs.set(opts.owner, resolve));
    const a = start(first), repeat = start(first), b = start(second);
    assert.equal(views.importJobs.size, 2);
    assert.equal(jobs.size, 2);
    jobs.get(first)!({ cancelled: true });
    assert.equal((await a).cancelled, true);
    assert.equal((await repeat).cancelled, true);
    assert.equal(views.importJobs.size, 1);
    jobs.get(second)!({ cancelled: false });
    assert.equal((await b).cancelled, false);
    assert.equal(views.importJobs.size, 0);
  } finally { importer.importAll = original; }
});
