import CitationVerifier from "./verifier";
import { getItemDOI, isRegularLibraryItem, selectLibraryMatch } from "./workIdentity";

export interface IndexedLibraryEntry {
  itemID: number;
  doi?: string;
  item?: Zotero.Item;
}

export interface FastLibraryIndex {
  byDOI: Map<string, IndexedLibraryEntry>;
  byTitle: Map<string, IndexedLibraryEntry[]>;
  byID: Map<number, IndexedLibraryEntry>;
  generation: number;
  warmed: boolean;
}

interface SqlWarmRow {
  itemID: number;
  doi?: string | null;
  extra?: string | null;
  title?: string | null;
}

function extractExtraDOI(extra?: string | null): string | undefined {
  if (!extra) return undefined;
  const match = String(extra).match(/^DOI:\s*(.+)$/im);
  return match ? CitationVerifier.normalizeDOI(match[1]) : undefined;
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
        byID: new Map(),
        generation: 0,
        warmed: false,
      };
      this.indices.set(libraryID, index);
    }
    return index;
  }

  private recordRow(
    libraryID: number,
    itemID: number,
    doiRaw?: string | null,
    extraRaw?: string | null,
    titleRaw?: string | null,
    item?: Zotero.Item,
  ): void {
    if (!Number.isSafeInteger(itemID) || itemID <= 0) return;
    const index = this.getOrCreateIndex(libraryID);
    let entry = index.byID.get(itemID);
    if (!entry) {
      entry = { itemID };
      index.byID.set(itemID, entry);
    }
    if (item) entry.item = item;

    const doi = CitationVerifier.normalizeDOI(String(doiRaw || "")) || extractExtraDOI(extraRaw);
    if (doi) {
      entry.doi = doi;
      if (!index.byDOI.has(doi)) index.byDOI.set(doi, entry);
    }

    const cleanTitle = CitationVerifier.cleanTitle(String(titleRaw || ""));
    if (cleanTitle && cleanTitle.length >= 8) {
      const existing = index.byTitle.get(cleanTitle) || [];
      if (!existing.some((e) => e.itemID === itemID)) {
        existing.push(entry);
        index.byTitle.set(cleanTitle, existing);
      }
    }
  }

  public recordMatch(item: Zotero.Item, libraryID: number): void {
    if (!isRegularLibraryItem(item)) return;
    this.recordRow(
      libraryID,
      item.id,
      item.getField("DOI") as string,
      item.getField("extra") as string,
      item.getField("title") as string,
      item,
    );
  }

  public removeItem(itemID: number, libraryID: number): void {
    const index = this.indices.get(libraryID);
    if (!index) return;
    index.byID.delete(itemID);
    for (const [doi, entry] of index.byDOI.entries()) {
      if (entry.itemID === itemID) index.byDOI.delete(doi);
    }
    for (const [title, list] of index.byTitle.entries()) {
      const next = list.filter((e) => e.itemID !== itemID);
      if (next.length) index.byTitle.set(title, next);
      else index.byTitle.delete(title);
    }
  }

  /**
   * Bulk-warms the in-memory DOI/title hash tables for a library using a lightweight
   * SQL query (DOI/extra/title only) when Zotero.DB is available, hydrating full
   * Zotero.Item objects on demand on hit. Falls back to chunked Items.getAsync.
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
        if (typeof db?.queryAsync !== "function") return;

        let usedLightweight = false;
        try {
          const lightRows: SqlWarmRow[] = await db.queryAsync(
            `SELECT i.itemID,
              MAX(CASE WHEN f.fieldName = 'DOI' THEN idv.value END) AS doi,
              MAX(CASE WHEN f.fieldName = 'extra' THEN idv.value END) AS extra,
              MAX(CASE WHEN f.fieldName = 'title' THEN idv.value END) AS title
             FROM items i
             JOIN itemTypes it ON i.itemTypeID = it.itemTypeID
             LEFT JOIN deletedItems di ON i.itemID = di.itemID
             LEFT JOIN itemData id ON i.itemID = id.itemID
             LEFT JOIN fields f ON id.fieldID = f.fieldID AND f.fieldName IN ('DOI', 'extra', 'title')
             LEFT JOIN itemDataValues idv ON id.valueID = idv.valueID
             WHERE i.libraryID = ? AND di.itemID IS NULL
               AND it.typeName NOT IN ('attachment', 'note', 'annotation')
             GROUP BY i.itemID`,
            [libraryID],
          );
          if (Array.isArray(lightRows)) {
            if (!lightRows.length) {
              this.getOrCreateIndex(libraryID).warmed = true;
              return;
            }
            const hasMetadataColumns = lightRows.some(
              (r) => r.doi !== undefined || r.extra !== undefined || r.title !== undefined,
            );
            if (hasMetadataColumns) {
              usedLightweight = true;
              for (const row of lightRows) {
                this.recordRow(libraryID, Number(row.itemID), row.doi, row.extra, row.title);
              }
              this.getOrCreateIndex(libraryID).warmed = true;
              return;
            }
          }
        } catch {
          // Fall through to legacy itemID + Items.getAsync path
        }

        if (usedLightweight || typeof itemsApi?.getAsync !== "function") return;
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

  private resolveCachedItem(entry: IndexedLibraryEntry): Zotero.Item | undefined {
    if (entry.item) return entry.item;
    const loaded = (Zotero as any).Items?.get?.(entry.itemID) as Zotero.Item | undefined;
    if (loaded) entry.item = loaded;
    return loaded;
  }

  private collectCandidateEntries(info: ItemBaseInfo, index: FastLibraryIndex): IndexedLibraryEntry[] {
    const out: IndexedLibraryEntry[] = [];
    const doi = CitationVerifier.normalizeDOI(info.identifiers?.DOI);
    if (doi && index.byDOI.has(doi)) {
      const hit = index.byDOI.get(doi)!;
      if (!hit.item) out.push(hit);
    }
    const cleanTitle = CitationVerifier.cleanTitle(info.title || info.text || "");
    if (cleanTitle && cleanTitle.length >= 8 && index.byTitle.has(cleanTitle)) {
      for (const entry of index.byTitle.get(cleanTitle)!) {
        if (!entry.item) out.push(entry);
      }
    }
    return out;
  }

  private async hydrateEntries(entries: IndexedLibraryEntry[], libraryID: number): Promise<void> {
    const itemsApi = (Zotero as any).Items;
    if (typeof itemsApi?.getAsync !== "function") return;
    const missingIds = [...new Set(entries.filter((e) => !this.resolveCachedItem(e)).map((e) => e.itemID))];
    if (!missingIds.length) return;
    const index = this.indices.get(libraryID);
    if (!index) return;
    const chunkSize = 200;
    for (let i = 0; i < missingIds.length; i += chunkSize) {
      const loaded: Zotero.Item[] = await itemsApi.getAsync(missingIds.slice(i, i + chunkSize)).catch(() => []);
      const byId = new Map((loaded || []).filter(Boolean).map((it) => [it.id, it]));
      for (const id of missingIds.slice(i, i + chunkSize)) {
        const item = byId.get(id);
        const entry = index.byID.get(id);
        if (!entry) continue;
        if (item && isRegularLibraryItem(item)) entry.item = item;
        else this.removeItem(id, libraryID);
      }
    }
  }

  public findFastMatch(info: ItemBaseInfo, libraryID: number): Zotero.Item | undefined {
    const index = this.indices.get(libraryID);
    if (!index) return undefined;

    const doi = CitationVerifier.normalizeDOI(info.identifiers?.DOI);
    if (doi && index.byDOI.has(doi)) {
      const entry = index.byDOI.get(doi)!;
      const match = this.resolveCachedItem(entry);
      if (match) {
        if (isRegularLibraryItem(match) && getItemDOI(match) === doi) return match;
        index.byDOI.delete(doi);
      }
    }

    const titleCandidate = info.title || info.text || "";
    const cleanTitle = CitationVerifier.cleanTitle(titleCandidate);
    if (cleanTitle && cleanTitle.length >= 8 && index.byTitle.has(cleanTitle)) {
      const candidates = index.byTitle.get(cleanTitle)!;
      const alive: Zotero.Item[] = [];
      for (let i = candidates.length - 1; i >= 0; i--) {
        const entry = candidates[i];
        const item = this.resolveCachedItem(entry);
        if (!item) continue;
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

  public async resolveFastMatch(info: ItemBaseInfo, libraryID: number): Promise<Zotero.Item | undefined> {
    const syncHit = this.findFastMatch(info, libraryID);
    if (syncHit) return syncHit;
    const index = this.indices.get(libraryID);
    if (!index) return undefined;
    const toHydrate = this.collectCandidateEntries(info, index);
    if (!toHydrate.length) return undefined;
    await this.hydrateEntries(toHydrate, libraryID);
    return this.findFastMatch(info, libraryID);
  }

  public async matchReferences(refs: ItemBaseInfo[], libraryID: number): Promise<Map<ItemBaseInfo, Zotero.Item>> {
    const matches = new Map<ItemBaseInfo, Zotero.Item>();
    const index = this.indices.get(libraryID);
    if (!index || !refs.length) return matches;

    const toHydrate: IndexedLibraryEntry[] = [];
    for (const ref of refs) {
      if (ref._item && !ref._item.deleted) {
        matches.set(ref, ref._item);
        continue;
      }
      for (const entry of this.collectCandidateEntries(ref, index)) toHydrate.push(entry);
    }
    if (toHydrate.length) await this.hydrateEntries(toHydrate, libraryID);

    for (const ref of refs) {
      if (ref._item && !ref._item.deleted) {
        matches.set(ref, ref._item);
        continue;
      }
      const hit = this.findFastMatch(ref, libraryID);
      if (hit) matches.set(ref, hit);
    }
    return matches;
  }
}

export default LibraryMatchIndex;
