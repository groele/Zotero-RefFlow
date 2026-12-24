import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import { cacheReferenceResult } from "./referenceCache";
import { computeSharedReferences, computeCommonCitingWorks, type SourceReferenceList } from "./coCitation";
import { openCoCitationDialog } from "./coCitationDialog";
import { smartReferences } from "./referencePipeline";
import { fetchNeighborhoodReferences } from "./referenceNeighborhood";
import { buildRetrievalSignature, readPaneCachedReferences } from "./referenceSourceFetchers";

import type { LibraryContext, LibrarySessions } from "./librarySessions";

function regularItems(items: Zotero.Item[] = []): Zotero.Item[] {
  const seen = new Set<number>();
  const out: Zotero.Item[] = [];
  for (const raw of items) {
    const item = raw?.isAttachment?.() ? raw.parentItem : raw;
    if (item?.isRegularItem?.() && !item.deleted && !seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export async function loadOrFetchReferences(
  views: Views,
  item: Zotero.Item,
  signal: AbortSignal,
  label: HTMLElement,
): Promise<ItemBaseInfo[]> {
  const task = {
    signal,
    isCurrent: () => !signal.aborted && !views.isDisposed(),
  };
  const cached = await readPaneCachedReferences(views, item, "Auto", undefined, task);
  if (!task.isCurrent() || item.deleted) return [];
  if (cached?.references?.length) return cached.references;
  const sig = await buildRetrievalSignature(views, item, "Auto", undefined);
  if (!task.isCurrent()) return [];
  const result = await smartReferences(views, item, undefined, task, true, false, label, false);
  if (!task.isCurrent() || item.deleted) return [];
  const confirmed = await buildRetrievalSignature(views, item, "Auto", undefined);
  if (!task.isCurrent() || item.deleted || sig !== confirmed) return [];
  if (result?.references?.length && views.storage && views.mayPersist(result)) {
    await views.storage.set(item, "References-Auto", cacheReferenceResult(result, sig));
  }
  return result?.references || [];
}

async function loadOrFetchCitations(
  views: Views,
  item: Zotero.Item,
  signal: AbortSignal,
  label: HTMLElement,
): Promise<ItemBaseInfo[]> {
  const task = {
    signal,
    isCurrent: () => !signal.aborted && !views.isDisposed(),
  };
  const sig = await buildRetrievalSignature(views, item, "Citations", undefined);
  if (!task.isCurrent() || item.deleted) return [];
  const fetched = await fetchNeighborhoodReferences(views, item, "Citations", sig, true, task, label, false);
  return fetched?.references || [];
}

type Action = "prefetch" | "cocite" | "common-citing";
type MenuContext = _ZoteroTypes.MenuManager.LibraryMenuContext;
const actions: Action[] = ["prefetch", "cocite", "common-citing"];
const titles = { prefetch: "multi-prefetch-title", cocite: "multi-cocite-title", "common-citing": "multi-common-citing-title" };

async function runAction(views: Views, context: LibraryContext, items: Zotero.Item[], action: Action) {
  const { signal, win, view } = context;
  const current = () => !views.isDisposed() && !win.closed && !signal.aborted;
  const citations = action === "common-citing";
  if (citations) items = items.slice(0, 8);
  const progress = new ztoolkit.ProgressWindow(getString(titles[action]), { window: win, signal, closeTime: -1 });
  progress.createLine({ text: `0 / ${items.length}`, progress: 0 }).show();
  const label = win.document.createElement("span");
  const sources: SourceReferenceList[] = [];
  const loaded = new Set<number>();
  let failed = 0;
  try {
    for (const [i, item] of items.entries()) {
      if (!current()) return;
      const title = String(item.getField("title") || "");
      progress.changeLine({
        text: `${i + 1} / ${items.length} · ${title.slice(0, 40)}`,
        progress: Math.round(((i + 1) / items.length) * 100),
      });
      let references: ItemBaseInfo[] = [];
      try {
        if (!item.deleted) {
          const fetch = citations ? loadOrFetchCitations : loadOrFetchReferences;
          references = await fetch(views, item, signal, label);
        }
      } catch (error) {
        if (!current()) return;
        failed++;
        ztoolkit.log("RefFlow batch item failed", error);
      }
      if (references.length) loaded.add(item.id);
      if (action !== "prefetch") sources.push({ itemID: item.id, title, references });
    }
    if (!current()) return;
    if (action === "prefetch") {
      progress.changeLine({
        text: getString("multi-prefetch-done", { args: { loaded: loaded.size, total: items.length, failed } }),
        progress: 100, type: failed ? "fail" : "success",
      });
      // Never force another provider lookup or overwrite another tab's results.
      for (const body of views.getPanes()) {
        if (body.ownerDocument !== win.document || (view && !view.contains(body))) continue;
        if (!body.isConnected || body.hasAttribute("aria-busy") || (body as any).references?.length) continue;
        if (body.getAttribute("data-refflow-type") !== "References") continue;
        const id = Number(body.getAttribute("data-refflow-item-id"));
        if (!loaded.has(id)) continue;
        const item = Zotero.Items.get(id);
        if (item && !item.deleted && current()) await views.refreshReferences(body as any, true, false, false, item, undefined, true);
      }
      return;
    }
    const entries = citations ? computeCommonCitingWorks(sources, 2) : computeSharedReferences(sources, 2);
    await openCoCitationDialog(views, win, items, entries, citations ? "citing" : "references");
  } finally {
    progress.startCloseTimer(signal.aborted ? 0 : action === "prefetch" ? 4000 : 1500);
  }
}

/** One native registration handles all current and future windows. */
export function registerMultiItemMenu(views: Views, sessions: LibrarySessions): () => void {
  const active = new WeakMap<LibraryContext, Set<Action>>();
  const resolve = (ctx: MenuContext) => {
    const win = ctx.menuElem?.ownerDocument?.defaultView;
    return win ? sessions.commandContext(win, ctx.tabID) : undefined;
  };
  const menuID = Zotero.MenuManager.registerMenu({
    menuID: "multi-item-menu",
    pluginID: config.addonID,
    target: "main/library/item",
    menus: [{
      menuType: "submenu",
      l10nID: "refflow-multi-menu-title",
      onShowing(_event, ctx) {
        ctx.setVisible(Boolean(resolve(ctx)) && regularItems(ctx.items).length >= 2);
      },
      menus: actions.map(action => ({
        menuType: "menuitem" as const,
        l10nID: `refflow-multi-menu-${action}`,
        onShowing(_event: Event, ctx: MenuContext) {
          const context = resolve(ctx);
          ctx.setEnabled(Boolean(context && !active.get(context)?.has(action)));
        },
        onCommand(_event: Event, ctx: MenuContext) {
          const context = resolve(ctx);
          if (!context || context.signal.aborted || views.isDisposed()) return;
          const items = regularItems(ctx.items);
          const running = active.get(context) ?? new Set<Action>();
          if (items.length < 2 || running.has(action)) return;
          active.set(context, running);
          running.add(action);
          void runAction(views, context, items, action)
            .catch(error => { if (!context.signal.aborted) Zotero.logError(error); })
            .finally(() => running.delete(action));
        }
      }))
    }]
  });
  if (!menuID) throw new Error("RefFlow multi-item menu registration failed");
  return () => { Zotero.MenuManager.unregisterMenu(menuID); };
}
