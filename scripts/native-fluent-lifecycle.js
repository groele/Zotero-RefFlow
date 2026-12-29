// Cold startup, native Fluent consumers and hot reload in an isolated library.
if (!/refflow-z10-release-/.test(Zotero.DataDirectory.dir)) throw new Error("Isolated profile required");
const { AddonManager } = ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs");
const id = "refflow@groele.github.io";
const installed = await AddonManager.getAddonByID(id);
const report = { version: Zotero.version, addonVersion: installed?.version, locale: Zotero.locale, tests: [] };
const save = () => Zotero.File.putContentsAsync(cfg.output, JSON.stringify(report, null, 2));
const check = (condition, reason) => { if (!condition) throw new Error(reason); };
async function waitFor(predicate, label, timeout = 20000) {
  const until = Date.now() + timeout;
  while (!await predicate()) {
    check(Date.now() < until, label);
    await Zotero.Promise.delay(50);
  }
}
const test = async (name, fn) => {
  try { report.tests.push({ name, ok: true, detail: await fn() }); }
  catch (error) { report.tests.push({ name, ok: false, error: String(error), stack: error?.stack }); }
  await save();
};
const language = Zotero.locale.split("-")[0];
const expected = { zh: "参考文献", it: "Riferimenti", en: "References" }[language] || "References";
const getLabel = async (doc, key, args = {}) => {
  const [message] = await doc.l10n.formatMessages([{ id: key, args }]);
  return message?.attributes?.find(attr => attr.name === "label")?.value;
};
async function nativeObserver(win) {
  const doc = win.document;
  const node = doc.createXULElement("menuitem");
  node.hidden = true;
  doc.documentElement.appendChild(node);
  try {
    const labels = [];
    for (const key of ["menu-new-window", "menu-new-library-tab"]) {
      const expected = await getLabel(doc, key);
      check(expected, "Missing host label " + key);
      doc.l10n.setAttributes(node, key);
      await waitFor(() => node.getAttribute("label") === expected, "Native observer did not translate " + key);
      labels.push(expected);
    }
    return labels;
  } finally { node.remove(); }
}
async function pane(win) {
  const doc = win.document;
  await waitFor(() => doc.getElementById("refflow-style"), "Window not initialized");
  const title = await getLabel(doc, "refflow-pane-title", { count: 0 });
  check(title?.includes(expected), "Wrong pane label " + title);
  const count = await getLabel(doc, "refflow-pane-title", { count: 4 });
  check(count?.includes("4"), "Dynamic pane count missing");
  return { title, count, native: await nativeObserver(win) };
}
await test("cold startup uses the requested locale and native observer", async () => {
  check(installed?.isActive && Zotero.ZoteroRefFlow?.views, "Missing active RefFlow");
  return pane(window);
});
await test("settings are translated in the same locale", async () => {
  const started = Date.now();
  const prefs = Zotero.Utilities.Internal.openPreferences("refflow-preferences");
  try {
    await waitFor(() => prefs.document.readyState === "complete" &&
      prefs.document.getElementById("zotero-prefpane-refflow"), "Settings did not mount", 90000);
    await prefs.document.l10n.ready;
    const subtitle = () => prefs.document.querySelector(".zrf-subtitle")?.textContent?.trim();
    await waitFor(subtitle, "No settings subtitle");
    const expected = await prefs.document.l10n.formatValue("refflow-prefs-subtitle");
    const prefix = { zh: "参考文献发现", it: "Scoperta riferimenti", en: "Reference discovery" }[language];
    check(expected && subtitle() === expected && (!prefix || expected.startsWith(prefix)), "Settings not localized");
    return { subtitle: subtitle(), elapsedMs: Date.now() - started };
  } finally { prefs.close(); await Zotero.Promise.delay(250); }
});
await test("hot reload restores both main windows and leaves native elements reactive", async () => {
  const other = window.openDialog("chrome://zotero/content/zoteroPane.xhtml", "", "chrome,dialog=no,resizable");
  try {
    await waitFor(() => other.ZoteroPane?.itemsView && other.document.getElementById("refflow-style"), "Second window did not load");
    const windows = [window, other], initial = await Promise.all(windows.map(pane));
    for (let i = 0; i < 2; i++) {
      await installed.disable();
      await waitFor(() => !Zotero.ZoteroRefFlow, "Plugin did not disable");
      check(!window.L10nRegistry.getInstance().hasSource(id), "Translation source survived disable");
      for (const [index, win] of windows.entries()) {
        const current = await nativeObserver(win);
        check(JSON.stringify(current) === JSON.stringify(initial[index].native), "Native translation drift during disable");
      }
      await installed.enable();
      await waitFor(() => Zotero.ZoteroRefFlow?.views, "Plugin did not enable");
      const next = await Promise.all(windows.map(pane));
      check(JSON.stringify(next) === JSON.stringify(initial), "Window translations changed after hot reload");
    }
    return { windows: initial, cycles: 2 };
  } finally { other.close(); await Zotero.Promise.delay(300); }
});
await Zotero.Promise.delay(500);
report.hostErrors = Zotero.getErrors(true).map(String);
await test("no unhandled exception at cold start or after lifecycle transitions", async () => {
  check(!report.hostErrors.some(message => /uncaught exception|unhandled rejection|refflow\.js/i.test(message)),
    JSON.stringify(report.hostErrors));
});
report.finished = new Date().toISOString();
report.passed = report.tests.filter(row => row.ok).length;
report.failed = report.tests.length - report.passed;
await save();
