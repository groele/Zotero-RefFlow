import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import { cacheReferenceResult } from "./referenceCache";
import { computeSharedReferences, computeCommonCitingWorks, type SourceReferenceList } from "./coCitation";
import { openCoCitationDialog } from "./coCitationDialog";
import { smartReferences } from "./referencePipeline";
import { fetchNeighborhoodReferences } from "./referenceNeighborhood";
import { buildRetrievalSignature, readPaneCachedReferences } from "./referenceSourceFetchers";

const MENU_ID = `${config.addonRef}-multi-item-menu`;

function getSelectedRegularItems(win: Window): Zotero.Item[] {
  const pane = (win as any).ZoteroPane;
  const items: Zotero.Item[] = typeof pane?.getSelectedItems === "function" ? pane.getSelectedItems() : [];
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
  const cached = await readPaneCachedReferences(views, item, "Auto", undefined, task as any);
  if (cached?.references?.length) return cached.references;
  const result = await smartReferences(views, item, undefined, task as any, true, false, label, false);
  if (result?.references?.length && views.storage && views.mayPersist(result)) {
    const sig = await buildRetrievalSignature(views, item, "Auto", undefined);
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
  const fetched = await fetchNeighborhoodReferences(views, item, "Citations", sig, true, task as any, label, false);
  return fetched?.references || [];
}

async function runBatchPrefetch(views: Views, win: Window): Promise<void> {
  const items = getSelectedRegularItems(win);
  if (items.length < 2) return;
  const controller = new AbortController();
  const progress = new ztoolkit.ProgressWindow(getString("multi-prefetch-title") || "RefFlow Batch Prefetch");
  progress.createLine({ text: `0 / ${items.length}`, progress: 0 }).show();
  const dummyLabel = win.document.createElement("span");
  let loaded = 0;
  let failed = 0;
  try {
    for (let i = 0; i < items.length; i++) {
      if (views.isDisposed() || win.closed) {
        controller.abort();
        break;
      }
      const item = items[i];
      progress.changeLine({
        text: `${i + 1} / ${items.length} · ${String(item.getField("title") || "").slice(0, 40)}`,
        progress: Math.round(((i + 1) / items.length) * 100),
      });
      try {
        const refs = await loadOrFetchReferences(views, item, controller.signal, dummyLabel);
        if (refs.length) loaded++;
      } catch (err) {
        failed++;
        ztoolkit.log("Batch prefetch item failed", err);
      }
    }
    progress.changeLine({
      text: getString("multi-prefetch-done", { args: { loaded, total: items.length, failed } })
        || `Prefetched ${loaded}/${items.length} papers`,
      progress: 100,
      type: failed ? "fail" : "success",
    });
    if (loaded > 0 && !views.isDisposed() && !win.closed) {
      const prefetchedIDs = new Set(items.map((it) => it.id));
      for (const body of views.getPanes()) {
        if (!body.isConnected || body.hasAttribute("aria-busy")) continue;
        if ((body as any).references?.length) continue;
        const paneItemID = Number(body.getAttribute("data-refflow-item-id"));
        if (!prefetchedIDs.has(paneItemID)) continue;
        const paneItem = Zotero.Items?.get?.(paneItemID) as Zotero.Item | undefined;
        if (paneItem?.isRegularItem?.() && !paneItem.deleted) {
          void views.refreshReferences(body as any, false, false, false, paneItem);
        }
      }
    }
  } finally {
    progress.startCloseTimer(4000);
  }
}

async function runSharedReferences(views: Views, win: Window): Promise<void> {
  const items = getSelectedRegularItems(win);
  if (items.length < 2) return;
  const controller = new AbortController();
  const progress = new ztoolkit.ProgressWindow(getString("multi-cocite-title") || "RefFlow Shared References");
  progress.createLine({ text: `0 / ${items.length}`, progress: 0 }).show();
  const dummyLabel = win.document.createElement("span");
  const sources: SourceReferenceList[] = [];
  try {
    for (let i = 0; i < items.length; i++) {
      if (views.isDisposed() || win.closed) {
        controller.abort();
        break;
      }
      const item = items[i];
      progress.changeLine({
        text: `${i + 1} / ${items.length} · ${String(item.getField("title") || "").slice(0, 40)}`,
        progress: Math.round(((i + 1) / items.length) * 100),
      });
      try {
        const refs = await loadOrFetchReferences(views, item, controller.signal, dummyLabel);
        sources.push({ itemID: item.id, title: String(item.getField("title") || ""), references: refs });
      } catch (err) {
        sources.push({ itemID: item.id, title: String(item.getField("title") || ""), references: [] });
        ztoolkit.log("Co-citation fetch failed for item", err);
      }
    }
  } finally {
    progress.startCloseTimer(1500);
  }
  if (views.isDisposed() || win.closed) return;
  const entries = computeSharedReferences(sources, 2);
  await openCoCitationDialog(views, win, items, entries, "references");
}

async function runCommonCitingWorks(views: Views, win: Window): Promise<void> {
  const items = getSelectedRegularItems(win).slice(0, 8);
  if (items.length < 2) return;
  const controller = new AbortController();
  const progress = new ztoolkit.ProgressWindow(getString("multi-common-citing-title") || "RefFlow Common Citing Works");
  progress.createLine({ text: `0 / ${items.length}`, progress: 0 }).show();
  const dummyLabel = win.document.createElement("span");
  const sources: SourceReferenceList[] = [];
  try {
    for (let i = 0; i < items.length; i++) {
      if (views.isDisposed() || win.closed) {
        controller.abort();
        break;
      }
      const item = items[i];
      progress.changeLine({
        text: `${i + 1} / ${items.length} · ${String(item.getField("title") || "").slice(0, 40)}`,
        progress: Math.round(((i + 1) / items.length) * 100),
      });
      try {
        const citing = await loadOrFetchCitations(views, item, controller.signal, dummyLabel);
        sources.push({ itemID: item.id, title: String(item.getField("title") || ""), references: citing });
      } catch (err) {
        sources.push({ itemID: item.id, title: String(item.getField("title") || ""), references: [] });
        ztoolkit.log("Common citing works fetch failed for item", err);
      }
    }
  } finally {
    progress.startCloseTimer(1500);
  }
  if (views.isDisposed() || win.closed) return;
  const entries = computeCommonCitingWorks(sources, 2);
  await openCoCitationDialog(views, win, items, entries, "citing");
}

export function attachMultiItemMenu(views: Views, win: Window): () => void {
  const doc: any = win.document;
  const itemMenu = doc.getElementById("zotero-itemmenu");
  if (!itemMenu || typeof doc.createXULElement !== "function") return () => {};
  doc.getElementById(MENU_ID)?.remove();

  const controller = new (win as any).AbortController() as AbortController;
  const menu = doc.createXULElement("menu");
  menu.id = MENU_ID;
  menu.setAttribute("label", config.addonName || "Zotero RefFlow");
  const popup = doc.createXULElement("menupopup");

  const prefetchItem = doc.createXULElement("menuitem");
  prefetchItem.setAttribute("label", getString("multi-menu-prefetch") || "Batch Prefetch Reference Cache");
  prefetchItem.addEventListener("command", () => { void runBatchPrefetch(views, win); }, { signal: controller.signal });

  const cociteItem = doc.createXULElement("menuitem");
  cociteItem.setAttribute("label", getString("multi-menu-cocite") || "Find Shared References (Co-Citations)");
  cociteItem.addEventListener("command", () => { void runSharedReferences(views, win); }, { signal: controller.signal });

  const commonCitingItem = doc.createXULElement("menuitem");
  commonCitingItem.setAttribute("label", getString("multi-menu-common-citing") || "Find Common Citing Works (Frontier)");
  commonCitingItem.addEventListener("command", () => { void runCommonCitingWorks(views, win); }, { signal: controller.signal });

  popup.append(prefetchItem, cociteItem, commonCitingItem);
  menu.append(popup);
  itemMenu.append(menu);

  const onShowing = () => {
    const count = getSelectedRegularItems(win).length;
    menu.hidden = count < 2;
  };
  itemMenu.addEventListener("popupshowing", onShowing, { signal: controller.signal });

  return () => {
    controller.abort();
    menu.remove();
  };
}
