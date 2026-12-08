export interface ReferenceTextLine {
  text: string;
  page: number;
  y: number;
  x?: number;
  /** Reading order reconstructed by the PDF layout pass (including columns). */
  order?: number;
  margin?: boolean;
}

export interface ExtractedReference {
  text: string;
  number?: number;
  page: number;
  y: number;
  x?: number;
}

const BIBLIOGRAPHY_HEADING = /^(?:(?:(?:section|part|appendix)\s+[A-Z0-9]+\.?|(?:\d+(?:\.\d+)*|[IVX]+|[A-Z])\.)\s+)?(?:(?:main|methods?|selected|cited|additional|extended\s+data|supplementary|primary|key|online|general|bibliographical)\s+)?(?:references?(?:\s+(?:and|&)\s+(?:notes|links|sources|further\s+reading))?|notes\s+(?:and|&)\s+references|bibliography(?:\s+(?:and|&)\s+(?:notes|references))?|reference\s+list|list\s+of\s+references|works\s+cited|literature(?:\s+cited)?|cited\s+literature|references\s+cited|sources|endnotes|références|referencias(?:\s+bibliográficas)?|referências(?:\s+bibliográficas)?|bibliographie|literatur(?:verzeichnis|hinweise)?|quellenverzeichnis|主要参考文献|参考文献(?:与注释)?|引用文献|文献列表|主要文献|参考资料|引文目录)(?:\s*[\[(](?:continued|\d+\s*[-–—]\s*\d+|续)[\])])?$/i;
const NUMBERED_START = /^\s*(?:\[(\d{1,4})\]|\((\d{1,4})\)|［(\d{1,4})］|(\d{1,4})\s*[.)、．]|(\d{1,4})\s+)/;
const AUTHOR_YEAR_START = /^\s*(?:[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'’.-]+(?:\s+(?:et\s+al\.?|and\s+[A-Z][A-Za-z'’.-]+|&\s*[A-Z][A-Za-z'’.-]+))?\s*[,.(]?\s*(?:18|19|20)\d{2}[a-z]?\b|[\u4e00-\u9fff]{2,8}(?:等|著)?[，,（( ]{0,3}(?:18|19|20)\d{2})/i;
const AUTHOR_INITIALS_START = /^(?:(?:(?:van|von|de|del|der|da|di|du|la|le)\s+){0,3}\p{Lu}[\p{L}'’.-]{1,40},?\s+\p{Lu}\.(?:\s*\p{Lu}\.)?|[\u4e00-\u9fff]{2,8}[，,]\s*[\u4e00-\u9fff]{2,8})/u;
const SECTION_HEADING = /^(?:(?:\d+(?:\.\d+)*\s+)?(?:appendix|acknowledg(?:e)?ments?|conclusion|discussion|supplementary|supporting\s+information|methods|author\s+contributions?|competing\s+interests?|conflicts?\s+of\s+interest|data\s+availability|funding|publisher[’']?s\s+note)\b|附录|致谢|结论|讨论|补充材料)/i;

const COMPOUND_PREFIXES = /^(?:spin|non|self|cross|co|multi|quasi|semi|high|low|two|three|four|first|second|all|well|ill|user|real|large|small|time|space|single|double|zero|deep|long|short|feed|wide|scale|state|on|off|in|out)$/i;

function normalizeText(text: string): string {
  return String(text || "")
    .replace(/[\u00ad\u200b\ufeff]/g, "")
    .replace(/[ﬀﬁﬂﬃﬄﬅﬆ]/g, value => ({ "ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl", "ﬅ": "ft", "ﬆ": "st" }[value]!))
    .replace(/\u2212/g, "-")
    .replace(/[\t\u00a0\u3000]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getNumber(text: string, currentNumber?: number): number | undefined {
  const match = text.match(NUMBERED_START);
  const value = match && match.slice(1).find(Boolean);
  if (!value) return undefined;
  const num = Number(value);
  // Years (e.g. (2019). or 2020.) are never citation numbers.
  if (num < 1 || (num >= 1800 && num <= 2100)) return undefined;
  if (match?.[5]) {
    const rest = text.slice(match[0].length);
    if (!/^[\p{L}\u4e00-\u9fff"“‘《\[]/u.test(rest) || /^(?:pp?|vol|no|ch|eds?|et\s+al|ff|ibid)\b\.?/i.test(rest)) {
      return undefined;
    }
    if (currentNumber !== undefined && num > currentNumber + 25) return undefined;
  }
  return num;
}

function stripNumber(text: string): string {
  return text.replace(NUMBERED_START, "").trim();
}

function isHeading(text: string): boolean {
  const clean = normalizeText(text).replace(/[.:：]$/, "");
  return clean.length < 65 && (BIBLIOGRAPHY_HEADING.test(clean) || SECTION_HEADING.test(clean));
}

function isSectionBoundary(text: string): boolean {
  const clean = normalizeText(text).replace(/[.:：]$/, "");
  if (!clean || clean.length >= 60 || !SECTION_HEADING.test(clean)) return false;
  return !/\b(?:18|19|20)\d{2}\b|10\.\d{4,9}\/|https?:\/\//i.test(clean);
}

export function isBibliographyHeading(text: string): boolean {
  const clean = normalizeText(text).replace(/[.:：]$/, "");
  if (!clean || clean.length >= 65) return false;
  if (BIBLIOGRAPHY_HEADING.test(clean)) return true;
  if (/^(?:\S\s+){3,}\S$/.test(clean)) {
    return BIBLIOGRAPHY_HEADING.test(clean.replace(/\s+/g, ""));
  }
  return false;
}

export function isReferenceStart(text: string): boolean {
  return getNumber(text) !== undefined || AUTHOR_YEAR_START.test(text) || AUTHOR_INITIALS_START.test(text);
}

/** Join continuation line with hyphen and URL/DOI continuity awareness */
export function joinReferenceLines(prev: string, next: string): string {
  if (!prev) return next;
  if (!next) return prev;

  if (prev.endsWith("-")) {
    const lastWordMatch = prev.match(/([A-Za-z]+)-$/);
    if (lastWordMatch) {
      const prefix = lastWordMatch[1];
      const nextWordMatch = next.match(/^([A-Za-z]+)/);
      if (COMPOUND_PREFIXES.test(prefix) || !nextWordMatch || /^[A-Z0-9]/.test(next)) {
        return prev + next;
      }
      // Line-broken hyphenated word (e.g. trans- + former -> transformer)
      return prev.slice(0, -1) + next;
    }
    return prev + next;
  }

  // URL or DOI continuation without extraneous space
  if (/(?:https?:\/\/[^\s]+|doi\.org\/[^\s]+|10\.\d{4,9}\/[^\s]+)$/i.test(prev)) {
    if (prev.endsWith("/") || /^[a-z0-9/._\-]/i.test(next) && (prev.endsWith("-") || prev.endsWith("="))) {
      return prev + next;
    }
  }

  return `${prev} ${next}`;
}

function isBibliographicEntry(ref: ExtractedReference): boolean {
  const t = ref.text;
  if (t.length > 900) return false;
  if (!/\b(?:18|19|20)\d{2}[a-z]?\b|10\.\d{4,9}\//i.test(t)) return false;
  const hasAuthorCue = AUTHOR_INITIALS_START.test(t) ||
    /^(?:[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ'’.-]+,\s*(?:[A-Z]\.|et\s+al\.|and\s+)|[\u4e00-\u9fff]{2,8}(?:等|著)?[，,（(])/.test(t);
  const hasVenueOrId = /10\.\d{4,9}\/|https?:\/\/|arXiv:|PMID|\b(?:vol|no|pp?|eds?|proc|conf|journal|trans|press|univ)\b\.?/i.test(t);
  const sentenceBreaks = (t.match(/\.\s+[A-ZÀ-ÖØ-Þ"“\u4e00-\u9fff]/g) || []).length;
  return hasAuthorCue || hasVenueOrId || sentenceBreaks >= 2;
}

function validateUnheadedReferences(collected: ExtractedReference[]): ExtractedReference[] {
  if (collected.length < 3) return [];
  if (collected.some(ref => ref.number !== undefined)) {
    const evidence = collected.filter(ref => /\b(?:18|19|20)\d{2}\b|10\.\d{4,9}\//.test(ref.text));
    const firstNumber = collected[0].number;
    const increasingNumbers = firstNumber !== undefined && firstNumber <= 5 &&
      collected.every((ref, i) => ref.number !== undefined && (i === 0 || ref.number > (collected[i - 1].number || 0)));
    let sequentialSteps = 0;
    for (let i = 1; i < collected.length; i++) {
      if ((collected[i].number || 0) === (collected[i - 1].number || 0) + 1) sequentialSteps++;
    }
    const coherentSteps = sequentialSteps >= Math.max(2, Math.floor((collected.length - 1) * 0.6));
    if (evidence.length < Math.ceil(collected.length * 0.6) || !increasingNumbers || !coherentSteps) return [];
    return collected;
  }
  // Unheaded Author-Year: extract the longest contiguous bibliographic block (typically trailing).
  let bestRun: ExtractedReference[] = [];
  let run: ExtractedReference[] = [];
  for (const ref of collected) {
    if (isBibliographicEntry(ref) && (!run.length || ref.page - run[run.length - 1].page <= 2)) {
      run.push(ref);
      if (run.length >= bestRun.length) bestRun = run;
    } else {
      run = isBibliographicEntry(ref) ? [ref] : [];
      if (run.length >= bestRun.length) bestRun = run;
    }
  }
  return bestRun.length >= 3 ? bestRun : [];
}

/** Extract a bibliography section from page-ordered PDF text lines. */
export function extractReferencesFromLines(input: ReferenceTextLine[]): ExtractedReference[] {
  // Repeated margin text is a running header/footer, not part of a wrapped citation.
  const repeated = new Map<string, Set<number>>();
  for (const line of input) {
    if (line.margin && !isBibliographyHeading(line.text) && getNumber(line.text) === undefined) {
      const key = normalizeText(line.text);
      const pages = repeated.get(key) || new Set<number>();
      pages.add(line.page);
      repeated.set(key, pages);
    }
  }
  const lines = input
    .map(line => ({ ...line, text: normalizeText(line.text) }))
    .filter(line => line.text.length > 0 && !/^\d{1,4}$/.test(line.text) && !(line.margin && (repeated.get(line.text)?.size || 0) >= 2))
    .sort((a, b) => a.page - b.page || (a.order !== undefined && b.order !== undefined ? a.order - b.order : b.y - a.y));
  if (!lines.length) return [];

  const headingIndex = lines.findIndex(line => isBibliographyHeading(line.text));
  let start = headingIndex;
  if (start >= 0) start += 1;

  const collected: ExtractedReference[] = [];
  let current: ExtractedReference | undefined;
  let sawReference = false;
  let numberedStyle = false;
  let inBibliography = headingIndex < 0;
  const finish = () => { if (current && current.text.length >= 12) collected.push(current); current = undefined; };
  for (let i = start >= 0 ? start : 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === (start >= 0 ? start : 0)) inBibliography = true;
    if (isBibliographyHeading(line.text)) { inBibliography = true; continue; }
    if (sawReference && isSectionBoundary(line.text)) { finish(); inBibliography = false; continue; }
    if (!inBibliography) continue;

    const numbered = getNumber(line.text, numberedStyle ? current?.number : undefined);
    const authorYear = (AUTHOR_YEAR_START.test(line.text) || AUTHOR_INITIALS_START.test(line.text)) &&
      (!current || current.x === undefined || line.x === undefined || line.x <= current.x + 4);
    const referenceStart = numbered !== undefined || (authorYear && !numberedStyle);
    if (referenceStart) {
      if (current && current.text.length >= 12) collected.push(current);
      const text = numbered !== undefined ? stripNumber(line.text) : line.text;
      current = { text, number: numbered, page: line.page, y: line.y, x: line.x };
      sawReference = true;
      if (numbered !== undefined) numberedStyle = true;
      continue;
    }

    if (current) {
      // A new unnumbered author/year entry is a boundary even when its style is not numeric.
      if (authorYear && !numberedStyle && current.text.length > 30) {
        collected.push(current);
        current = { text: line.text, page: line.page, y: line.y, x: line.x };
      } else if (!isHeading(line.text) && line.text.length > 1) {
        current.text = joinReferenceLines(current.text, line.text);
      }
      continue;
    }
  }
  finish();

  const verified = headingIndex < 0 ? validateUnheadedReferences(collected) : collected;
  return verified.filter(ref => ref.text.length >= 12);
}
