import { getString } from "../utils/locale";
import { importErrorText, importFailureText } from "./importErrors";
import type { GraphCardContext } from "./graphCard";

/**
 * Handles reference import and collection picker for graph node cards.
 */
export async function handleGraphCardImport(
  info: ItemInfo,
  originsAtRender: number[],
  itemNode: HTMLElement,
  importAction: any,
  ctx: GraphCardContext,
  event: MouseEvent
): Promise<void> {
  if (ctx.isDisposed() || importAction.disabled || !itemNode.isConnected) return;
  if (info._itemID) {
    const existing = Zotero.Items.get(info._itemID as number);
    if (existing && !existing.deleted) {
      await ctx.views.utils.selectItemInLibrary(existing, ctx.win, itemNode);
    }
    return;
  }

  if (originsAtRender.join(",") !== ctx.getItemIDs().join(",")) return;
  const DOI = info.identifiers?.DOI || "";
  const originItems = originsAtRender
    .map((id) => Zotero.Items.get(id))
    .filter((item): item is Zotero.Item => Boolean(item));

  const add = async (collections: number[]) => {
    if (
      ctx.isDisposed() ||
      importAction.disabled ||
      !itemNode.isConnected ||
      originsAtRender.join(",") !== ctx.getItemIDs().join(",")
    ) {
      return;
    }
    importAction.disabled = true;
    importAction.setAttribute("aria-busy", "true");
    importAction.title = getString("cards-importing-doi");
    const popupWin = new ztoolkit.ProgressWindow(getString("cards-importing-doi"), { window: ctx.win, signal: ctx.signal, closeTime: -1 })
      .createLine({ text: DOI, type: "default" })
      .show();
    try {
      if (!originItems.length || originItems.length !== originsAtRender.length || originItems.some((item) => item.deleted)) {
        throw new Error(getString("graph-origins-changed"));
      }
      const result = await ctx.views.importReferences(originItems[0], [info], {
        owner: ctx.owner,
        collections,
        relatedParents: originItems.slice(1),
        downloadOA: false,
        createSubCollection: false,
        createManifestNote: false,
      });
      if (result.cancelled) throw new Error(getString("cards-import-cancelled"));
      if (result.failedCount) throw new Error(importFailureText(result.failures[0]));
      if (info._item) info._itemID = info._item.id;
      if (result.importedCount > 0 || result.existingCount > 0) {
        for (const body of ctx.views.getPanes()) {
          if (body.isConnected) (body as any)._cards?.invalidateLibraryMatches?.();
        }
      }
      popupWin.changeHeadline(getString("cards-import-complete"));
      popupWin.changeLine({ type: "success" });
      if (!ctx.isDisposed() && itemNode.isConnected && originsAtRender.join(",") === ctx.getItemIDs().join(",")) {
        ctx.getRelatedContainer()?.querySelector<HTMLElement>("#build-graph")?.click();
      }
    } catch (error) {
      popupWin.changeLine({ text: importErrorText(error), type: "fail" });
      ztoolkit.log(error);
    } finally {
      popupWin.startCloseTimer(3000);
      importAction.disabled = false;
      importAction.removeAttribute("aria-busy");
      importAction.title = getString(info._itemID ? "cards-show-library" : "cards-import");
      importAction.setAttribute("aria-label", importAction.title);
    }
  };

  const collections: number[] = originItems[0]
    ? ctx.views.utils.importCollections(originItems[0], ctx.win)
    : [];

  if (event.ctrlKey || event.metaKey) {
    const menuPopup = ctx.doc.createElementNS(
      "http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul",
      "menupopup"
    ) as XUL.MenuPopup;
    const libId = originItems[0]?.libraryID;
    if (!libId) return;
    ctx.doc.documentElement.append(menuPopup);
    const remove = () => menuPopup.remove();
    ctx.signal.addEventListener("abort", remove, { once: true });
    menuPopup.addEventListener("popuphidden", event => {
      if (event.target !== menuPopup) return;
      ctx.signal.removeEventListener("abort", remove);
      remove();
    }, { signal: ctx.signal });
    const cols = Zotero.Collections.getByLibrary(libId);
    for (const col of cols) {
      const menuItem = Zotero.Utilities.Internal.createMenuForTarget(
        col,
        menuPopup,
        null as any,
        async (ev: any, collection: any) => {
          if (ev.target.tagName === "menuitem") {
            ztoolkit.log(collection);
            menuPopup.remove();
            await add([collection.id]);
            ev.stopPropagation();
          }
        }
      );
      menuPopup.append(menuItem);
    }
    (menuPopup as any).openPopup(itemNode, "after_start", 0, 0, true, false);
  } else {
    await add(collections);
  }
}
