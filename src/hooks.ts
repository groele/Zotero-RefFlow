import { config } from "../package.json";
import { connectFlowNetwork, disconnectFlowNetwork } from "./modules/flowNetwork";
import { registerPrefsScripts, registerPrefs, unregisterPrefs } from "./modules/prefs";
import {startRefBackup, stopRefBackup} from "./modules/refBackup";
import Views from "./modules/views";
import { LibrarySessions } from "./modules/librarySessions";
import type { LibraryView } from "./modules/libraryView";
import { registerMultiItemMenu } from "./modules/multiItemActions";
import type Addon from "./addon";
import { cleanupSync, cleanupAsync } from "./utils/lifecycle";
import { migrateRefNexusPreferences } from "./utils/identityMigration";
import { installFluent, uninstallFluent } from "./utils/fluentSource";
const registry = Zotero as typeof Zotero & Record<string, Addon | undefined>;

const loadingWindows = new Map<Window, Promise<void>>();
const windowControllers = new Map<Window, AbortController>();
let initializingViews: Promise<Views> | undefined;
let shuttingDown = false;
let activeViews: Views | undefined;
let sessions: LibrarySessions | undefined;
let unregisterMultiMenu: (() => void) | undefined;
let graphPaneID: string | undefined;

function registerGraphPane() {
  if (graphPaneID) return;
  const getGraph = (body: Element) => sessions?.graphFor(body);
  graphPaneID = Zotero.ItemPaneManager.registerSection({
    paneID: `${config.addonRef}-graph`,
    pluginID: config.addonID,
    header: { l10nID: "refflow-graph-pane-title", icon: `chrome://${config.addonRef}/content/icons/connectedpapers.png` },
    sidenav: { l10nID: "refflow-graph-pane-sidenav", icon: `chrome://${config.addonRef}/content/icons/connectedpapers.png` },
    onInit: ({ body, tabType, setEnabled }) => {
      activeViews?.attachDocument(body.ownerDocument);
      setEnabled(tabType === "library" && Boolean(getGraph(body)?.graphVisible));
    },
    onItemChange: ({ body, item, tabType, setEnabled }) => {
      setEnabled(tabType === "library" && Boolean(item?.isRegularItem() && getGraph(body)?.graphVisible));
    },
    onRender: ({ body, tabType }) => {
      if (tabType === "library") getGraph(body)?.mountRelatedPane(body as HTMLElement);
    },
    onDestroy: ({ body }) => getGraph(body)?.unmountRelatedPane(body as HTMLElement),
  }) || undefined;
}

async function onStartup() {
  await Promise.all([
    Zotero.initializationPromise,
    Zotero.unlockPromise,
    Zotero.uiReadyPromise,
  ]);
  if (shuttingDown || !addon.data.alive) return;
  migrateRefNexusPreferences((_globalThis as any).prefService);
  connectFlowNetwork(Zotero, "RefFlow");
  try { await Promise.all(Zotero.getMainWindows().map(win => onMainWindowLoad(win))); }
  catch (error) { disconnectFlowNetwork(); throw error; }
}

function initializeViews(): Promise<Views> {
  return initializingViews ??= (async () => {
    await installFluent(() => !shuttingDown && addon.data.alive);
    if (shuttingDown) throw new Error("RefFlow stopped during localization");
    await registerPrefs();
    if (shuttingDown) throw new Error("RefFlow stopped during startup");
    const views = new Views();
    activeViews = views;
    // Native sections can be constructed synchronously during registration.
    for (const win of Zotero.getMainWindows()) {
      if (!win.closed) views.attachDocument(win.document);
    }
    await views.onInit();
    if (shuttingDown) throw new Error("RefFlow stopped during startup");
    registry[config.addonInstance]!.views = views;
    sessions = new LibrarySessions(views);
    // A failure in an optional host integration must leave reference retrieval usable.
    try { unregisterMultiMenu = registerMultiItemMenu(views, sessions); }
    catch (error) { Zotero.logError(error instanceof Error ? error : new Error(String(error))); }
    try { registerGraphPane(); }
    catch (error) { Zotero.logError(error instanceof Error ? error : new Error(String(error))); }
    startRefBackup(views.storage);
    return views;
  })().catch(async error => {
    if (!shuttingDown) {
      cleanupSync(() => unregisterMultiMenu?.());
      unregisterMultiMenu = undefined;
      sessions?.dispose();
      sessions = undefined;
      await activeViews?.shutdown().catch(cleanupError => Zotero.logError(cleanupError));
      await cleanupAsync(uninstallFluent);
      activeViews = undefined;
      initializingViews = undefined;
    }
    throw error;
  });
}

async function onLibraryViewLoad(win: Window, view: LibraryView) {
  await onMainWindowLoad(win);
  sessions?.attach(win, view);
}

function onLibraryViewUnload(win: Window, view: LibraryView) {
  sessions?.detach(win, view);
}

function onMainWindowLoad(win: Window): Promise<void> {
  if (!win || win.closed || shuttingDown) return Promise.resolve();
  const pending = loadingWindows.get(win);
  if (pending) return pending;
  const controller = new (win as any).AbortController() as AbortController;
  windowControllers.set(win, controller);
  const current = () => !shuttingDown && !win.closed && !controller.signal.aborted;
  const task = (async () => {
    await Promise.all([Zotero.initializationPromise, Zotero.unlockPromise, Zotero.uiReadyPromise]);
    if (!current()) return;
    await initializeViews();
    if (current()) sessions?.attachWindow(win);
  })().finally(() => {
    if (loadingWindows.get(win) === task) loadingWindows.delete(win);
    if (windowControllers.get(win) === controller) windowControllers.delete(win);
  });
  loadingWindows.set(win, task);
  return task;
}

function onMainWindowUnload(win: Window) {
  cleanupSync(() => windowControllers.get(win)?.abort());
  sessions?.detachWindow(win);
}

async function onShutdown(): Promise<void> {
  shuttingDown = true;
  disconnectFlowNetwork();
  addon.data.alive = false;
  for (const controller of windowControllers.values()) cleanupSync(() => controller.abort());
  cleanupSync(() => unregisterMultiMenu?.());
  unregisterMultiMenu = undefined;
  // Release localized sections before the per-window Fluent resources.
  if (graphPaneID) cleanupSync(() => Zotero.ItemPaneManager.unregisterSection(graphPaneID!));
  graphPaneID = undefined;
  activeViews?.unregisterReferenceItemPane();
  sessions?.dispose();
  sessions = undefined;
  await Promise.allSettled([...loadingWindows.values(), ...(initializingViews ? [initializingViews] : [])]);
  for (const dispose of [...addon.data.preferenceCleanups]) cleanupSync(dispose);
  addon.data.preferenceCleanups.clear();
  delete addon.data.prefs;
  await cleanupAsync(stopRefBackup);
  await cleanupAsync(unregisterPrefs);
  await cleanupAsync(() => activeViews?.shutdown());
  await cleanupAsync(uninstallFluent);
  activeViews = undefined;
  initializingViews = undefined;
  cleanupSync(() => ztoolkit.unregisterAll());
  // Remove addon object
  addon.data.alive = false;
  cleanupSync(() => addon.data.dialog?.window?.close());
  if (registry[config.addonInstance] === addon) delete registry[config.addonInstance];
}

async function onPrefsEvent(type: string, data: { [key: string]: any }) {
  switch (type) {
    case "load":
      registerPrefsScripts(data.window);
      break;
    default:
      return;
  }
}

export default {
  onStartup,
  onShutdown,
  onPrefsEvent,
  onLibraryViewLoad,
  onLibraryViewUnload,
  onMainWindowLoad,
  onMainWindowUnload
};
