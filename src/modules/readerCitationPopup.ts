import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import { matchSelectionToReferences } from "./citationContext";
import { readPaneCachedReferences } from "./referenceSourceFetchers";
import { formatReferenceNumber } from "./referenceCardBadges";
import { importSummaryText, importErrorText } from "./importErrors";

import { readerContext, readerWindow } from "./libraryView";

function findActivePaneBodyForItem(views: Views, parentID: number, hostDoc: Document, tabID?: string): HTMLElement | undefined {
  const context = readerContext(hostDoc, tabID);
  for (const body of views.getPanes()) {
    if (body.ownerDocument !== hostDoc || !body.isConnected || Number(body.getAttribute("data-refflow-item-id")) !== parentID) continue;
    if (context?.contains(body)) return body;
  }
}

function isCurrentReader(win: Window, tabID?: string): boolean {
  return !win.closed && (!tabID || (win as any).Zotero_Tabs?.selectedID === tabID);
}

function invalidateOpenPanesForItem(views: Views, parentID: number): void {
  for (const body of views.getPanes()) {
    if (body.isConnected && Number(body.getAttribute("data-refflow-item-id")) === parentID) {
      (body as any)._cards?.invalidateLibraryMatches?.();
    }
  }
}

function openRefFlowSidebarTab(hostDoc?: Document): void {
  if (!hostDoc) return;
  const contextInner = hostDoc.getElementById("zotero-context-pane-inner") as any;
  if (contextInner && contextInner.collapsed) contextInner.collapsed = false;
  const sidenavBtn = hostDoc.querySelector<HTMLElement>(
    `#zotero-context-pane-sidenav [data-pane$="-${config.addonRef}-references"]`,
  );
  sidenavBtn?.click?.();
}

function looksLikeCitationSelection(text: string): boolean {
  return /\[\s*\d+(?:\s*[-–,\s]+\d+)*\s*\]|\([A-Z][^()]{1,60}(?:18|19|20)\d{2}[a-z]?\)/.test(text);
}

async function resolveReferencesForParent(views: Views, parent: Zotero.Item, hostWin: Window, reader?: any): Promise<ItemBaseInfo[]> {
  const body = findActivePaneBodyForItem(views, parent.id, hostWin.document, reader?.tabID);
  const loaded = (body as any)?.references as ItemBaseInfo[] | undefined;
  if (body && loaded?.length && (body.getAttribute("data-refflow-result-type") || "References") === "References") {
    return loaded;
  }
  const controller = new AbortController();
  const cached = await readPaneCachedReferences(
    views,
    parent,
    String(Zotero.Prefs.get(`${config.addonRef}.prioritySource`) || "Auto"),
    reader,
    { signal: controller.signal, isCurrent: () => !views.isDisposed() } as any,
  ).catch(() => undefined);
  return cached?.references || [];
}

function focusReferenceInSidebar(views: Views, parent: Zotero.Item, ref: ItemBaseInfo, hostWin: Window, tabID?: string): void {
  const hostDoc = hostWin.document;
  openRefFlowSidebarTab(hostDoc);
  const body = findActivePaneBodyForItem(views, parent.id, hostDoc, tabID);
  if (!body) return;
  const cards = (body as any)._cards;
  if (typeof cards?.focusReference === "function") {
    cards.focusReference(ref);
    return;
  }
  const num = ref.number ? String(ref.number) : "";
  const rows = Array.from(body.querySelectorAll(".reference-item")) as unknown as HTMLElement[];
  const row = rows.find(
    (el) => el && ((el as any).reference === ref || (num && el.dataset?.referenceNumber === num) || (ref.title && (el as any).reference?.title === ref.title)),
  );
  if (row) {
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    row.focus({ preventScroll: true });
    row.classList.add("selected");
  }
}

function renderPopupMatches(
  doc: Document,
  container: HTMLElement,
  matches: ItemBaseInfo[],
  parent: Zotero.Item,
  views: Views,
  hostWin: Window,
  tabID?: string,
): void {
  container.replaceChildren();
  const header = doc.createElement("div");
  header.style.cssText = "display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:600;opacity:.78;margin-bottom:4px;";
  header.textContent = getString("reader-popup-heading", { args: { count: matches.length } }) || `RefFlow (${matches.length})`;
  container.append(header);

  for (const ref of matches) {
    const card = doc.createElement("div");
    card.style.cssText = "display:flex;flex-direction:column;gap:3px;padding:5px 7px;margin-top:3px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 14%,transparent);background:color-mix(in srgb,currentColor 3%,transparent);font-size:11.5px;";

    const top = doc.createElement("div");
    top.style.cssText = "font-weight:600;line-height:1.35;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;";
    const prefix = ref.number ? `${formatReferenceNumber(ref.number)} ` : "";
    top.textContent = `${prefix}${ref.title || ref.text || "Reference"}`;

    const meta = doc.createElement("div");
    meta.style.cssText = "font-size:10.5px;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
    const authors = (ref.authors || []).slice(0, 2).join(", ");
    meta.textContent = [authors, ref.year, ref.publicationVenue].filter(Boolean).join(" · ");

    const actions = doc.createElement("div");
    actions.style.cssText = "display:flex;align-items:center;gap:5px;margin-top:2px;flex-wrap:wrap;";

    const mkBtn = (text: string, accent = false) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.textContent = text;
      btn.style.cssText = `appearance:none;padding:1px 7px;height:20px;border-radius:4px;font-size:10.5px;font-weight:500;cursor:pointer;border:1px solid ${
        accent ? "color-mix(in srgb,#245ac7 42%,transparent)" : "color-mix(in srgb,currentColor 18%,transparent)"
      };background:${accent ? "color-mix(in srgb,#245ac7 12%,transparent)" : "transparent"};color:inherit;`;
      return btn;
    };

    const locateBtn = mkBtn(getString("reader-popup-locate") || "Locate in Sidebar");
    locateBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (isCurrentReader(hostWin, tabID)) focusReferenceInSidebar(views, parent, ref, hostWin, tabID);
    });
    actions.append(locateBtn);

    const importBtn = mkBtn(
      ref._item ? getString("cards-show-library") || "Show in Zotero" : getString("reader-popup-import") || "+ Import",
      !ref._item,
    );
    importBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      importBtn.disabled = true;
      try {
        const found = ref._item || (await views.utils.searchLibraryItem({ ...ref, _item: undefined }, parent.libraryID));
        if (views.isDisposed() || !container.isConnected || !isCurrentReader(hostWin, tabID)) return;
        if (found) {
          ref._item = found;
          await views.utils.selectItemInLibrary(found, hostWin);
          importBtn.textContent = getString("cards-show-library") || "Show in Zotero";
        } else {
          importBtn.textContent = "…";
          const collections = views.utils.importCollections(parent, hostWin);
          const res = await views.importReferences(parent, [ref], {
            owner: findActivePaneBodyForItem(views, parent.id, hostWin.document, tabID) ?? container,
            collections,
            downloadOA: Boolean(Zotero.Prefs.get(`${config.addonRef}.import.downloadOAOnSingle`)),
            createSubCollection: false,
            createManifestNote: false,
            resolveMissingDOI: Zotero.Prefs.get(`${config.addonRef}.import.resolveMissingDOI`) !== false,
            allowMetadataWithoutDOI: Zotero.Prefs.get(`${config.addonRef}.import.allowMetadataWithoutDOI`) === true,
          });
          const imported = Boolean(ref._item || res?.importedCount || res?.existingCount);
          if (imported) invalidateOpenPanesForItem(views, parent.id);
          importBtn.textContent = ref._item
            ? (getString("cards-show-library") || "Show in Zotero")
            : (imported ? "✓" : importSummaryText(res));
        }
      } catch (err) {
        importBtn.textContent = importErrorText(err).slice(0, 26);
      } finally {
        importBtn.disabled = false;
      }
    });
    actions.append(importBtn);

    card.append(top);
    if (meta.textContent) card.append(meta);
    card.append(actions);
    container.append(card);
  }
}

function renderEmptyCachePrompt(
  doc: Document,
  container: HTMLElement,
  selectedText: string,
  parent: Zotero.Item,
  views: Views,
  hostWin: Window,
  reader?: any,
): void {
  container.replaceChildren();
  const row = doc.createElement("div");
  row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;";
  const hint = doc.createElement("span");
  hint.style.cssText = "opacity:.78;";
  hint.textContent = getString("reader-popup-no-cache") || "References not extracted yet";

  const btn = doc.createElement("button");
  btn.type = "button";
  btn.textContent = getString("reader-popup-extract") || "Extract References";
  btn.style.cssText = "appearance:none;padding:2px 8px;height:22px;border-radius:4px;font-size:10.5px;font-weight:500;cursor:pointer;border:1px solid color-mix(in srgb,#245ac7 42%,transparent);background:color-mix(in srgb,#245ac7 12%,transparent);color:inherit;white-space:nowrap;";
  btn.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    btn.disabled = true;
    btn.textContent = "…";
    try {
      if (!isCurrentReader(hostWin, reader?.tabID)) return;
      openRefFlowSidebarTab(hostWin.document);
      const body = findActivePaneBodyForItem(views, parent.id, hostWin.document, reader?.tabID);
      if (body && !body.hasAttribute?.("aria-busy") && typeof views.refreshReferences === "function") {
        await views.refreshReferences(body as any, false, false, false, parent, reader);
      }
      if (views.isDisposed() || !container.isConnected) return;
      const refs = await resolveReferencesForParent(views, parent, hostWin, reader);
      const matches = refs.length ? matchSelectionToReferences(selectedText, refs, 3) : [];
      if (matches.length) {
        renderPopupMatches(doc, container, matches, parent, views, hostWin, reader?.tabID);
      } else {
        btn.textContent = getString("reader-popup-extract") || "Extract References";
        btn.disabled = false;
      }
    } catch {
      btn.textContent = getString("reader-popup-extract") || "Extract References";
      btn.disabled = false;
    }
  });
  row.append(hint, btn);
  container.append(row);
}

/**
 * Registers Zotero 10's PDF Reader text-selection popup listener so selecting an in-text
 * citation ([12] or Author, Year) displays matched reference cards inline.
 */
export function registerReaderCitationPopup(views: Views): () => void {
  const readerApi = (Zotero as any)?.Reader;
  if (typeof readerApi?.registerEventListener !== "function") return () => {};

  const handler = (event: any) => {
    try {
      if (views.isDisposed() || Zotero.Prefs.get(`${config.addonRef}.enable`) === false) return;
      if (Zotero.Prefs.get(`${config.addonRef}.readerSelectionPopup`) === false) return;
      const { reader, doc, params, append } = event || {};
      const selectedText = String(params?.annotation?.text || "").trim();
      if (!selectedText || selectedText.length > 420 || typeof append !== "function" || !doc) return;

      const attachment = reader?.itemID ? (Zotero.Items.get(Number(reader.itemID)) || undefined) : undefined;
      const parent = attachment?.isAttachment?.() ? attachment.parentItem : attachment;
      if (!parent || !parent.isRegularItem?.() || parent.deleted) return;

      const hostWin = readerWindow(reader, doc);
      if (!hostWin) return;
      const wrapper = doc.createElement("div");
      wrapper.className = "refflow-reader-selection-card";
      wrapper.style.cssText = "margin-top:6px;padding-top:6px;border-top:1px solid color-mix(in srgb,currentColor 14%,transparent);max-width:300px;font-family:system-ui,'Segoe UI','Microsoft YaHei UI',sans-serif;";
      wrapper.hidden = true;
      append(wrapper);

      void resolveReferencesForParent(views, parent, hostWin, reader).then(async (refs) => {
        if (views.isDisposed() || !wrapper.isConnected || !isCurrentReader(hostWin, reader?.tabID)) return;
        if (!refs.length) {
          if (looksLikeCitationSelection(selectedText)) {
            wrapper.hidden = false;
            renderEmptyCachePrompt(doc, wrapper, selectedText, parent, views, hostWin, reader);
          }
          return;
        }
        const matches = matchSelectionToReferences(selectedText, refs, 3);
        if (!matches.length) return;
        for (const m of matches) {
          if (!m._item) {
            m._item = await views.utils.searchLibraryItem({ ...m, _item: undefined }, parent.libraryID).catch(() => undefined);
          }
        }
        if (views.isDisposed() || !wrapper.isConnected || !isCurrentReader(hostWin, reader?.tabID)) return;
        wrapper.hidden = false;
        renderPopupMatches(doc, wrapper, matches, parent, views, hostWin, reader?.tabID);
      }).catch(error => ztoolkit.log("Reader selection resolution failed", error));
    } catch (err) {
      ztoolkit.log("Reader selection citation popup failed", err);
    }
  };

  readerApi.registerEventListener("renderTextSelectionPopup", handler, config.addonID);
  return () => {
    try {
      readerApi.unregisterEventListener?.("renderTextSelectionPopup", handler);
    } catch { /* ignore */ }
  };
}
