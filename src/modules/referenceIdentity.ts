import CitationVerifier from "./verifier";

/** A live reference wins over a namesake. For cached copies, a bibliography
 * number can disambiguate repeated works but cannot override a different DOI. */
export function referenceFocusIndex(refs: readonly ItemBaseInfo[], target: ItemBaseInfo): number {
  const live = refs.indexOf(target);
  if (live >= 0) return live;
  const key = referenceIdentity(target);
  let match = -1, numbered = -1, matches = 0, numberedMatches = 0;
  for (let i = 0; i < refs.length; i++) {
    const row = refs[i];
    if (!row || referenceIdentity(row) !== key) continue;
    match = i;
    matches++;
    if (target.number && row.number === target.number) {
      numbered = i;
      numberedMatches++;
    }
  }
  return matches === 1 ? match : numberedMatches === 1 ? numbered : -1;
}

/** Stable identity for UI state only; never a substitute for Zotero library identity. */
export function referenceIdentity(ref:ItemBaseInfo):string {
  const doi=CitationVerifier.normalizeDOI(ref.identifiers?.DOI);
  if(doi)return `doi:${doi}`;
  if(ref.identifiers?.arXiv)return `arxiv:${ref.identifiers.arXiv.toLowerCase().replace(/v\d+$/i,"")}`;
  return JSON.stringify([CitationVerifier.cleanTitle(ref.title||ref.text||""),String(ref.year||""),(ref.authors||[]).map(author=>author.toLowerCase())]);
}
