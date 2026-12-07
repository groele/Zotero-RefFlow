import { workIdentity } from "./workIdentity";

export interface SourceReferenceList {
  itemID: number;
  title: string;
  references: ItemBaseInfo[];
}

export interface SharedReferenceEntry {
  identity: string;
  reference: ItemBaseInfo;
  citedByCount: number;
  citedByItemIDs: number[];
  citedByTitles: string[];
  seedIndices: number[];
}

function mergeReference(base: ItemBaseInfo, incoming: ItemBaseInfo): ItemBaseInfo {
  const merged: ItemBaseInfo = { ...base };
  if (!merged.title && incoming.title) merged.title = incoming.title;
  if (!merged.year && incoming.year) merged.year = incoming.year;
  if (!merged.publicationVenue && incoming.publicationVenue) merged.publicationVenue = incoming.publicationVenue;
  if (!merged.url && incoming.url) merged.url = incoming.url;
  if (!merged.oaUrl && incoming.oaUrl) merged.oaUrl = incoming.oaUrl;
  if (!merged.isOA && incoming.isOA) merged.isOA = true;
  if ((!merged.authors || !merged.authors.length) && incoming.authors?.length) {
    merged.authors = [...incoming.authors];
  }
  if (!merged.identifiers?.DOI && incoming.identifiers?.DOI) {
    merged.identifiers = { ...(merged.identifiers || {}), DOI: incoming.identifiers.DOI };
  }
  if (!merged._item && incoming._item) merged._item = incoming._item;
  const baseCited = Number((merged as any).citationCount || 0);
  const incCited = Number((incoming as any).citationCount || 0);
  if (incCited > baseCited) (merged as any).citationCount = incCited;
  if (!merged.retraction?.isRetracted && incoming.retraction?.isRetracted) {
    merged.retraction = incoming.retraction;
  }
  return merged;
}

/**
 * Aggregates references across multiple selected papers and returns works
 * cited by at least `minCount` distinct papers, ordered by co-citation frequency.
 */
export function computeSharedReferences(
  sources: SourceReferenceList[],
  minCount = 2,
): SharedReferenceEntry[] {
  const threshold = Math.max(2, minCount);
  const map = new Map<string, SharedReferenceEntry>();

  for (let sIdx = 0; sIdx < sources.length; sIdx++) {
    const source = sources[sIdx];
    const seenInPaper = new Set<string>();
    for (const ref of source.references || []) {
      const id = workIdentity(ref);
      if (!id || seenInPaper.has(id)) continue;
      seenInPaper.add(id);

      const existing = map.get(id);
      if (existing) {
        existing.reference = mergeReference(existing.reference, ref);
        existing.citedByCount++;
        existing.citedByItemIDs.push(source.itemID);
        existing.citedByTitles.push(source.title);
        existing.seedIndices.push(sIdx + 1);
      } else {
        map.set(id, {
          identity: id,
          reference: { ...ref },
          citedByCount: 1,
          citedByItemIDs: [source.itemID],
          citedByTitles: [source.title],
          seedIndices: [sIdx + 1],
        });
      }
    }
  }

  return [...map.values()]
    .filter((entry) => entry.citedByCount >= threshold)
    .sort((a, b) => {
      if (b.citedByCount !== a.citedByCount) return b.citedByCount - a.citedByCount;
      const citedDiff = Number((b.reference as any).citationCount || 0) - Number((a.reference as any).citationCount || 0);
      if (citedDiff !== 0) return citedDiff;
      return Number(b.reference.year || 0) - Number(a.reference.year || 0);
    });
}

/**
 * Aggregates citing works across multiple seed papers to discover frontier papers
 * that cite at least `minCount` of the selected works, prioritizing overlap then recency.
 */
export function computeCommonCitingWorks(
  seedCitationLists: SourceReferenceList[],
  minCount = 2,
): SharedReferenceEntry[] {
  return computeSharedReferences(seedCitationLists, minCount).sort((a, b) => {
    if (b.citedByCount !== a.citedByCount) return b.citedByCount - a.citedByCount;
    const yearDiff = Number(b.reference.year || 0) - Number(a.reference.year || 0);
    if (yearDiff !== 0) return yearDiff;
    return Number((b.reference as any).citationCount || 0) - Number((a.reference as any).citationCount || 0);
  });
}
