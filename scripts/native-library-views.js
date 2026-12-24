// Run only via run-isolated-native.ps1 with an independent Zotero 11 profile.
if (!/refflow-z10-release-/.test(Zotero.DataDirectory.dir)) throw new Error("Isolated profile required");
const report = { version: Zotero.version, platform: Zotero.platformMajorVersion, tests: [] };
const checkpoints = report.checkpoints = [];
const record = name => checkpoints.push({ name, errors: Zotero.getErrors(true).length });
const check = (value, message) => { if (!value) throw new Error(message); };
const wait = async (probe, name) => {
  for (let i = 0; i < 200; i++) {
    const result = probe();
    if (result) return result;
    await Zotero.Promise.delay(40);
  }
  throw new Error("Timed out waiting for " + name);
};
const save = () => Zotero.File.putContentsAsync(cfg.output, JSON.stringify(report, null, 2));
const test = async (name, run) => {
  try { report.tests.push({ name, ok: true, detail: await run() }); }
  catch (error) { report.tests.push({ name, ok: false, error: String(error), stack: error?.stack, stage: report.stage }); }
  delete report.stage;
  record(name);
  await save();
};
const plugin = Zotero.ZoteroRefFlow, views = plugin.views;
const pane = window.ZoteroPane, tabs = window.Zotero_Tabs, first = pane.libraryView;
const getBody = (root, id) => [...Zotero.ZoteroRefFlow.views.getPanes()].find(body => body.isConnected && body._cards &&
  root.contains(body) && Number(body.getAttribute("data-refflow-item-id")) === id);
const mounted = view => view?.loaded && view.querySelectorAll(".refflow-graph-toggle").length === 1 &&
  view.querySelectorAll(".refflow-graph-view").length === 1;
const newTab = async win => {
  const id = win.Zotero_Tabs.addLibraryTab();
  await win.Zotero_Tabs.getLoadPromise(id);
  return wait(() => {
    const view = win.ZoteroPane.getLibraryView(id);
    return mounted(view) && view;
  }, "library view with exactly one graph");
};
const make = async title => {
  const item = new Zotero.Item("journalArticle");
  item.setField("title", title);
  await item.saveTx({ skipSelect: true });
  return item;
};
Zotero.Prefs.set("refflow.autoRefresh", false);
const a = await make("RefFlow isolated library A"), b = await make("RefFlow isolated library B");
const verifyMenu = async (items, registered = true, command) => {
  const document = window.document;
  const popup = document.getElementById("zotero-itemmenu");
  const view = pane.libraryView;
  report.stage = "select " + items.length;
  if (view.itemsView.getSelectedItems(true).join() !== items.map(item => item.id).join()) {
    await view.itemsView.selectItems(items.map(item => item.id));
  }
  await wait(() => view.itemsView.getSelectedItems(true).length === items.length, "real item selection");
  for (let attempt = 0; attempt < 3; attempt++) {
    // Each opening needs fresh native callbacks. Zotero releases them on popuphidden.
    report.stage = "build menu " + (registered ? "enabled" : "disabled");
    await pane.buildItemContextMenu();
    record(report.stage);
    try { return await checkPopup(popup, items.length, registered, command); }
    catch (error) {
      if (attempt === 2 || error?.name !== "PopupDismissed") throw error;
      record("native popup dismissed before inspection");
    }
  }
};
const checkPopup = async (popup, count, registered, command) => {
  report.stage = "show menu " + (registered ? "enabled" : "disabled");
  try {
    // Give the previous popup and the selection's queued layout work a turn to finish.
    await new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
    popup.openPopup(pane.libraryView.getElement("zotero-items-tree"), "after_start", 0, 0, false, false);
    await popupReady(popup, "native item menu");
    const menus = popup.querySelectorAll('menu[data-l10n-id="refflow-multi-menu-title"]');
    check(menus.length === Number(registered), "native menu count: " + menus.length);
    if (!registered) return;
    const menu = menus[0];
    check(menu.hidden === (count < 2), "menu visibility disagrees with selection");
    if (!menu.hidden) {
      menu.open = true;
      await popupReady(menu.querySelector("menupopup"), "native submenu");
      const actions = Array.from(menu.querySelectorAll('menuitem[data-l10n-id^="refflow-multi-menu-"]'));
      check(actions.length === 3 && actions.every(item => !item.disabled), "missing or disabled batch command");
      await wait(() => [menu, ...actions].every(item => item.getAttribute("label")), "localized native menu");
      const labels = actions.map(item => item.getAttribute("label"));
      if (command) actions.find(item => item.getAttribute("data-l10n-id") === command).doCommand();
      return labels;
    }
  } finally {
    popup.hidePopup();
    await wait(() => popup.state === "closed", "closed item menu");
  }
};
// A native popup may be dismissed by a focus change during add-on restart.
// Retry only that state, never a missing, duplicated, disabled or untranslated entry.
const popupReady = async (popup, name) => {
  for (let i = 0; i < 80; i++) {
    if (popup.state === "open") return;
    if (i > 5 && popup.state === "closed") {
      const error = new Error(name + " closed before inspection");
      error.name = "PopupDismissed";
      throw error;
    }
    await Zotero.Promise.delay(20);
  }
  throw new Error(name + " stuck in " + popup.state);
};
let second, bodyA, bodyB;
await save();
await test("native menus follow the selection and expose three localized batch actions", async () => {
  await verifyMenu([a]);
  return verifyMenu([a, b]);
});
await test("new tabs mount graph and sidebar independently, including duplicate load notifications", async () => {
  await pane.selectItem(a.id, { libraryView: first });
  bodyA = await wait(() => getBody(first, a.id), "first references pane");
  second = await newTab(window);
  await plugin.hooks.onLibraryViewLoad(window, second);
  await pane.selectItem(b.id, { libraryView: second });
  bodyB = await wait(() => getBody(second, b.id), "second references pane");
  check(mounted(first) && mounted(second) && bodyA !== bodyB, "missing or duplicate UI");
  check(!window.document.querySelector(".refflow-graph-view iframe"), "hidden library loaded an unused graph renderer");
  second.querySelector(".refflow-graph-toggle").click();
  await wait(() => second.querySelector(".refflow-graph-view iframe")?.contentWindow?.RefFlowGraph?.version === 1, "second graph renderer");
  check(first.querySelector(".refflow-graph-view").style.display === "none", "first graph changed");
  check(!first.querySelector(".refflow-graph-view iframe"), "opening the second graph loaded the first renderer");
  check(second.querySelector("#add-origin"), "second graph lost its own controls");
  check(window.document.querySelectorAll("#refflow-graph-style").length === 1, "duplicate stylesheet");
  return { libraries: pane.libraryViews.length, selected: [first, second].map(v => v.itemsView.getSelectedItems(true)) };
});
await test("locating a paper in the second tab leaves the first tab unchanged", async () => {
  await views.utils.selectItemInLibrary(a, window, bodyB);
  check(tabs.selectedID === second.tabID, "jumped to another tab");
  await wait(() => getBody(second, a.id), "same article in both tabs");
  bodyB = getBody(second, a.id);
  const original = views.utils.copyText;
  let copied = "";
  try {
    views.utils.copyText = text => { copied = text; };
    for (const [body, text] of [[bodyA, "First tab only"], [bodyB, "Second tab only"]]) {
      body.references = [{ title: text, text, authors: [], identifiers: {} }];
      await body._cards.render(body.references, () => true);
    }
    await views.runSettingsAction("copy-text");
    check(copied === "Second tab only", "used a different view's cards: " + copied);
    check(!await views.utils.selectItemInLibrary(b, window, bodyA), "background tab navigated");
    check(first.itemsView.getSelectedItems(true)[0] === a.id, "background selection changed");
    return { copied, selectedTab: tabs.selectedID };
  } finally { views.utils.copyText = original; }
});
await test("closing a tab aborts only its pending task and leaves no stale pane or duplicate controls", async () => {
  let left, right;
  const track = (body, register) => views.referenceTasks.run(body, "owned", async task => {
    register(task.signal);
    await new Promise(resolve => task.signal.addEventListener("abort", resolve, { once: true }));
  });
  const firstJob = track(bodyA, signal => { left = signal; });
  const secondJob = track(bodyB, signal => { right = signal; });
  try {
    await wait(() => left && right, "pending pane operations");
    tabs.close(second.tabID);
    await wait(() => right.aborted && !views.getPanes().has(bodyB), "released closed tab");
    check(!left.aborted && views.getPanes().has(bodyA) && mounted(first), "surviving view was disrupted");
    check(!second.querySelector(".refflow-graph-toggle,.refflow-graph-view"), "graph retained by closed view");
    for (let i = 0; i < 3; i++) {
      const next = await newTab(window);
      tabs.close(next.tabID);
      await wait(() => !next.isConnected && !next.querySelector(".refflow-graph-toggle"), "released replacement view");
    }
    check(mounted(first) && window.document.querySelectorAll("#refflow-graph-style").length === 1, "duplicated window controls");
    return { repeatedOpenClose: 3, firstStillRunning: !left.aborted, secondCancelled: right.aborted };
  } finally {
    views.referenceTasks.invalidate(bodyA);
    views.referenceTasks.invalidate(bodyB);
    await Promise.all([firstJob, secondJob]);
  }
});
await test("native prefetch cancels in-flight work when its originating library closes", async () => {
  const origin = await newTab(window);
  const saved = views.onlineReferences;
  const requested = [];
  let signal, release;
  try {
    views.onlineReferences = (item, task) => {
      requested.push(item.id);
      signal = task.signal;
      return new Promise(resolve => { release = resolve; });
    };
    await verifyMenu([a, b], true, "refflow-multi-menu-prefetch");
    await wait(() => release, "native prefetch request");
    check(!signal.aborted && [a.id, b.id].includes(requested[0]), "wrong menu selection");
    tabs.close(origin.tabID);
    await wait(() => signal.aborted, "prefetch cancellation");
    release({ references: [], source: "Crossref" });
    await Zotero.Promise.delay(100);
    check(requested.length === 1 && mounted(first), "cancelled menu processed a second item or disrupted the original tab");
    return { requested, aborted: signal.aborted };
  } finally {
    release?.(undefined);
    views.onlineReferences = saved;
    if (origin.isConnected) tabs.close(origin.tabID);
  }
});
await test("disabling and enabling twice cleans and restores both libraries", async () => {
  const { AddonManager } = ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs");
  const installed = await AddonManager.getAddonByID("refflow@groele.github.io");
  const other = await newTab(window);
  const doc = window.document;
  for (let i = 0; i < 2; i++) {
    const old = Zotero.ZoteroRefFlow;
    report.stage = "disable " + i;
    await installed.disable();
    record(report.stage);
    await wait(() => !Zotero.ZoteroRefFlow && !doc.querySelector(".refflow-graph-toggle,.refflow-graph-view,#refflow-graph-style"), "all UI removed");
    check(!doc.querySelector('menu[data-l10n-id="refflow-multi-menu-title"]'), "cached menu outlived its Fluent catalog");
    await verifyMenu([a, b], false);
    check(old.views.isDisposed() && old.views.referenceTasks.size === 0, "old tasks survived disable");
    report.stage = "enable " + i;
    await installed.enable();
    record(report.stage);
    await wait(() => Zotero.ZoteroRefFlow?.views && mounted(first) && mounted(other), "both libraries reattached");
    await verifyMenu([a, b]);
    check(doc.querySelectorAll("#refflow-graph-style").length === 1, "duplicate graph styles");
  }
  return { cycles: 2, libraries: 2 };
});
await test("a real reader-only window initializes without a library and accepts a later library tab", async () => {
  const attachment = await Zotero.Attachments.importFromFile({ file: cfg.fixtures + "\\single.pdf", parentItemID: a.id });
  const reader = await Zotero.Reader.open(attachment.id, undefined, { openInWindow: true });
  const owner = await wait(() => Zotero.getMainWindows().find(win => win !== window && win.Zotero_Tabs?.selectedID === reader?.tabID), "reader window");
  try {
    check(!owner.ZoteroPane.libraryView, "expected a reader-only window");
    await wait(() => owner.document.getElementById("refflow-graph-style"), "window initialization without a library");
    owner.document.getElementById("zotero-context-pane-inner").collapsed = false;
    const deck = owner.document.getElementById("zotero-context-pane-item-deck");
    const body = await wait(() => getBody(deck, a.id), "reader-only references pane");
    check(body.closest("[data-tab-id]")?.dataset.tabId === reader.tabID, "wrong reader tab");
    const library = await newTab(owner);
    check(mounted(first) && mounted(library), "new window interfered with original window");
    await new Promise(resolve => owner.requestAnimationFrame(() => owner.requestAnimationFrame(resolve)));
    return { readerWindow: true, nativePDF: attachment.id, initialLibraries: 0, laterLibraries: owner.ZoteroPane.libraryViews.length };
  } finally {
    owner.close();
    await wait(() => owner.closed && !Zotero.getMainWindows().includes(owner), "reader window unload");
  }
});
report.errors = Zotero.getErrors(true).map(String);
report.passed = report.tests.filter(row => row.ok).length;
report.failed = report.tests.length - report.passed;
report.finished = new Date().toISOString();
await save();
