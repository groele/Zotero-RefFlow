export function extractReferenceYear(year: unknown): number {
  const match = String(year ?? "").match(/\b(18|19|20)\d{2}\b/);
  return match ? Number(match[0]) : 0;
}

export interface ParsedReferenceQuery {
  terms: string[];
  yearMin?: number;
  yearMax?: number;
  citedMin?: number;
  citedMax?: number;
  mentionsMin?: number;
  mentionsMax?: number;
  oa?: boolean;
  inLib?: boolean;
  hasDoi?: boolean;
  doiQuery?: string;
  retracted?: boolean;
  authors: string[];
  venues: string[];
}

function parseBool(raw: string): boolean | undefined {
  const v = raw.toLowerCase();
  if (v === "true" || v === "1" || v === "yes") return true;
  if (v === "false" || v === "0" || v === "no") return false;
  return undefined;
}

function parseNumericFilter(expr: string): { min?: number; max?: number } | undefined {
  const range = expr.match(/^(\d{1,6})-(\d{1,6})$/);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const gte = expr.match(/^>=(\d{1,6})$/);
  if (gte) return { min: Number(gte[1]) };
  const gt = expr.match(/^>(\d{1,6})$/);
  if (gt) return { min: Number(gt[1]) + 1 };
  const lte = expr.match(/^<=(\d{1,6})$/);
  if (lte) return { max: Number(lte[1]) };
  const lt = expr.match(/^<(\d{1,6})$/);
  if (lt) return { max: Number(lt[1]) - 1 };
  const exact = expr.match(/^(\d{1,6})$/);
  if (exact) return { min: Number(exact[1]), max: Number(exact[1]) };
  return undefined;
}

function stripQuotes(s: string): string {
  return s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1).trim() : s.trim();
}

function tokenizeQuery(raw: string): string[] {
  const matches = raw.trim().match(/(?:[^\s"]+|"[^"]*")+/g);
  return matches ? matches.filter(Boolean) : [];
}

/**
 * Parses free-text terms, quoted phrases, and structured academic predicates:
 * year:2023, year:2018-2022, cited:>100, mentions:>=2, oa:true, inlib:false,
 * doi:true/false/10.1038, retracted:true, author:"kaiming he", venue:"nature methods"
 */
export function parseReferenceQuery(raw: string): ParsedReferenceQuery {
  const parsed: ParsedReferenceQuery = { terms: [], authors: [], venues: [] };
  for (const token of tokenizeQuery(raw)) {
    if (token.startsWith('"') && token.endsWith('"')) {
      const phrase = stripQuotes(token).toLocaleLowerCase();
      if (phrase) parsed.terms.push(phrase);
      continue;
    }
    const colon = token.indexOf(":");
    if (colon > 0) {
      const key = token.slice(0, colon).toLowerCase();
      const val = stripQuotes(token.slice(colon + 1));
      if (val) {
        if (key === "year" || key === "y") {
          const nf = parseNumericFilter(val);
          if (nf) {
            if (nf.min !== undefined) parsed.yearMin = nf.min;
            if (nf.max !== undefined) parsed.yearMax = nf.max;
            continue;
          }
        } else if (key === "cited" || key === "citations") {
          const nf = parseNumericFilter(val);
          if (nf) {
            if (nf.min !== undefined) parsed.citedMin = nf.min;
            if (nf.max !== undefined) parsed.citedMax = nf.max;
            continue;
          }
        } else if (key === "mentions" || key === "mention" || key === "m") {
          const nf = parseNumericFilter(val);
          if (nf) {
            if (nf.min !== undefined) parsed.mentionsMin = nf.min;
            if (nf.max !== undefined) parsed.mentionsMax = nf.max;
            continue;
          }
        } else if (key === "oa") {
          const b = parseBool(val);
          if (b !== undefined) {
            parsed.oa = b;
            continue;
          }
        } else if (key === "inlib" || key === "lib") {
          const b = parseBool(val);
          if (b !== undefined) {
            parsed.inLib = b;
            continue;
          }
        } else if (key === "retracted") {
          const b = parseBool(val);
          if (b !== undefined) {
            parsed.retracted = b;
            continue;
          }
        } else if (key === "doi") {
          const b = parseBool(val);
          if (b !== undefined) parsed.hasDoi = b;
          else parsed.doiQuery = val.toLocaleLowerCase();
          continue;
        } else if (key === "author" || key === "au") {
          parsed.authors.push(val.toLocaleLowerCase());
          continue;
        } else if (key === "venue" || key === "journal" || key === "v") {
          parsed.venues.push(val.toLocaleLowerCase());
          continue;
        }
      }
    }
    parsed.terms.push(stripQuotes(token).toLocaleLowerCase());
  }
  return parsed;
}

export function matchesReferenceQuery(
  ref: ItemBaseInfo,
  parsed: ParsedReferenceQuery,
  getHaystack: (ref: ItemBaseInfo) => string,
): boolean {
  if (parsed.oa !== undefined && Boolean(ref.isOA || ref.oaUrl) !== parsed.oa) return false;
  if (parsed.inLib !== undefined && Boolean(ref._item) !== parsed.inLib) return false;
  if (parsed.retracted !== undefined && Boolean(ref.retraction?.isRetracted) !== parsed.retracted) return false;
  if (parsed.hasDoi !== undefined && Boolean(ref.identifiers?.DOI) !== parsed.hasDoi) return false;
  if (parsed.doiQuery) {
    const doi = String(ref.identifiers?.DOI || "").toLocaleLowerCase();
    if (!doi.includes(parsed.doiQuery)) return false;
  }
  if (parsed.yearMin !== undefined || parsed.yearMax !== undefined) {
    const y = extractReferenceYear(ref.year);
    if (!y) return false;
    if (parsed.yearMin !== undefined && y < parsed.yearMin) return false;
    if (parsed.yearMax !== undefined && y > parsed.yearMax) return false;
  }
  if (parsed.citedMin !== undefined || parsed.citedMax !== undefined) {
    const c = Number((ref as any).citationCount);
    if (!Number.isFinite(c)) return false;
    if (parsed.citedMin !== undefined && c < parsed.citedMin) return false;
    if (parsed.citedMax !== undefined && c > parsed.citedMax) return false;
  }
  if (parsed.mentionsMin !== undefined || parsed.mentionsMax !== undefined) {
    const m = Number(ref.mentionCount || 0);
    if (parsed.mentionsMin !== undefined && m < parsed.mentionsMin) return false;
    if (parsed.mentionsMax !== undefined && m > parsed.mentionsMax) return false;
  }
  if (parsed.authors.length) {
    const authorHay = (ref.authors || []).join(" ").toLocaleLowerCase();
    if (!parsed.authors.every((a) => authorHay.includes(a))) return false;
  }
  if (parsed.venues.length) {
    const venueHay = String(ref.publicationVenue || (ref as any).primaryVenue || "").toLocaleLowerCase();
    if (!parsed.venues.every((v) => venueHay.includes(v))) return false;
  }
  if (!parsed.terms.length) return true;
  const hay = getHaystack(ref);
  return parsed.terms.every((term) => hay.includes(term));
}
