import CitationVerifier from "./verifier";
import { getItemDOI, isRegularLibraryItem, selectLibraryMatch } from "./workIdentity";

export interface FastLibraryIndex {
  byDOI: Map<string, Zotero.Item>;
  byTitle: Map<string, Zotero.Item[]>;
  generation: number;
  warmed: boolean;
}

/**
 * In-memory O(1) fast library lookup index with single-flight bulk SQLite warm-up
 * to accelerate sidebar item matching without per-row SQLite storms.
 */
export class LibraryMatchIndex {
  private indices = new Map<number, FastLibraryIndex>();
  private warming = new Map<number, Promise<void>>();

  public clear(libraryIDs?: Set<number>): void {
    if (libraryIDs) {
      for (const id of libraryIDs) {
        this.indices.delete(id);
        this.warming.delete(id);
      }
    } else {
      this.indices.clear();
      this.warming.clear();
    }
  }

  public isWarmed(libraryID: number): boolean {
    return Boolean(this.indices.get(libraryID)?.warmed);
  }

  private getOrCreateIndex(libraryID: number): FastLibraryIndex {
    let index = this.indices.get(libraryID);
    if (!index) {
      index = {
        byDOI: new Map(),
        byTitle: new Map(),
        generation: 0,
        warmed: false,
      };
      this.indices.set(libraryID, index);
    }
    return index;
  }

  public recordMatch(item: Zotero.Item, libraryID: number): void {
    if (!isRegularLibraryItem(item)) return;
    const index = this.getOrCreateIndex(libraryID);

    const doi = getItemDOI(item);
    if (doi && !index.byDOI.has(doi)) {
      index.byDOI.set(doi, item);
    }

    const title = item.getField("title") as string;
    const cleanTitle = CitationVerifier.cleanTitle(title);
    if (cleanTitle && cleanTitle.length >= 8) {
      const existing = index.byTitle.get(cleanTitle) || [];
      if (!existing.some((i) => i.id === item.id)) {
        existing.push(item);
        index.byTitle.set(cleanTitle, existing);
      }
    }
  }

  public removeItem(itemID: number, libraryID: number): void {
    const index = this.indices.get(libraryID);
    if (!index) return;
    for (const [doi, item] of index.byDOI.entries()) {
      if (item.id === itemID) index.byDOI.delete(doi);
    }
    for (const [title, list] of index.byTitle.entries()) {
      const next = list.filter((i) => i.id !== itemID);
      if (next.length) index.byTitle.set(title, next);
      else index.byTitle.delete(title);
    }
  }

  /**
   * Bulk-warms the in-memory DOI/title hash tables for a library using a single
   * lightweight query when Zotero.DB is available. Safe no-op in mock environments.
   */
  public async warmLibrary(libraryID: number): Promise<void> {
    if (!Number.isSafeInteger(libraryID) || libraryID <= 0) return;
    if (this.isWarmed(libraryID)) return;
    const inflight = this.warming.get(libraryID);
    if (inflight) return inflight;

    const job = (async () => {
      try {
        const db = (Zotero as any).DB;
        const itemsApi = (Zotero as any).Items;
        if (typeof db?.queryAsync !== "function" || typeof itemsApi?.getAsync !== "function") return;
        const rows: Array<{ itemID: number }> = await db.queryAsync(
          `SELECT i.itemID
           FROM items i
           JOIN itemTypes it ON i.itemTypeID = it.itemTypeID
           LEFT JOIN deletedItems di ON i.itemID = di.itemID
           WHERE i.libraryID = ? AND di.itemID IS NULL
             AND it.typeName NOT IN ('attachment', 'note', 'annotation')`,
          [libraryID],
        );
        if (!Array.isArray(rows) || !rows.length) {
          this.getOrCreateIndex(libraryID).warmed = true;
          return;
        }
        const ids = rows.map((r) => Number(r.itemID)).filter((id) => Number.isSafeInteger(id) && id > 0);
        const chunkSize = 500;
        for (let i = 0; i < ids.length; i += chunkSize) {
          const items: Zotero.Item[] = await itemsApi.getAsync(ids.slice(i, i + chunkSize));
          for (const item of items || []) {
            if (item && isRegularLibraryItem(item)) this.recordMatch(item, libraryID);
          }
        }
        this.getOrCreateIndex(libraryID).warmed = true;
      } catch {
        // Non-fatal: fallback to lazy per-item search remains intact.
      }
    })().finally(() => {
      if (this.warming.get(libraryID) === job) this.warming.delete(libraryID);
    });

    this.warming.set(libraryID, job);
    return job;
  }

  public findFastMatch(info: ItemBaseInfo, libraryID: number): Zotero.Item | undefined {
    const index = this.indices.get(libraryID);
    if (!index) return undefined;

    const doi = CitationVerifier.normalizeDOI(info.identifiers?.DOI);
    if (doi && index.byDOI.has(doi)) {
      const match = index.byDOI.get(doi);
      if (match && isRegularLibraryItem(match) && getItemDOI(match) === doi) return match;
      index.byDOI.delete(doi);
    }

    const titleCandidate = info.title || info.text || "";
    const cleanTitle = CitationVerifier.cleanTitle(titleCandidate);
    if (cleanTitle && cleanTitle.length >= 8 && index.byTitle.has(cleanTitle)) {
      const candidates = index.byTitle.get(cleanTitle)!;
      const alive: Zotero.Item[] = [];
      for (let i = candidates.length - 1; i >= 0; i--) {
        const item = candidates[i];
        if (!isRegularLibraryItem(item)) {
          candidates.splice(i, 1);
          continue;
        }
        alive.push(item);
      }
      if (!alive.length) return undefined;
      return selectLibraryMatch(info, alive);
    }

    return undefined;
  }
}

export default LibraryMatchIndex;
