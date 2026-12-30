import CitationVerifier from "./verifier";
import { getItemDOI, isRegularLibraryItem, selectLibraryMatch } from "./workIdentity";

export interface IndexedLibraryEntry {
  itemID: number;
  doi?: string;
  titleKey?: string;
  item?: Zotero.Item;
}

export interface FastLibraryIndex {
  byDOI: Bucket;
  byTitle: Bucket;
  byID: Map<number, IndexedLibraryEntry>;
  warmed: boolean;
}

interface SqlWarmRow {
  itemID: number;
  doi?: string | null;
  extra?: string | null;
  title?: string | null;
}

// A single match needs no extra Set. Only allocate a collection on collision.
type Candidate = IndexedLibraryEntry | Set<IndexedLibraryEntry>;
type Bucket = Map<string, Candidate>;
function entries(value: Candidate) { return value instanceof Set ? value : [value]; }
function addKey(table: Bucket, key: string, entry: IndexedLibraryEntry) {
  const hit = table.get(key);
  if (!hit) table.set(key, entry);
  else if (hit instanceof Set) hit.add(entry);
  else if (hit !== entry) table.set(key, new Set([hit, entry]));
}
function dropKey(table: Bucket, key: string, entry: IndexedLibraryEntry) {
  const hit = table.get(key);
  if (hit === entry) table.delete(key);
  else if (hit instanceof Set && hit.delete(entry)) {
    if (hit.size === 1) table.set(key, hit.values().next().value!);
    else if (!hit.size) table.delete(key);
  }
}
function usable(item: Zotero.Item | undefined | null, libraryID: number): item is Zotero.Item {
  return Boolean(item && item.libraryID === libraryID && (item as { inTrash?: boolean }).inTrash !== true && isRegularLibraryItem(item));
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
    if (index.byID.has(itemID)) this.removeItem(itemID, libraryID);
    const doi = CitationVerifier.normalizeDOI(String(doiRaw || "")) || extractExtraDOI(extraRaw);
    const title = CitationVerifier.cleanTitle(String(titleRaw || ""));
    const titleKey = title && title.length >= 8 ? title : undefined;
    const entry: IndexedLibraryEntry = { itemID, item, doi, titleKey };
    index.byID.set(itemID, entry);
    if (doi) addKey(index.byDOI, doi, entry);
    if (titleKey) addKey(index.byTitle, titleKey, entry);
  }

  public recordMatch(item: Zotero.Item, libraryID: number, retain = true): void {
    if (!usable(item, libraryID)) return;
    this.recordRow(
      libraryID,
      item.id,
      item.getField("DOI") as string,
      item.getField("extra") as string,
      item.getField("title") as string,
      retain ? item : undefined,
    );
  }

  public removeItem(itemID: number, libraryID: number): void {
    const index = this.indices.get(libraryID);
    const entry = index?.byID.get(itemID);
    if (!index || !entry) return;
    index.byID.delete(itemID);
    if (entry.doi) dropKey(index.byDOI, entry.doi, entry);
    if (entry.titleKey) dropKey(index.byTitle, entry.titleKey, entry);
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

    const target = this.getOrCreateIndex(libraryID);
    const stale = () => this.indices.get(libraryID) !== target;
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
          if (stale()) return;
          if (Array.isArray(lightRows)) {
            if (!lightRows.length) {
              target.warmed = true;
              return;
            }
            const hasMetadataColumns = lightRows.some(
              (r) => r.doi !== undefined || r.extra !== undefined || r.title !== undefined,
            );
            if (hasMetadataColumns) {
              usedLightweight = true;
              for (const row of lightRows) {
                if (!target.byID.has(Number(row.itemID))) this.recordRow(libraryID, Number(row.itemID), row.doi, row.extra, row.title);
              }
              target.warmed = true;
              return;
            }
          }
        } catch {
          // Fall through to legacy itemID + Items.getAsync path
        }

        if (stale() || usedLightweight || typeof itemsApi?.getAsync !== "function") return;
        const rows: Array<{ itemID: number }> = await db.queryAsync(
          `SELECT i.itemID
           FROM items i
           JOIN itemTypes it ON i.itemTypeID = it.itemTypeID
           LEFT JOIN deletedItems di ON i.itemID = di.itemID
           WHERE i.libraryID = ? AND di.itemID IS NULL
             AND it.typeName NOT IN ('attachment', 'note', 'annotation')`,
          [libraryID],
        );
        if (stale()) return;
        if (!Array.isArray(rows) || !rows.length) {
          target.warmed = true;
          return;
        }
        const ids = rows.map((r) => Number(r.itemID)).filter((id) => Number.isSafeInteger(id) && id > 0);
        const chunkSize = 500;
        for (let i = 0; i < ids.length; i += chunkSize) {
          const items: Zotero.Item[] = await itemsApi.getAsync(ids.slice(i, i + chunkSize));
          if (stale()) return;
          for (const item of items || []) {
            if (item && !target.byID.has(item.id)) this.recordMatch(item, libraryID);
          }
        }
        target.warmed = true;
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
    let loaded: Zotero.Item | undefined;
    try { loaded = (Zotero as any).Items?.get?.(entry.itemID); }
    catch { return undefined; }
    if (loaded) entry.item = loaded;
    return loaded;
  }

  private async hydrateEntries(groups: Set<Candidate>, libraryID: number): Promise<void> {
    const itemsApi = (Zotero as any).Items;
    if (typeof itemsApi?.getAsync !== 'function') return;
    const pending = new Map<number, IndexedLibraryEntry>();
    for (const group of groups) for (const entry of entries(group)) {
      if (!pending.has(entry.itemID) && !this.resolveCachedItem(entry)) pending.set(entry.itemID, entry);
    }
    if (!pending.size) return;
    const missingIds = [...pending.keys()];
    const index = this.indices.get(libraryID);
    if (!index) return;
    const chunkSize = 200;
    for (let i = 0; i < missingIds.length; i += chunkSize) {
      const loaded: Zotero.Item[] | undefined = await itemsApi.getAsync(missingIds.slice(i, i + chunkSize)).catch(() => undefined);
      if (this.indices.get(libraryID) !== index) return;
      if (!loaded) continue;
      const byId = new Map((loaded || []).filter(Boolean).map((it) => [it.id, it]));
      for (const id of missingIds.slice(i, i + chunkSize)) {
        const item = byId.get(id);
        const entry = index.byID.get(id);
        if (!entry || entry !== pending.get(id) || entry.item) continue;
        if (usable(item, libraryID)) entry.item = item;
        else this.removeItem(id, libraryID);
      }
    }
  }

  private exactMatch(index: FastLibraryIndex, doi: string, libraryID: number) {
    const candidates = index.byDOI.get(doi);
    if (candidates) {
      for (const entry of entries(candidates)) {
        const match = this.resolveCachedItem(entry);
        if (!match) continue;
        if (usable(match, libraryID) && getItemDOI(match) === doi) return match;
        dropKey(index.byDOI, doi, entry);
      }
    }

    return undefined;
  }

  public findFastMatch(info: ItemBaseInfo, libraryID: number): Zotero.Item | undefined {
    const index = this.indices.get(libraryID);
    if (!index) return undefined;
    const doi = CitationVerifier.normalizeDOI(info.identifiers?.DOI);
    const exact = doi && this.exactMatch(index, doi, libraryID);
    if (exact) return exact;
    const titleCandidate = info.title || info.text || "";
    const cleanTitle = CitationVerifier.cleanTitle(titleCandidate);
    if (cleanTitle && cleanTitle.length >= 8 && index.byTitle.has(cleanTitle)) {
      const candidates = entries(index.byTitle.get(cleanTitle)!);
      const alive: Zotero.Item[] = [];
      for (const entry of candidates) {
        const item = this.resolveCachedItem(entry);
        if (!item) continue;
        if (!usable(item, libraryID)) {
          dropKey(index.byTitle, cleanTitle, entry);
          continue;
        }
        alive.push(item);
      }
      if (!alive.length) return undefined;
      return selectLibraryMatch(info, alive.reverse());
    }

    return undefined;
  }

  public async resolveFastMatch(info: ItemBaseInfo, libraryID: number): Promise<Zotero.Item | undefined> {
    const hit = this.findFastMatch(info, libraryID);
    if (hit) return hit;
    return (await this.matchReferences([info], libraryID)).get(info);
  }

  public async matchReferences(refs: ItemBaseInfo[], libraryID: number): Promise<Map<ItemBaseInfo, Zotero.Item>> {
    const matches = new Map<ItemBaseInfo, Zotero.Item>();
    const index = this.indices.get(libraryID);
    if (!index || !refs.length) return matches;
    // Resolve exact identifiers first. Thousands of citations with a common
    // title must not produce a Cartesian product of references and book rows.
    const hint = (ref: ItemBaseInfo) => {
      const item = ref._item;
      if (!usable(item, libraryID)) return;
      const doi = CitationVerifier.normalizeDOI(ref.identifiers?.DOI);
      const other = doi && getItemDOI(item);
      if (other && doi !== other) return;
      const current = index.byID.get(item.id)?.item;
      if (!current || current === item) return item;
    };
    const exact = new Set<Candidate>();
    for (const ref of refs) {
      if (hint(ref)) continue;
      const doi = CitationVerifier.normalizeDOI(ref.identifiers?.DOI);
      const hit = doi && index.byDOI.get(doi);
      if (hit) exact.add(hit);
    }
    if (exact.size) await this.hydrateEntries(exact, libraryID);
    if (index !== this.indices.get(libraryID)) return matches;
    const titles = new Set<Candidate>();
    for (const ref of refs) {
      const direct = hint(ref);
      if (direct) { matches.set(ref, direct); continue; }
      const doi = CitationVerifier.normalizeDOI(ref.identifiers?.DOI);
      const hit = doi && this.exactMatch(index, doi, libraryID);
      if (hit) { matches.set(ref, hit); continue; }
      const title = CitationVerifier.cleanTitle(ref.title || ref.text || '');
      const candidates = title && index.byTitle.get(title);
      if (candidates) titles.add(candidates);
    }
    if (!titles.size) return matches;
    await this.hydrateEntries(titles, libraryID);
    // A collaborator can edit or remove an earlier DOI hit during this read.
    // Resolve the mixed batch synchronously against the same live index.
    matches.clear();
    if (index !== this.indices.get(libraryID)) return new Map();
    for (const ref of refs) {
      const hit = hint(ref) || this.findFastMatch(ref, libraryID);
      if (hit) matches.set(ref, hit);
    }
    return matches;
  }
}

export default LibraryMatchIndex;
