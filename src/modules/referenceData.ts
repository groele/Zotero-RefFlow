import CitationVerifier from "./verifier";

/** Provider evidence is plain owned data; Zotero links stay runtime-only. */
export function referenceData(value: ItemBaseInfo): ItemBaseInfo {
  const { _item, _itemID, ...metadata } = value;
  const result = JSON.parse(JSON.stringify(metadata)) as ItemBaseInfo;
  result.title = typeof result.title === "string" ? result.title : "";
  result.text = typeof result.text === "string" ? result.text : result.title;
  result.authors = Array.isArray(result.authors) ? result.authors.filter(author => typeof author === "string") : [];
  result.identifiers = result.identifiers && typeof result.identifiers === "object" && !Array.isArray(result.identifiers) ? result.identifiers : {};
  for (const name of ["DOI", "arXiv", "CNKI", "paperID", "PMID", "PMCID", "ISBN"] as const) {
    if (typeof (result.identifiers as any)[name] !== "string") delete (result.identifiers as any)[name];
  }
  if (result.identifiers.DOI) result.identifiers.DOI = CitationVerifier.normalizeDOI(result.identifiers.DOI);
  if (typeof result.year === "string" || typeof result.year === "number") result.year = String(result.year); else delete result.year;
  if (!Number.isSafeInteger(result.number) || result.number! < 1) delete result.number;
  if (!Number.isSafeInteger(result.page) || result.page! < 1) delete result.page;
  if (!Number.isSafeInteger(result.mentionCount) || result.mentionCount! < 1) delete result.mentionCount;
  if (Array.isArray(result.mentionPages)) {
    const pages = result.mentionPages.filter((p) => Number.isSafeInteger(p) && p >= 1).slice(0, 30);
    if (pages.length) result.mentionPages = pages; else delete result.mentionPages;
  } else delete result.mentionPages;
  if (Array.isArray(result.mentionContexts)) {
    const contexts = result.mentionContexts
      .filter((c) => c && typeof c === "object" && Number.isSafeInteger(c.page) && c.page >= 1 && typeof c.snippet === "string" && c.snippet.trim().length > 0)
      .slice(0, 30)
      .map((c) => ({
        page: c.page,
        ...(typeof c.x === "number" && Number.isFinite(c.x) ? { x: c.x } : {}),
        ...(typeof c.y === "number" && Number.isFinite(c.y) ? { y: c.y } : {}),
        snippet: c.snippet.trim().slice(0, 220),
      }));
    if (contexts.length) result.mentionContexts = contexts; else delete result.mentionContexts;
  } else delete result.mentionContexts;
  if (typeof result.x !== "number" || !Number.isFinite(result.x)) delete result.x;
  if (typeof result.y !== "number" || !Number.isFinite(result.y)) delete result.y;
  if (result.sources) result.sources = Array.isArray(result.sources) ? result.sources.filter(source => typeof source === "string") : [];
  return result;
}

/** Invalid provider rows cannot discard all the valid evidence in the response. */
export function tryReferenceData(value: unknown): ItemBaseInfo | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  try {
    const result = referenceData(value as ItemBaseInfo);
    if (!result.title.trim() && !result.text?.trim() && !result.identifiers.DOI) return;
    return result;
  } catch { return; }
}
