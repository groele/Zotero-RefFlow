import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import { navigateToPdfPage } from "./readerNavigation";

function normCompare(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "");
}

/**
 * Decides whether the raw citation `.reference-text` adds information beyond `.reference-title`.
 * In compact/standard modes, redundant raw text is suppressed so titles never appear twice.
 */
export function shouldShowRawCitationText(ref: ItemBaseInfo, density: string): boolean {
  const raw = String(ref.text || "").trim();
  const title = String(ref.title || "").trim();
  if (!raw) return false;
  if (density === "detailed") return !title || normCompare(raw) !== normCompare(title);
  return false;
}

/**
 * Populates interactive OA, quick-copy DOI, and cyclable in-text mention badges
 * inside a reference card's metadata row.
 */
export function appendCardMetadataBadges(
  doc: Document,
  metadata: HTMLElement,
  row: HTMLElement,
  ref: ItemBaseInfo,
  views: Views,
  getParent: () => Zotero.Item,
): void {
  if (ref.mentionCount && ref.mentionCount > 0) {
    const pages = Array.isArray(ref.mentionPages) ? ref.mentionPages : [];
    const badge = doc.createElement(pages.length ? "button" : "span");
    if (badge.tagName === "BUTTON") (badge as HTMLButtonElement).type = "button";
    badge.className = "reference-mention-badge";
    const baseText = getString("cards-mentions-badge", { args: { count: ref.mentionCount } }) || `×${ref.mentionCount}`;
    badge.textContent = baseText;
    if (pages.length) {
      let cursor = 0;
      badge.title = getString("cards-mentions-jump-tip", { args: { pages: pages.join(", ") } })
        || `Click to cycle in-text mentions (p. ${pages.join(", ")})`;
      badge.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const page = pages[cursor % pages.length];
        cursor = (cursor + 1) % pages.length;
        badge.textContent = pages.length > 1 ? `${baseText} (${cursor === 0 ? pages.length : cursor}/${pages.length})` : baseText;
        void navigateToPdfPage(views, getParent(), page, doc.defaultView!);
      });
    }
    metadata.append(badge);
  }

  if ((ref.isOA || ref.oaUrl) && Zotero.Prefs.get(`${config.addonRef}.showCardOABadge`) !== false) {
    const oa = doc.createElement("button");
    oa.type = "button";
    oa.className = "reference-oa-badge";
    oa.textContent = "OA";
    oa.title = ref.oaUrl ? getString("cards-open-oa") || ref.oaUrl : getString("cards-oa-available") || "Open Access";
    oa.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const target = ref.oaUrl || ref.url;
      if (target && /^https?:\/\//i.test(target)) Zotero.launchURL(target);
    });
    metadata.append(oa);
  }

  if (ref.identifiers?.DOI && Zotero.Prefs.get(`${config.addonRef}.showCardQuickCopy`) !== false) {
    const copyDoi = doc.createElement("button");
    copyDoi.type = "button";
    copyDoi.className = "reference-copy-doi";
    copyDoi.textContent = "DOI";
    copyDoi.title = getString("cards-copy-doi") || "Copy DOI";
    copyDoi.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const doi = ((row as any).reference as ItemBaseInfo)?.identifiers?.DOI;
      if (!doi) return;
      views.utils.copyText(doi, false);
      copyDoi.textContent = "✓";
      globalThis.setTimeout(() => { if (copyDoi.isConnected) copyDoi.textContent = "DOI"; }, 900);
    });
    metadata.append(copyDoi);
  }
}
