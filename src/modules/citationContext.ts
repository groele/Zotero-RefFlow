import type { ReferenceTextLine } from "./referenceExtractor";

export interface CitationContextSnippet {
  page: number;
  x?: number;
  y?: number;
  snippet: string;
}

function cleanLineJoin(prev: string, next: string): string {
  const left = prev.trimEnd();
  const right = next.trimStart();
  if (!left) return right;
  if (!right) return left;
  if (/^[a-z]/.test(right) && /[a-zA-Z]-$/.test(left)) {
    return left.slice(0, -1) + right;
  }
  return `${left} ${right}`;
}

/**
 * Extracts a clean, sentence-bounded academic context snippet (~165 chars max)
 * around a body line containing an in-text citation.
 */
export function buildMentionSnippet(
  bodyLines: ReferenceTextLine[],
  lineIndex: number,
  matchOffset = 0,
): CitationContextSnippet | undefined {
  const center = bodyLines[lineIndex];
  if (!center || !center.text?.trim()) return undefined;
  const page = Number(center.page);
  if (!Number.isSafeInteger(page) || page < 1) return undefined;

  const prev = lineIndex > 0 && bodyLines[lineIndex - 1]?.page === page ? bodyLines[lineIndex - 1].text : "";
  const next = lineIndex + 1 < bodyLines.length && bodyLines[lineIndex + 1]?.page === page ? bodyLines[lineIndex + 1].text : "";

  const prevTail = prev ? prev.trim().slice(-70) : "";
  const nextHead = next ? next.trim().slice(0, 70) : "";
  const combined = cleanLineJoin(cleanLineJoin(prevTail, center.text), nextHead).replace(/\s+/g, " ").trim();
  if (combined.length < 8) return undefined;

  const approxCenter = (prevTail ? prevTail.length + 1 : 0) + Math.max(0, matchOffset);
  const maxLen = 165;
  let snippet = combined;
  if (combined.length > maxLen) {
    let start = Math.max(0, approxCenter - 78);
    if (start + maxLen > combined.length) start = Math.max(0, combined.length - maxLen);
    if (start > 0) {
      const spaceAfter = combined.indexOf(" ", start);
      if (spaceAfter > start && spaceAfter - start <= 16) start = spaceAfter + 1;
    }
    let end = Math.min(combined.length, start + maxLen);
    if (end < combined.length) {
      const spaceBefore = combined.lastIndexOf(" ", end);
      if (spaceBefore > start + 80) end = spaceBefore;
    }
    snippet = `${start > 0 ? "…" : ""}${combined.slice(start, end).trim()}${end < combined.length ? "…" : ""}`;
  }

  return {
    page,
    ...(typeof center.x === "number" && Number.isFinite(center.x) ? { x: center.x } : {}),
    ...(typeof center.y === "number" && Number.isFinite(center.y) ? { y: center.y } : {}),
    snippet,
  };
}

function extractPrimarySurname(author: string): string {
  const cleaned = String(author || "").trim();
  if (!cleaned) return "";
  const comma = cleaned.indexOf(",");
  const raw = comma > 0 ? cleaned.slice(0, comma) : cleaned.split(/\s+/).pop() || "";
  return raw.replace(/[^a-zA-Z\u00C0-\u024F\u4e00-\u9fa5-]/g, "").toLowerCase();
}

function normalizeAlphaNum(s: string): string {
  return String(s || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "");
}

/**
 * Matches user-selected text in the Zotero PDF Reader against the active paper's
 * reference list (supporting [12], [3, 5-7], Author-Year mentions, DOIs, and titles).
 */
export function matchSelectionToReferences(
  rawSelection: string,
  references: ItemBaseInfo[],
  maxResults = 4,
): ItemBaseInfo[] {
  const text = String(rawSelection || "").replace(/\s+/g, " ").trim();
  if (!text || text.length > 420 || !references.length) return [];

  const byNum = new Map<number, ItemBaseInfo>();
  for (let i = 0; i < references.length; i++) {
    const ref = references[i];
    const n = Number.isSafeInteger(ref.number) && ref.number! > 0 ? ref.number! : i + 1;
    if (!byNum.has(n)) byNum.set(n, ref);
  }

  const hits: ItemBaseInfo[] = [];
  const seen = new Set<ItemBaseInfo>();
  const push = (ref: ItemBaseInfo | undefined) => {
    if (ref && !seen.has(ref) && hits.length < maxResults) {
      seen.add(ref);
      hits.push(ref);
    }
  };

  // 1. Explicit bracketed numbers: [12], [3, 5-7], ［4］, or pure standalone "(12)" / "[12]"
  const bracketMatches = [...text.matchAll(/(?:\[|［)(\d{1,3}(?:\s*[,，;；\-–—]\s*\d{1,3})*)(?:\]|］)/g)];
  const pureParen = !bracketMatches.length ? text.match(/^\(\s*(\d{1,3}(?:\s*[,，;；\-–—]\s*\d{1,3})*)\s*\)$/) : null;
  const numericGroups = bracketMatches.length ? bracketMatches.map((m) => m[1]) : pureParen ? [pureParen[1]] : [];

  for (const group of numericGroups) {
    for (const part of group.split(/[,，;；]/)) {
      const range = part.trim().split(/[\-–—]/).map((s) => Number(s.trim()));
      if (range.length === 2 && Number.isInteger(range[0]) && Number.isInteger(range[1]) && range[1] >= range[0] && range[1] - range[0] <= 15) {
        for (let n = range[0]; n <= range[1]; n++) push(byNum.get(n));
      } else if (range.length === 1 && Number.isInteger(range[0]) && range[0] >= 1) {
        push(byNum.get(range[0]));
      }
    }
  }
  if (hits.length >= maxResults) return hits;

  // 2. DOI match inside selected text
  const doiMatch = text.match(/10\.\d{4,9}\/[^\s"<>]+/i)?.[0]?.replace(/[.,;)\]]+$/, "").toLowerCase();
  if (doiMatch) {
    for (const ref of references) {
      if (ref.identifiers?.DOI?.toLowerCase() === doiMatch) push(ref);
    }
  }

  // 3. Author-Year citation mention (e.g. "Vaswani et al., 2017" or "(Kaiming He, 2016)")
  const yearsInSelection = new Set([...text.matchAll(/\b((?:19|20)\d{2})[a-z]?\b/g)].map((m) => m[1]));
  if (yearsInSelection.size > 0) {
    const lowerText = text.toLowerCase();
    for (const ref of references) {
      const refYear = String(ref.year || "").match(/\b((?:19|20)\d{2})\b/)?.[1];
      if (!refYear || !yearsInSelection.has(refYear)) continue;
      const surname = extractPrimarySurname(ref.authors?.[0] || "");
      if (surname.length >= 2 && lowerText.includes(surname)) {
        push(ref);
      }
    }
  }

  // 4. Direct title selection (>= 16 normalized alphanumeric characters)
  const normSel = normalizeAlphaNum(text);
  if (normSel.length >= 16 && hits.length < maxResults) {
    for (const ref of references) {
      const normTitle = normalizeAlphaNum(ref.title || "");
      if (normTitle.length >= 16 && (normTitle.includes(normSel) || normSel.includes(normTitle))) {
        push(ref);
      }
    }
  }

  return hits;
}
