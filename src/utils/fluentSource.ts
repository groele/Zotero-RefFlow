import { config } from "../../package.json";

type Source = object;
export interface Registry {
  hasSource(name: string): boolean;
  registerSources(sources: Source[]): void;
  removeSources(names: string[]): void;
}
type FileEntry = { path: string; source: string };
type FluentHost = Window & {
  L10nRegistry: { getInstance(): Registry };
  L10nFileSource: { createMock(name: string, meta: string, locales: string[], prepath: string, files: FileEntry[]): Source };
  Services: { locale: { availableLocales: string[] } };
};
const root = "refflow-l10n:{locale}/";
const sourceName = config.addonID;
const files = ["refflow-addon.ftl", "refflow-preferences.ftl"];
const languages = ["en-US", "zh-CN", "it-IT"];

/** Supply both files in the application locale, even where the plugin falls back to English. */
export async function loadCatalog(locales: string[], load: (path: string) => Promise<string>): Promise<FileEntry[]> {
  const catalogs = new Map<string, Promise<string>>();
  const entries: Promise<FileEntry>[] = [];
  for (const locale of new Set(locales)) {
    const language = languages.find(code => code === locale)
      ?? languages.find(code => code.split("-")[0] === locale.split("-")[0]) ?? "en-US";
    for (const filename of files) {
      const key = language + "/" + filename;
      const content = catalogs.get(key) ?? load("fluent/" + key);
      catalogs.set(key, content);
      entries.push(content.then(source => {
        if (!source?.trim()) throw new Error("Empty RefFlow translation file " + key);
        return { path: root.replace("{locale}",locale) + filename, source };
      }));
    }
  }
  return Promise.all(entries);
}

// Zotero 11 on Windows can omit Fluent's four title-bar messages. In that
// state Gecko rejects the automatic whole-document translation triggered
// by a source change. Only isolate a root that demonstrably has this bug.
const controls = ["minimize", "maximize", "restore-down", "close"].map(button =>
  ({ id: "browser-window-" + button + "-button" }));
interface NativeLocalizer {
  ready: Promise<unknown>;
  formatMessages(keys: {id: string}[]): Promise<Array<unknown>>;
  translateRoots(): Promise<void>;
  disconnectRoot(node: Element): void;
  connectRoot(node: Element, translate: boolean): void;
}
interface AffectedRoot {
  l10n: NativeLocalizer;
  node: Element;
}
type NativeDocument = Document & { l10n?: NativeLocalizer };

export async function affectedRoot(doc: NativeDocument): Promise<AffectedRoot | undefined> {
  const l10n = doc.l10n;
  const node = doc.documentElement;
  if (!l10n?.connectRoot || !l10n.disconnectRoot || !l10n.translateRoots || !l10n.formatMessages ||
      !node?.isConnected || !controls.every(({id}) => doc.querySelector('[data-l10n-id="' + id + '"]'))) return;
  await l10n.ready;
  if (!node.isConnected || doc.documentElement !== node) return;
  const messages = await l10n.formatMessages(controls);
  if (!node.isConnected || messages.length !== controls.length || messages.some(Boolean)) return;
  // A disconnected root resolves successfully. Gecko's disconnectRoot()
  // returns void, so checking this *before* detaching matters.
  try { await l10n.translateRoots(); }
  catch (error) {
    if (error !== undefined) throw error;
    if (node.isConnected && doc.documentElement === node && doc.l10n === l10n) return { l10n, node };
  }
}

export function changeSource(roots: AffectedRoot[], change: () => void) {
  const detached: AffectedRoot[] = [];
  try {
    for (const { l10n, node } of roots) {
      if (!node.isConnected) continue;
      l10n.disconnectRoot(node);
      detached.push({ l10n, node });
    }
    change();
  } finally {
    const failed: unknown[] = [];
    for (const { l10n, node } of detached.reverse()) {
      try { l10n.connectRoot(node, false); }
      catch (error) { failed.push(error); }
    }
    if (failed.length) throw new AggregateError(failed, "Unable to restore native Fluent observers");
  }
}

export async function inspectWindow(win: Window): Promise<AffectedRoot | undefined> {
  if (win.closed) return;
  const doc = win.document as NativeDocument;
  const controller = new (win as Window & typeof globalThis).AbortController();
  const unloaded = new Promise<undefined>(resolve => {
    win.addEventListener("unload", () => resolve(undefined), { once: true, signal: controller.signal });
  });
  try {
    const root = await Promise.race([affectedRoot(doc), unloaded]);
    if (!win.closed && win.document === doc) return root;
  } catch (error) {
    if (!win.closed && win.document === doc) throw error;
  } finally { controller.abort(); }
}

async function withNativeTranslations(change: () => void) {
  if (!Zotero.isWin || !/^11\./.test(Zotero.version)) return change();
  const windows = Zotero.getMainWindows().filter(win => !win.closed);
  const roots = await Promise.all(windows.map(inspectWindow));
  // Never await while an observer is detached. Native and plugin elements
  // added later must both continue to participate in normal Fluent updates.
  changeSource(roots.filter((value, i): value is AffectedRoot => !!value && !windows[i].closed), change);
}

let installed: Registry | undefined;
function currentHost() {
  return Zotero.getMainWindows().find(win => !win.closed) as FluentHost | undefined;
}

/** The host's item pane, MenuManager and preferences all resolve IDs through
 * document.l10n. Keep one source with only our own IDs for these native consumers. */
export async function installFluent(active: () => boolean): Promise<void> {
  if (installed || !active()) return;
  const win = currentHost();
  if (!win) return;
  const locales = Array.from(win.Services.locale.availableLocales);
  const file = Zotero.File as typeof Zotero.File & { getResourceAsync(uri: string): Promise<string> };
  const entries = await loadCatalog(locales, name => file.getResourceAsync(rootURI + name));
  if (!active()) return;
  await withNativeTranslations(() => {
    if (!active() || installed) return;
    // File reads and localization can outlive the window that opened first.
    const owner = currentHost();
    if (!owner) throw new Error("No live main window for RefFlow localization");
    const registry = owner.L10nRegistry.getInstance();
    if (registry.hasSource(sourceName)) throw new Error("RefFlow translation source already registered");
    const source = owner.L10nFileSource.createMock(sourceName, "app", locales, root, entries);
    registry.registerSources([source]);
    installed = registry;
  });
}

export async function uninstallFluent(): Promise<void> {
  const registry = installed;
  if (!registry) return;
  await withNativeTranslations(() => {
    if (installed !== registry) return;
    const current = currentHost()?.L10nRegistry.getInstance() ?? registry;
    if (current.hasSource(sourceName)) current.removeSources([sourceName]);
    installed = undefined;
  });
}
