import type LibraryMatchIndex from "./libraryIndex";

// Only mutate complete indices. A partial SQL snapshot cannot establish
// whether a deleted item should later be inserted by a pending warm-up.
export function updateLibraryIndex(
  index: LibraryMatchIndex, event: string, ids: number[],
  extra?: Record<number, { libraryID?: number }>,
): Set<number> | undefined {
  const changed = new Set<number>();
  if (event === "redraw") return changed;
  if (!ids?.length) return;
  const reset = new Set<number>();
  for (const rawID of ids) {
    const id = Number(rawID);
    if (!Number.isSafeInteger(id) || id <= 0) return;
    let item: Zotero.Item | undefined;
    try { item = Zotero.Items.get(id) || undefined; } catch { /* unloaded or erased */ }
    const libraryID = Number(item?.libraryID || extra?.[id]?.libraryID);
    if (!Number.isSafeInteger(libraryID) || libraryID <= 0) return;
    changed.add(libraryID);
    if (reset.has(libraryID)) continue;
    if (!index.isWarmed(libraryID)) { reset.add(libraryID); continue; }
    try {
      if (event === "delete" || event === "trash") {
        index.removeItem(id, libraryID);
      } else if (item && (event === "add" || event === "modify" || event === "restore")) {
        index.removeItem(id, libraryID);
        index.recordMatch(item, libraryID, false);
      } else reset.add(libraryID);
    } catch {
      // If fields are not loaded, rebuild from the DB on the next lookup.
      reset.add(libraryID);
    }
  }
  if (reset.size) index.clear(reset);
  return changed;
}
