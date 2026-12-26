import { config } from "../../package.json";
import { bindTabNavigation } from "./prefs/tabNavigation";
import { bindCacheMaintenancePanel } from "./prefs/cacheMaintenancePanel";
import { bindBackupPanel } from "./prefs/backupPanel";
import { bindServicePanel } from "./prefs/servicePanel";
import { bindPreferenceDependencies, setStatusFeedback } from "./prefs/dependencies";

export async function registerPrefs() {
  const prefOptions = {
    pluginID: config.addonID,
    id: `${config.addonRef}-preferences`,
    src: rootURI + "chrome/content/preferences.xhtml",
    label: config.addonName || "RefFlow",
    image: `chrome://${config.addonRef}/content/icons/favicon.png`,
    scripts: [rootURI + "chrome/content/scripts/preferences.js"],
    stylesheets: [rootURI + "chrome/content/assets/preferences.css"],
    defaultXUL: true,
  };
  await (Zotero as any).PreferencePanes.register(prefOptions);
}

const activeCachePanes = new WeakSet<Element>();

export function bindCachePreferences(win: Window) {
  const root = win.document.getElementById("zotero-prefpane-" + config.addonRef);
  if (!root || activeCachePanes.has(root)) return;
  activeCachePanes.add(root);

  const controller = new (win as Window & typeof globalThis).AbortController();
  const signal = controller.signal;
  const onSaved = () => setStatusFeedback(root, "prefs-status-saved");

  let refreshDependencies = () => {};
  const cachePanel = bindCacheMaintenancePanel(
    root,
    win,
    signal,
    onSaved,
    () => refreshDependencies(),
  );
  bindBackupPanel(root,win,signal);
  const servicePanel = bindServicePanel(root, win, signal, onSaved);
  const deps = bindPreferenceDependencies(
    root,
    win,
    signal,
    cachePanel.inputs,
    cachePanel.capacityInputs,
    servicePanel.updateKeyBadges,
  );
  refreshDependencies = deps.updateDependencies;

  bindTabNavigation(root, signal, () => {
    deps.updateDependencies();
    onSaved();
  });

  const dispose = () => {
    controller.abort();
    cachePanel.unsubscribe?.();
    for (const observer of deps.observers) Zotero.Prefs.unregisterObserver(observer);
    activeCachePanes.delete(root);
    addon.data.preferenceCleanups.delete(dispose);
  };

  root.addEventListener("unload", dispose, { once: true, signal });
  win.addEventListener("unload", dispose, { once: true, signal });
  addon.data.preferenceCleanups.add(dispose);

  cachePanel.updateUsage();
  cachePanel.updateLocation();
}

export function registerPrefsScripts(_window: Window) {
  bindCachePreferences(_window);
  if (!addon.data.prefs) {
    addon.data.prefs = { window: _window };
  } else {
    addon.data.prefs.window = _window;
  }
}

export function unregisterPrefs() {
  return (Zotero as any).PreferencePanes.unregister(`${config.addonRef}-preferences`);
}
