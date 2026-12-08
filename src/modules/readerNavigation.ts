import type Views from "./views";
import type { ExtractedReference, ReferenceTextLine } from "./referenceExtractor";
import { isBibliographyHeading } from "./referenceExtractor";
import { buildMentionSnippet, type CitationContextSnippet } from "./citationContext";

export interface InTextMentionInfo {
  count: number;
  pages: number[];
  contexts: CitationContextSnippet[];
}

export interface MentionCandidate {
  number?: number;
  authors?: string[];
  year?: string;
}

function extractSurname(author: string): string {
  const cleaned = String(author || "").trim();
  if (!cleaned) return "";
  const comma = cleaned.indexOf(",");
  const raw = comma > 0 ? cleaned.slice(0, comma) : cleaned.split(/\s+/).pop() || "";
  return raw.replace(/[^a-zA-Z\u00C0-\u024F\u4e00-\u9fa5-]/g, "").trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function recordMention(
  map: Map<number, InTextMentionInfo>,
  idx: number,
  bodyLines: ReferenceTextLine[],
  lineIdx: number,
  matchOffset = 0,
): void {
  const page = bodyLines[lineIdx]?.page;
  let entry = map.get(idx);
  if (!entry) {
    entry = { count: 0, pages: [], contexts: [] };
    map.set(idx, entry);
  }
  entry.count++;
  if (Number.isSafeInteger(page) && page! >= 1 && !entry.pages.includes(page!) && entry.pages.length < 30) {
    entry.pages.push(page!);
  }
  if (entry.contexts.length < 30) {
    const ctx = buildMentionSnippet(bodyLines, lineIdx, matchOffset);
    if (ctx && !entry.contexts.some((c) => c.page === ctx.page && c.y === ctx.y && c.snippet === ctx.snippet)) {
      entry.contexts.push(ctx);
    }
  }
}

/**
 * Collects in-text citation mention counts, page locations, and sentence-level context snippets
 * for both bracket-numbered ([1], [2-5]) and Author-Year (Vaswani et al., 2017) papers.
 */
export function collectInTextMentions(
  lines: ReferenceTextLine[],
  extracted: ExtractedReference[],
  candidates?: MentionCandidate[],
): Map<number, InTextMentionInfo> {
  const result = new Map<number, InTextMentionInfo>();
  if (!lines.length || !extracted.length) return result;

  const headingIdx = lines.findIndex((line) => isBibliographyHeading(line.text));
  const bodyLines = headingIdx > 0 ? lines.slice(0, headingIdx) : [];
  if (!bodyLines.length) return result;

  const numToIndex = new Map<number, number>();
  for (let i = 0; i < extracted.length; i++) {
    const num = extracted[i].number;
    if (num !== undefined && Number.isSafeInteger(num) && num > 0) {
      numToIndex.set(num, i);
    }
  }

  if (numToIndex.size > 0) {
    const bracketPattern = /(?:\[|［)(\d{1,3}(?:\s*[,，;；\-–—]\s*\d{1,3})*)(?:\]|］)/g;
    for (let lineIdx = 0; lineIdx < bodyLines.length; lineIdx++) {
      const line = bodyLines[lineIdx];
      for (const match of line.text.matchAll(bracketPattern)) {
        const inner = match[1];
        const offset = match.index ?? 0;
        for (const part of inner.split(/[,，;；]/)) {
          const range = part.trim().split(/[\-–—]/).map((s) => Number(s.trim()));
          if (range.length === 2 && Number.isInteger(range[0]) && Number.isInteger(range[1]) && range[1] >= range[0] && range[1] - range[0] <= 25) {
            for (let n = range[0]; n <= range[1]; n++) {
              const idx = numToIndex.get(n);
              if (idx !== undefined) recordMention(result, idx, bodyLines, lineIdx, offset);
            }
          } else if (range.length === 1 && Number.isInteger(range[0])) {
            const idx = numToIndex.get(range[0]);
            if (idx !== undefined) recordMention(result, idx, bodyLines, lineIdx, offset);
          }
        }
      }
    }
  }

  // Author-Year fallback for unnumbered or unmatched entries
  if (candidates?.length) {
    const authorYearEntries: Array<{ idx: number; pattern: RegExp }> = [];
    for (let i = 0; i < candidates.length; i++) {
      if (result.has(i)) continue;
      const cand = candidates[i];
      const year = String(cand?.year || "").match(/\b(19|20)\d{2}\b/)?.[0];
      const surname = extractSurname(cand?.authors?.[0] || "");
      if (!year || surname.length < 3) continue;
      const pattern = new RegExp(`\\b${escapeRegExp(surname)}(?:\\s+et\\s+al\\.?|\\s+(?:&|and)\\s+[A-Z][a-zA-Z-]+)?[\\s,(]{1,6}${year}[a-z]?\\b`, "gi");
      authorYearEntries.push({ idx: i, pattern });
    }
    if (authorYearEntries.length) {
      for (let lineIdx = 0; lineIdx < bodyLines.length; lineIdx++) {
        const line = bodyLines[lineIdx];
        if (!/(?:19|20)\d{2}/.test(line.text)) continue;
        for (const { idx, pattern } of authorYearEntries) {
          pattern.lastIndex = 0;
          let m: RegExpExecArray | null;
          while ((m = pattern.exec(line.text)) !== null) {
            recordMention(result, idx, bodyLines, lineIdx, m.index ?? 0);
          }
        }
      }
    }
  }

  return result;
}

/**
 * Counts in-text citation mentions (backward-compatible wrapper).
 */
export function countInTextMentions(
  lines: ReferenceTextLine[],
  extracted: ExtractedReference[],
  candidates?: MentionCandidate[],
): Map<number, number> {
  const collected = collectInTextMentions(lines, extracted, candidates);
  const counts = new Map<number, number>();
  for (const [idx, info] of collected.entries()) counts.set(idx, info.count);
  return counts;
}

/**
 * Builds a concise PDF find query (e.g. "[12]" or "Author, 2024") to highlight the in-text mention.
 */
export function buildCitationHighlightQuery(ref: ItemBaseInfo, snippet?: string): string | undefined {
  const num = Number(ref?.number);
  if (Number.isSafeInteger(num) && num > 0) {
    if (snippet && snippet.includes(`［${num}］`)) return `［${num}］`;
    return `[${num}]`;
  }
  const year = String(ref?.year || "").match(/\b(19|20)\d{2}\b/)?.[0];
  const surname = extractSurname(ref?.authors?.[0] || "");
  if (surname.length >= 3 && year) {
    if (snippet) {
      const m = snippet.match(new RegExp(`\\b${escapeRegExp(surname)}(?:\\s+et\\s+al\\.?|\\s+(?:&|and)\\s+[A-Z][a-zA-Z-]+)?[\\s,(]{1,6}${year}[a-z]?\\b`, "i"));
      if (m?.[0]) return m[0];
    }
    return `${surname}, ${year}`;
  }
  return surname.length >= 3 ? surname : undefined;
}

function highlightPdfCitation(reader: any, query?: string): void {
  const text = String(query || "").trim();
  if (!text || !reader) return;
  try {
    const pdfApp =
      reader._internalReader?._primaryView?._iframeWindow?.PDFViewerApplication ||
      reader._iframeWindow?.PDFViewerApplication;
    if (pdfApp?.findBar) {
      if (pdfApp.findBar.findField) pdfApp.findBar.findField.value = text;
      if (typeof pdfApp.findBar.dispatchEvent === "function") {
        pdfApp.findBar.dispatchEvent("");
        return;
      }
    }
    if (typeof pdfApp?.eventBus?.dispatch === "function") {
      pdfApp.eventBus.dispatch("find", {
        source: pdfApp.findBar || pdfApp,
        type: "",
        query: text,
        caseSensitive: false,
        entireWord: false,
        highlightAll: true,
        findPrevious: false,
      });
      return;
    }
    if (typeof reader.find === "function") reader.find(text);
    else if (typeof reader._internalReader?.find === "function") reader._internalReader.find(text);
  } catch { /* ignore reader find errors */ }
}

/**
 * Navigates the active or associated Zotero PDF Reader to a specific page (and optional coordinates).
 */
export async function navigateToPdfPage(
  views: Views,
  parent: Zotero.Item | undefined,
  page: number,
  win: Window = window,
  coords?: { x?: number; y?: number; highlightQuery?: string },
): Promise<boolean> {
  if (!Number.isSafeInteger(page) || page < 1 || !parent) return false;

  let reader: any = views.utils.getReader(win);
  const attachment = await views.pdfAttachment(parent, reader);
  const targetAttachmentID = attachment?.id;

  if (!reader || (targetAttachmentID && Number(reader.itemID) !== targetAttachmentID)) {
    const allReaders: any[] = Array.isArray((Zotero as any).Reader?._readers) ? (Zotero as any).Reader._readers : [];
    reader = allReaders.find((r) => r && Number(r.itemID) === targetAttachmentID) || reader;
  }

  if (!reader && targetAttachmentID && typeof (Zotero as any).Reader?.open === "function") {
    try {
      reader = await (Zotero as any).Reader.open(targetAttachmentID, undefined, { openInWindow: false });
    } catch (error) {
      ztoolkit.log("Failed to open PDF reader for reference navigation", error);
    }
  }

  if (!reader) return false;

  try {
    if (reader.tabID && (win as any).Zotero_Tabs?.select) {
      (win as any).Zotero_Tabs.select(reader.tabID);
    }
    const pageIndex = page - 1;
    const pdfViewer =
      reader._internalReader?._primaryView?._iframeWindow?.PDFViewerApplication?.pdfViewer ||
      reader._iframeWindow?.PDFViewerApplication?.pdfViewer;

    if (pdfViewer && typeof pdfViewer.scrollPageIntoView === "function") {
      const destArray = Number.isFinite(Number(coords?.y))
        ? [null, { name: "XYZ" }, Number.isFinite(Number(coords?.x)) ? Number(coords?.x) : null, Number(coords?.y) + 24, null]
        : undefined;
      pdfViewer.scrollPageIntoView({ pageNumber: page, ...(destArray ? { destArray } : {}) });
      highlightPdfCitation(reader, coords?.highlightQuery);
      return true;
    }

    if (typeof reader.navigate === "function") {
      await reader.navigate({ pageIndex });
      highlightPdfCitation(reader, coords?.highlightQuery);
      return true;
    }
    if (typeof reader._internalReader?.navigate === "function") {
      await reader._internalReader.navigate({ pageIndex });
      highlightPdfCitation(reader, coords?.highlightQuery);
      return true;
    }
  } catch (error) {
    ztoolkit.log("PDF reference navigation failed", error);
  }
  return false;
}

export async function navigateToPdfReference(
  views: Views,
  parent: Zotero.Item | undefined,
  ref: ItemBaseInfo,
  win: Window = window,
): Promise<boolean> {
  return navigateToPdfPage(views, parent, Number(ref.page), win, { x: ref.x, y: ref.y });
}
