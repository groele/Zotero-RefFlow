export interface ParsedReferenceQuery {
  terms: string[];
  yearMin?: number;
  yearMax?: number;
  citedMin?: number;
  citedMax?: number;
  oa?: boolean;
  inLib?: boolean;
  authors: string[];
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

/**
 * Parses free-text terms and structured academic predicates:
 * year:2023, year:>2020, year:2018-2022, cited:>100, oa:true, inlib:false, author:hinton
 */
export function parseReferenceQuery(raw: string): ParsedReferenceQuery {
  const parsed: ParsedReferenceQuery = { terms: [], authors: [] };
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const colon = token.indexOf(":");
    if (colon > 0) {
      const key = token.slice(0, colon).toLowerCase();
      const val = token.slice(colon + 1).trim();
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
        } else if (key === "author" || key === "au") {
          parsed.authors.push(val.toLocaleLowerCase());
          continue;
        }
      }
    }
    parsed.terms.push(token.toLocaleLowerCase());
  }
  return parsed;
}

export function matchesReferenceQuery(
  ref: ItemBaseInfo,
  parsed: ParsedReferenceQuery,
  getHaystack: (ref: ItemBaseInfo) => string,
): boolean {
  if (parsed.oa !== undefined) {
    const isOA = Boolean(ref.isOA || ref.oaUrl);
    if (isOA !== parsed.oa) return false;
  }
  if (parsed.inLib !== undefined) {
    if (Boolean(ref._item) !== parsed.inLib) return false;
  }
  if (parsed.yearMin !== undefined || parsed.yearMax !== undefined) {
    const y = Number(String(ref.year || "").match(/\d{4}/)?.[0] || 0);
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
  if (parsed.authors.length) {
    const authorHay = (ref.authors || []).join(" ").toLocaleLowerCase();
    if (!parsed.authors.every((a) => authorHay.includes(a))) return false;
  }
  if (!parsed.terms.length) return true;
  const hay = getHaystack(ref);
  return parsed.terms.every((term) => hay.includes(term));
}
