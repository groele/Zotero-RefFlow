import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import { buildCitationHighlightQuery, navigateToPdfPage } from "./readerNavigation";
import { actionIcon } from "./cardActionIcon";

function normCompare(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "");
}

/**
 * Formats a reference index number according to the user's preferred numbering style
 * or custom template supporting {n} and {0n} placeholders.
 */
export function formatReferenceNumber(num: number): string {
  const mode = String(Zotero.Prefs.get(`${config.addonRef}.numberFormat`) || "dot");
  const n = String(num);
  const pad = n.padStart(2, "0");
  if (mode === "plain") return n;
  if (mode === "bracket") return `[${n}]`;
  if (mode === "paren") return `(${n})`;
  if (mode === "padded") return pad;
  if (mode === "hash") return `#${n}`;
  if (mode === "custom") {
    const tpl = String(Zotero.Prefs.get(`${config.addonRef}.numberCustomTemplate`) || "[{n}]").trim() || "[{n}]";
    return tpl.replace(/\{0n\}/g, pad).replace(/\{n\}/g, n);
  }
  return `${n}.`;
}

/**
 * Watches numbering preferences and updates rendered card badges live without restart.
 */
export function observeNumberFormat(body: HTMLElement): () => void {
  if (typeof Zotero?.Prefs?.registerObserver !== "function") return () => {};
  const refresh = () => {
    const rows = Array.from(body.querySelectorAll?.(".reference-item") || []) as unknown as HTMLElement[];
    for (const row of rows) {
      const num = Number(row.dataset?.referenceNumber);
      const node = row.querySelector?.<HTMLElement>(".reference-number");
      if (Number.isSafeInteger(num) && num > 0 && node) node.textContent = formatReferenceNumber(num);
    }
  };
  const ids = [
    Zotero.Prefs.registerObserver(`${config.addonRef}.numberFormat`, refresh),
    Zotero.Prefs.registerObserver(`${config.addonRef}.numberCustomTemplate`, refresh),
  ];
  return () => {
    for (const id of ids) { try { Zotero.Prefs.unregisterObserver(id); } catch {} }
  };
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
 * Resolves the clearest journal / venue name for a reference, upgrading abbreviated
 * names when a matched local Zotero item carries the full publication title.
 */
export function resolveJournalName(ref: ItemBaseInfo): string {
  const fromRef = String(ref.publicationVenue || (ref as any).primaryVenue || "").trim();
  const localItem = ref._item as any;
  let fromLocal = "";
  if (localItem && typeof localItem.getField === "function") {
    try {
      fromLocal = String(
        localItem.getField("publicationTitle") ||
        localItem.getField("proceedingsTitle") ||
        localItem.getField("bookTitle") ||
        "",
      ).trim();
    } catch { /* ignore */ }
  }
  if (fromLocal && (!fromRef || fromLocal.length > fromRef.length)) return fromLocal;
  return fromRef;
}

function syncInLibBadge(doc: Document, metadata: HTMLElement | null, inLib: boolean): void {
  if (!metadata) return;
  const existing = metadata.querySelector?.<HTMLElement>(".reference-inlib-badge");
  if (inLib) {
    if (!existing) {
      const badge = doc.createElement("span");
      badge.className = "reference-inlib-badge";
      badge.textContent = `✓ ${getString("cards-in-lib-badge") || "In Lib"}`;
      badge.title = getString("cards-in-library") || "In library";
      const about = metadata.querySelector?.(".reference-about");
      if (about && typeof (about as any).after === "function") (about as any).after(badge);
      else metadata.prepend?.(badge);
    }
  } else {
    existing?.remove?.();
  }
}

/**
 * Populates interactive journal/venue, OA, quick-copy DOI, and cyclable in-text mention badges
 * inside a reference card's metadata row. Safe to call repeatedly on virtual card rebinds.
 */
export function appendCardMetadataBadges(
  doc: Document,
  metadata: HTMLElement,
  row: HTMLElement,
  ref: ItemBaseInfo,
  views: Views | undefined,
  getParent: () => Zotero.Item | undefined,
): void {
  const about = metadata.querySelector?.<HTMLElement>(".reference-about");
  if (about && typeof metadata.replaceChildren === "function") {
    metadata.replaceChildren(about);
  }
  syncInLibBadge(doc, metadata, Boolean(ref._item));
  const venueName = resolveJournalName(ref);
  if (venueName) {
    const venue = doc.createElement("span");
    venue.className = "reference-venue";
    venue.textContent = venueName;
    venue.title = venueName;
    metadata.append(venue);
  }
  if (ref.mentionCount && ref.mentionCount > 0) {
    const pages = Array.isArray(ref.mentionPages) ? ref.mentionPages : [];
    const contexts = Array.isArray(ref.mentionContexts) ? ref.mentionContexts : [];
    const ctxPages = new Set(contexts.map((c) => c.page));
    const targets: Array<{ page: number; x?: number; y?: number; snippet?: string }> = contexts.length
      ? [...contexts, ...pages.filter((p) => !ctxPages.has(p)).map((page) => ({ page }))]
      : pages.map((page) => ({ page }));
    const badge = doc.createElement(targets.length ? "button" : "span");
    if (badge.tagName === "BUTTON") (badge as HTMLButtonElement).type = "button";
    badge.className = "reference-mention-badge";
    const baseText = getString("cards-mentions-badge", { args: { count: ref.mentionCount } }) || `×${ref.mentionCount}`;
    badge.textContent = baseText;
    if (targets.length) {
      let cursor = 0;
      const ctxPreview = contexts.length ? `\n${contexts.slice(0, 8).map((c) => `[p.${c.page}] ${c.snippet}`).join("\n")}` : "";
      badge.title = (getString("cards-mentions-jump-tip", { args: { pages: pages.join(", ") } })
        || `Click to cycle in-text mentions (p. ${pages.join(", ")})`) + ctxPreview;
      if (views) {
        badge.addEventListener?.("click", (ev) => {
          ev.stopPropagation();
          const target = targets[cursor % targets.length];
          cursor = (cursor + 1) % targets.length;
          badge.textContent = targets.length > 1 ? `${baseText} (${cursor === 0 ? targets.length : cursor}/${targets.length})` : baseText;
          const highlightQuery = buildCitationHighlightQuery(ref, target.snippet);
          void navigateToPdfPage(views, getParent(), target.page, doc.defaultView!, {
            ...(target.x !== undefined ? { x: target.x } : {}),
            ...(target.y !== undefined ? { y: target.y } : {}),
            ...(highlightQuery ? { highlightQuery } : {}),
          });
        });
      }
    }
    metadata.append(badge);
  }

  if ((ref.isOA || ref.oaUrl) && Zotero.Prefs?.get?.(`${config.addonRef}.showCardOABadge`) !== false) {
    const oa = doc.createElement("button");
    oa.type = "button";
    oa.className = "reference-oa-badge";
    oa.textContent = "OA";
    oa.title = ref.oaUrl ? getString("cards-open-oa") || ref.oaUrl : getString("cards-oa-available") || "Open Access";
    oa.addEventListener?.("click", (ev) => {
      ev.stopPropagation();
      const live = ((row as any).reference as ItemBaseInfo) || ref;
      const target = live.oaUrl || live.url;
      if (target && /^https?:\/\//i.test(target)) Zotero.launchURL(target);
    });
    metadata.append(oa);
  }

  const cited = Number((ref as any).citationCount || 0);
  if (cited >= 50) {
    const citedBadge = doc.createElement("span");
    citedBadge.className = cited >= 200 ? "reference-cited-badge is-high" : "reference-cited-badge";
    citedBadge.textContent = getString("cards-high-cited-badge", { args: { count: cited } }) || `Cited ${cited}`;
    metadata.append(citedBadge);
  }

  if (ref.identifiers?.DOI && Zotero.Prefs?.get?.(`${config.addonRef}.showCardQuickCopy`) !== false) {
    const copyDoi = doc.createElement("button");
    copyDoi.type = "button";
    copyDoi.className = "reference-copy-doi";
    copyDoi.textContent = "DOI";
    copyDoi.title = getString("cards-copy-doi") || "Copy DOI";
    if (views) {
      copyDoi.addEventListener?.("click", (ev) => {
        ev.stopPropagation();
        const doi = ((row as any).reference as ItemBaseInfo)?.identifiers?.DOI;
        if (!doi) return;
        views.utils.copyText(doi, false);
        copyDoi.textContent = "✓";
        copyDoi.classList?.add?.("is-copied");
        globalThis.setTimeout(() => {
          if (copyDoi.isConnected) {
            copyDoi.textContent = "DOI";
            copyDoi.classList?.remove?.("is-copied");
          }
        }, 900);
      });
    }
    metadata.append(copyDoi);
  }
}

/**
 * Renders or updates the first in-text citation context preview block in Detailed card mode.
 */
export function syncDetailedContextPreview(
  doc: Document,
  content: Element | null,
  ref: ItemBaseInfo,
  density: string,
  views?: Views,
  getParent?: () => Zotero.Item | undefined,
): void {
  if (!content) return;
  const existing = content.querySelector?.<HTMLElement>(".reference-context-preview");
  const ctx0 = density === "detailed" && Array.isArray(ref.mentionContexts) ? ref.mentionContexts[0] : undefined;
  if (!ctx0) {
    existing?.remove?.();
    return;
  }
  const node = existing || doc.createElement("div");
  node.className = "reference-context-preview";
  node.textContent = `[p.${ctx0.page}] ${ctx0.snippet}`;
  node.title = getString("cards-locate-in-pdf", { args: { page: ctx0.page } }) || `p. ${ctx0.page}`;
  if (!existing) {
    if (views && getParent) {
      node.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const live = ((content.parentElement as any)?.reference as ItemBaseInfo) || ref;
        const c = live.mentionContexts?.[0];
        if (c) {
          const highlightQuery = buildCitationHighlightQuery(live, c.snippet);
          void navigateToPdfPage(views, getParent(), c.page, doc.defaultView!, {
            ...(c.x !== undefined ? { x: c.x } : {}),
            ...(c.y !== undefined ? { y: c.y } : {}),
            ...(highlightQuery ? { highlightQuery } : {}),
          });
        }
      });
    }
    content.append(node);
  }
}

/**
 * Records or updates the provider-sourced retraction baseline for a reference,
 * syncing enriched results so subsequent library matches never erase them.
 */
export function rememberProviderRetraction(
  map: WeakMap<ItemBaseInfo, ItemBaseInfo["retraction"]>,
  ref: ItemBaseInfo,
): void {
  if (!map.has(ref) || ref.enriched) {
    map.set(ref, ref.retraction ? { ...ref.retraction } : undefined);
  }
}

/**
 * Updates a rendered reference card row's library match indicator, action button,
 * venue, opacity, and local retraction badge in place.
 */
export function applyRowLibraryMatch(
  row: HTMLElement,
  ref: ItemBaseInfo,
  parent: Zotero.Item,
  found: Zotero.Item | undefined,
  views: Views,
  providerRetractions: WeakMap<ItemBaseInfo, ItemBaseInfo["retraction"]>,
): void {
  ref._item = found;
  const local = found ? views.utils.API.retractionChecker.checkLocal(ref.identifiers?.DOI, found) : undefined;
  const provider = providerRetractions.get(ref);
  ref.retraction = provider?.isRetracted ? provider : local?.isRetracted ? local : provider;
  const action = row.querySelector<HTMLButtonElement>(".reference-action");
  const editable = Boolean(parent && !parent.deleted && (typeof parent.isEditable !== "function" || parent.isEditable()) && (Zotero as any).Libraries.get(parent.libraryID)?.editable !== false);
  if (action) {
    actionIcon(action, found ? "open" : "add", getString(found ? "cards-show-library" : (editable ? "cards-import" : "cards-library-readonly")));
    action.disabled = Boolean(!found && !editable);
  }
  const dot = row.querySelector<HTMLElement>(".reference-state");
  if (dot) {
    dot.style.backgroundColor = found ? "var(--color-accent, #3678b5)" : "var(--color-secondary, #9ca3af)";
    dot.title = found ? getString("cards-in-library") : String(ref.year || "");
  }
  row.classList?.toggle?.("in-library", Boolean(found));
  syncInLibBadge(row.ownerDocument, row.querySelector<HTMLElement>(".reference-metadata"), Boolean(found));
  const venueEl = row.querySelector<HTMLElement>(".reference-venue");
  const fullVenue = resolveJournalName(ref);
  if (fullVenue && venueEl && venueEl.textContent !== fullVenue) { venueEl.textContent = fullVenue; venueEl.title = fullVenue; }
  row.style.opacity = found ? "1" : String(Zotero.Prefs.get(`${config.addonRef}.notInLibarayOpacity`) || "1");
  let warning = row.querySelector<HTMLElement>(".reference-retracted");
  if (ref.retraction?.isRetracted) {
    if (!warning) {
      warning = row.ownerDocument.createElement("span");
      warning.className = "reference-retracted";
      row.querySelector(".reference-description")?.prepend(warning);
    }
    warning.textContent = getString("relatedbox-retracted-badge");
    warning.title = ref.retraction.reason || "";
  } else {
    warning?.remove();
  }
}
