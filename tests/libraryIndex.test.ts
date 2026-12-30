import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { LibraryMatchIndex } from "../src/modules/libraryIndex";
import BatchImporter from "../src/modules/batchImporter";
import Utils from "../src/modules/utils";
import CitationVerifier from "../src/modules/verifier";
import { getItemDOI, applyItemDOI } from "../src/modules/workIdentity";

function makeLibItem(opts: {
  id: number;
  title: string;
  doi?: string;
  extra?: string;
  date?: string;
  creators?: any[];
  itemTypeID?: number;
  regular?: boolean;
  deleted?: boolean;
}) {
  const fields: Record<string, string> = {
    title: opts.title,
    DOI: opts.doi || "",
    extra: opts.extra || "",
    date: opts.date || "",
  };
  return {
    id: opts.id,
    libraryID: 1,
    itemTypeID: opts.itemTypeID ?? 1,
    deleted: Boolean(opts.deleted),
    isRegularItem: () => opts.regular ?? true,
    isNote: () => false,
    isAttachment: () => false,
    getField: (f: string) => fields[f] || "",
    setField: (f: string, v: any) => { fields[f] = String(v ?? ""); },
    getCreators: () => opts.creators || [],
  } as unknown as Zotero.Item;
}

test("UI redraws preserve the index, item notifications move single rows and invalidate cached misses", async () => {
  const z = Zotero as any, saved = { DB: z.DB, Items: z.Items };
  const utils = new Utils(), idx = (utils as any).matchIndex;
  const item = makeLibItem({ id: 7, title: "A warm library", doi: "10.5555/alpha" });
  const old = { identifiers: { DOI: "10.5555/alpha" } } as any;
  const next = { identifiers: { DOI: "10.5555/beta" } } as any;
  let reads = 0;
  z.DB = { queryAsync: async () => { reads++; return []; } };
  z.Items = { get: (id: number) => id === 7 ? item : undefined };
  try {
    await utils.warmLibraryIndex(1);
    (utils as any).itemCache.set("1:missing", null);
    utils.applyLibraryChanges("redraw", [7], {});
    assert.equal((utils as any).itemCache.size, 1);
    utils.applyLibraryChanges("add", [7], {});
    assert.equal((utils as any).itemCache.size, 0);
    assert.equal(utils.findFastMatch(old, 1), item);
    item.setField("DOI", "10.5555/beta");
    utils.applyLibraryChanges("modify", [7], {});
    assert.equal(utils.findFastMatch(old, 1), undefined);
    assert.equal(utils.findFastMatch(next, 1), item);
    utils.applyLibraryChanges("trash", [7], {});
    assert.equal(utils.findFastMatch(next, 1), undefined);
    utils.applyLibraryChanges("modify", [7], {});
    utils.applyLibraryChanges("redraw", [7], {});
    utils.applyLibraryChanges("restore", [7], {});
    assert.equal(idx.isWarmed(1), true);
    assert.equal(utils.findFastMatch(next, 1), item);
    utils.applyLibraryChanges("delete", [7], { 7: { libraryID: 1 } });
    assert.equal(utils.findFastMatch(next, 1), undefined);
    await utils.warmLibraryIndex(1);
    assert.equal(reads, 1);
    utils.applyLibraryChanges("modify", [8], { 8: { libraryID: 1 } });
    assert.equal(idx.isWarmed(1), false);
  } finally { Object.assign(z, saved); utils.API.requests.dispose(); }
});

test("a mutation during the first preload triggers one new read, with no stale hit", async () => {
  const z = Zotero as any, saved = { DB: z.DB, Items: z.Items };
  const utils = new Utils(), gate = Promise.withResolvers<any[]>();
  const item = makeLibItem({ id: 1, title: "Changed item", doi: "10.5555/current" });
  let reads = 0;
  z.DB = { queryAsync: async () => ++reads === 1 ? gate.promise : [{ itemID: 1, doi: "10.5555/current" }] };
  z.Items = { get: () => item };
  try {
    const job = utils.warmLibraryIndex(1);
    utils.applyLibraryChanges("modify", [1], {});
    gate.resolve([{ itemID: 1, doi: "10.5555/stale" }]);
    await job;
    assert.equal(reads, 2);
    assert.equal(utils.findFastMatch({ identifiers: { DOI: "10.5555/current" } } as any, 1), item);
    assert.equal(utils.findFastMatch({ identifiers: { DOI: "10.5555/stale" } } as any, 1), undefined);
  } finally { Object.assign(z, saved); utils.API.requests.dispose(); }
});

test("cleared warmups cannot revive old keys and failed reads remain retryable", async () => {
  const z = Zotero as any, saved = { DB: z.DB, Items: z.Items };
  const idx = new LibraryMatchIndex(), gate = Promise.withResolvers<any[]>();
  const doi = "10.5555/pending", ref = { identifiers: { DOI: doi } } as any;
  let calls = 0;
  z.DB = { queryAsync: () => gate.promise };
  z.Items = { get: () => undefined, getAsync: async () => {
    if (!calls++) throw new Error("temporary read failure");
    return [makeLibItem({ id: 31, doi, title: "Recovered record" })];
  } };
  try {
    const pending = idx.warmLibrary(1);
    idx.clear();
    gate.resolve([{itemID:31, doi}]);
    await pending;
    assert.equal(idx.isWarmed(1), false);
    await idx.warmLibrary(1);
    assert.equal(await idx.resolveFastMatch(ref,1), undefined);
    assert.equal((await idx.resolveFastMatch(ref,1))?.id, 31);
  } finally { Object.assign(z, saved); }
});

test("index preserves sibling DOIs, moves changed keys and rejects cross-library hints", async () => {
  const idx = new LibraryMatchIndex();
  const doi = "10.5555/duplicate", ref = { identifiers: { DOI: doi } } as any;
  const item = makeLibItem({id:1, doi, title:"Primary article"});
  const twin = makeLibItem({id:2, doi, title:"Secondary article"});
  idx.recordMatch(item,1);
  idx.recordMatch(twin,1);
  idx.removeItem(1,1);
  assert.equal(idx.findFastMatch(ref,1),twin);
  twin.setField("DOI", "10.5555/updated");
  idx.recordMatch(twin,1);
  assert.equal(idx.findFastMatch(ref,1),undefined);
  const foreign = Object.assign(item, { libraryID:2 });
  idx.recordMatch(foreign,1);
  assert.equal(idx.findFastMatch(ref,1),undefined);
  assert.equal((await idx.matchReferences([{...ref, _item:foreign}],1)).size,0);
});

test("exact DOI batches skip title collisions and late hydration cannot evict replacements", async () => {
  const z = Zotero as any, saved = { DB:z.DB, Items:z.Items };
  const title = "A recurring editorial title", idx = new LibraryMatchIndex();
  const doi = (id: number) => "10.5555/record-" + id;
  const items = Array.from({length:600},(_,i)=>({itemID:i+1,doi:doi(i+1),title}));
  const refs = items.slice(0,25).map(p=>({title,identifiers:{DOI:p.doi}})) as ItemBaseInfo[];
  const received: number[] = [];
  z.DB={queryAsync:async()=>items};
  z.Items={get:()=>undefined,getAsync:async(ids:number[])=>{
    received.push(...ids);
    return ids.map(id=>makeLibItem({id, title, doi:doi(id)}));
  }};
  try {
    await idx.warmLibrary(1);
    const found=await idx.matchReferences(refs,1);
    assert.equal(found.size,25);
    assert.equal(received.length,25);
    for(const [i,ref] of refs.entries())assert.equal(found.get(ref)?.id,i+1);
    const gate=Promise.withResolvers<Zotero.Item[]>();
    z.Items.getAsync=()=>gate.promise;
    const pending=idx.matchReferences([{identifiers:{DOI:doi(60)}} as ItemBaseInfo],1);
    const replacement=makeLibItem({id:60,doi:doi(1000),title:"Different title for replacement"});
    idx.recordMatch(replacement,1);
    gate.resolve([]);
    assert.equal((await pending).size,0);
    assert.equal(idx.findFastMatch({identifiers:{DOI:doi(1000)}} as ItemBaseInfo,1),replacement);
  } finally { Object.assign(z,saved); }
});

test("a delayed title read rechecks DOI matches and hints after concurrent edits", async () => {
  const z = Zotero as any, saved = { DB:z.DB, Items:z.Items };
  const doi = "10.5555/parallel", title = "Separate article for secondary hydration";
  const primary = makeLibItem({id:1, doi, title:"Previously indexed article"});
  const later = makeLibItem({id:2, title, date:"2019", creators:[{lastName:"Lin"}]});
  const idx = new LibraryMatchIndex();
  const exact = {identifiers:{DOI:doi}} as ItemBaseInfo;
  const hinted = {...exact, _item:primary};
  const fallback = {title, year:"2019", authors:["Lin"], identifiers:{}} as ItemBaseInfo;
  z.DB = {queryAsync:async()=>[{itemID:2, title}]};
  z.Items = {get:()=>undefined, getAsync:async(ids:number[])=>{
    assert.deepEqual(ids,[2]);
    primary.setField("DOI","10.5555/revised");
    idx.recordMatch(primary,1);
    return [later];
  }};
  try {
    idx.recordMatch(primary,1);
    await idx.warmLibrary(1);
    const found = await idx.matchReferences([exact,hinted,fallback],1);
    assert.equal(found.has(exact),false);
    assert.equal(found.has(hinted),false);
    assert.equal(found.get(fallback),later);
  } finally { Object.assign(z,saved); }
});

test("legacy warm-up preserves newer edits and ignores items moved to trash", async () => {
  const z = Zotero as any, saved = { DB:z.DB, Items:z.Items };
  const idx = new LibraryMatchIndex();
  const old = makeLibItem({id:8, title:"Original record", doi:"10.5555/earlier"});
  const current = makeLibItem({id:8, title:"Edited record", doi:"10.5555/current"});
  const ref = {identifiers:{DOI:"10.5555/current"}} as ItemBaseInfo;
  z.DB = {queryAsync:async()=>[{itemID:8}]};
  z.Items = {get:()=>undefined, getAsync:async()=>{
    idx.recordMatch(current,1);
    return [old];
  }};
  try {
    await idx.warmLibrary(1);
    assert.equal(idx.findFastMatch(ref,1),current);
    assert.equal(idx.findFastMatch({identifiers:{DOI:"10.5555/earlier"}} as ItemBaseInfo,1),undefined);
    Object.assign(current,{inTrash:true});
    assert.equal(idx.findFastMatch(ref,1),undefined);
  } finally { Object.assign(z,saved); }
});

test("LibraryMatchIndex rejects conflicting DOIs even when titles are identical", () => {
  const idx = new LibraryMatchIndex();
  const existing = makeLibItem({
    id: 10,
    title: "Attention Is All You Need",
    doi: "10.5555/original-paper",
    date: "2017",
    creators: [{ lastName: "Vaswani" }],
  });
  idx.recordMatch(existing, 1);

  const match = idx.findFastMatch({
    title: "Attention Is All You Need",
    authors: ["Vaswani"],
    year: "2017",
    identifiers: { DOI: "10.5555/different-paper" },
  } as any, 1);
  assert.equal(match, undefined);
});

test("LibraryMatchIndex indexes Extra DOI and enforces year/author evidence when DOI is one-sided", () => {
  const idx = new LibraryMatchIndex();
  const withExtraDOI = makeLibItem({
    id: 11,
    title: "A Survey on Deep Transfer Learning",
    extra: "arXiv:1808.01974\nDOI: 10.1007/extra-doi-1",
    date: "2018",
    creators: [{ lastName: "Tan" }],
  });
  const doiLess = makeLibItem({
    id: 12,
    title: "Structured Neural Reasoning Across Graphs",
    date: "2020",
    creators: [{ lastName: "Smith" }],
  });
  idx.recordMatch(withExtraDOI, 1);
  idx.recordMatch(doiLess, 1);

  assert.equal(getItemDOI(withExtraDOI), "10.1007/extra-doi-1");
  assert.equal(
    idx.findFastMatch({ title: "Completely Unrelated Title", identifiers: { DOI: "10.1007/extra-doi-1" } } as any, 1),
    withExtraDOI
  );
  // One-sided DOI with conflicting year rejects
  assert.equal(
    idx.findFastMatch({
      title: "Structured Neural Reasoning Across Graphs",
      authors: ["Smith"],
      year: "2014",
      identifiers: { DOI: "10.1234/new-doi" },
    } as any, 1),
    undefined
  );
  // One-sided DOI without year or author evidence rejects
  assert.equal(
    idx.findFastMatch({
      title: "Structured Neural Reasoning Across Graphs",
      authors: [],
      identifiers: { DOI: "10.1234/new-doi" },
    } as any, 1),
    undefined
  );
  // One-sided DOI with matching author + year accepts
  assert.equal(
    idx.findFastMatch({
      title: "Structured Neural Reasoning Across Graphs",
      authors: ["Smith"],
      year: "2020",
      identifiers: { DOI: "10.1234/new-doi" },
    } as any, 1),
    doiLess
  );
});

test("applyItemDOI stores DOI in Extra when item type does not support DOI field", () => {
  const savedItemFields = Zotero.ItemFields;
  Zotero.ItemFields = {
    getID: (f: string) => f,
    isValidForType: (f: string, typeID: number) => !(f === "DOI" && typeID === 99),
  } as any;
  try {
    const item = makeLibItem({ id: 20, title: "Book Chapter", extra: "Pages: 12-30", itemTypeID: 99 });
    applyItemDOI(item, "https://doi.org/10.1000/CHAPTER.ONE");
    assert.equal(item.getField("DOI"), "");
    assert.equal(getItemDOI(item), "10.1000/chapter.one");
    assert.match(String(item.getField("extra")), /DOI:\s*10\.1000\/chapter\.one/);
  } finally {
    Zotero.ItemFields = savedItemFields;
  }
});

test("Utils.searchLibraryItem queries extra for DOI matches and falls back cleanly", async () => {
  const z: any = Zotero;
  const savedSearch = z.Search;
  const savedItems = z.Items;
  const queries: any[] = [];
  const target = makeLibItem({
    id: 30,
    title: "Extra DOI Target Paper",
    extra: "DOI: 10.5555/in-extra",
    date: "2022",
    creators: [{ lastName: "Lee" }],
  });
  z.Search = class {
    libraryID = 1;
    conditions: any[] = [];
    addCondition(field: string, op: string, val: string) {
      this.conditions.push({ field, op, val });
    }
    async search() {
      queries.push([...this.conditions]);
      return [30];
    }
  };
  z.Items = {
    getAsync: async (ids: number[]) => ids.map(id => (id === 30 ? target : undefined)).filter(Boolean),
  };
  try {
    const utils = new Utils();
    const matched = await utils.searchLibraryItem({
      title: "Extra DOI Target Paper",
      authors: ["Lee"],
      year: "2022",
      identifiers: { DOI: "10.5555/in-extra" },
    } as any, 1);
    assert.equal(matched, target);
    assert.ok(queries[0].some((c: any) => c.field === "extra" && c.op === "contains" && c.val === "10.5555/in-extra"));
  } finally {
    z.Search = savedSearch;
    z.Items = savedItems;
  }
});

test("BatchImporter backfills missing DOI on reused item and falls back to Extra on unsupported itemType", async () => {
  const z: any = Zotero;
  const tool: any = ztoolkit;
  const saved = Object.fromEntries(["Libraries", "DB", "Translate", "Item", "ItemTypes", "ItemFields", "Collections", "Collection", "getMainWindow", "Items", "Search"].map(k => [k, z[k]]));
  const oldUtils = (BatchImporter as any)._utils;
  const oldProgress = tool.ProgressWindow;
  tool.ProgressWindow = class {
    createLine() { return this; }
    show() { return this; }
    changeLine() {}
    changeHeadline() {}
    startCloseTimer() {}
  };
  let ids = 500;
  const createdItems: any[] = [];
  class MockItem {
    id = 0;
    key = "";
    libraryID = 1;
    itemTypeID = 1;
    fields: Record<string, any> = {};
    collections: number[] = [];
    creators: any[] = [];
    relatedItems: string[] = [];
    constructor(public itemType = "journalArticle") {
      this.itemTypeID = itemType === "book" ? 2 : 1;
    }
    isRegularItem() { return true; }
    getField(f: string) { return this.fields[f] || ""; }
    setField(f: string, v: any) { this.fields[f] = v; }
    getCollections() { return [...this.collections]; }
    addToCollection(id: number) { this.collections.push(id); }
    getAttachments() { return []; }
    getCreators() { return this.creators; }
    setCreators(v: any[]) { this.creators = v; }
    addRelatedItem(item: any) { this.relatedItems.push(item.key); }
    async save() {
      if (!this.id) { this.id = ++ids; this.key = "K" + this.id; createdItems.push(this); }
      return this.id;
    }
  }
  const existingItem = new MockItem("journalArticle");
  existingItem.id = 200;
  existingItem.key = "EX200";
  existingItem.fields = { title: "Existing Paper Without DOI", date: "2021" };
  existingItem.creators = [{ lastName: "Chen" }];

  const parent = new MockItem("journalArticle");
  parent.id = 1;
  parent.key = "PARENT";
  parent.collections = [7];

  let nextTranslateRows: any[] = [];
  z.Item = MockItem;
  z.ItemTypes = { getID: (t: string) => (t === "book" ? 2 : 1) };
  z.ItemFields = {
    getID: (f: string) => f,
    isValidForType: (f: string, typeID: number) => !(f === "DOI" && typeID === 2),
  };
  z.Libraries = { get: () => ({ editable: true, filesEditable: true }) };
  z.DB = { executeTransaction: (fn: any) => fn() };
  z.Collections = { getAsync: async (id: number) => ({ id, libraryID: 1 }) };
  z.Collection = class { libraryID = 1; id = 42; async save() {} };
  z.Items = { getAsync: async (req: number | number[]) => Array.isArray(req) ? [existingItem] : existingItem };
  z.Search = class { libraryID = 1; addCondition() {} async search() { return []; } };
  z.getMainWindow = () => ({ IOUtils: { exists: async () => false, writeJSON: async () => {} } });
  z.Translate = {
    Search: class {
      setIdentifier() {}
      async getTranslators() { return ["mock"]; }
      setTranslator() {}
      async translate() { return nextTranslateRows; }
    },
  };
  BatchImporter.setUtils({
    clearLibraryItemCache() {},
    splitCreator: (name: string) => ({ name }),
    searchLibraryItem: async (ref: any) => {
      if (ref.title === existingItem.getField("title")) return existingItem;
      return undefined;
    },
  } as any);

  try {
    // 1. Existing DOI-less item receives DOI backfill
    nextTranslateRows = [{ title: "Existing Paper Without DOI", DOI: "10.1111/backfill", itemType: "journalArticle" }];
    const r1 = await BatchImporter.importAll(parent as any, [{
      title: "Existing Paper Without DOI",
      authors: ["Chen"],
      year: "2021",
      identifiers: { DOI: "10.1111/backfill" },
    } as any], { downloadOA: false, createSubCollection: false, createManifestNote: false });
    assert.equal(r1.existingCount, 1);
    assert.equal(CitationVerifier.normalizeDOI(existingItem.getField("DOI")), "10.1111/backfill");

    // 2. Unsupported itemType (book, typeID 2) stores DOI in Extra instead of silently dropping it
    nextTranslateRows = [{ title: "Monograph Without DOI Field", itemType: "book", DOI: "10.2222/book-doi" }];
    const r2 = await BatchImporter.importAll(parent as any, [{
      title: "Monograph Without DOI Field",
      type: "book",
      authors: ["Ada Lovelace"],
      year: "2024",
      identifiers: { DOI: "10.2222/book-doi" },
    } as any], { downloadOA: false, createSubCollection: false, createManifestNote: false });
    assert.equal(r2.importedCount, 1);
    assert.equal(createdItems.length, 1);
    assert.equal(createdItems[0].getField("DOI"), "");
    assert.equal(getItemDOI(createdItems[0]), "10.2222/book-doi");
  } finally {
    Object.assign(z, saved);
    tool.ProgressWindow = oldProgress;
    (BatchImporter as any)._utils = oldUtils;
  }
});

test("LibraryMatchIndex.warmLibrary uses lightweight SQL and hydrates matched items on demand", async () => {
  const z: any = Zotero;
  const savedDB = z.DB;
  const savedItems = z.Items;
  const getAsyncCalls: number[][] = [];
  const item101 = makeLibItem({ id: 101, title: "Lightweight SQL Paper One", doi: "10.1000/sql-101", date: "2024", creators: [{ lastName: "Lin" }] });
  const item102 = makeLibItem({ id: 102, title: "Unmatched Library Entry Two", extra: "DOI: 10.1000/sql-102", date: "2023" });

  z.DB = {
    queryAsync: async () => [
      { itemID: 101, doi: "10.1000/sql-101", extra: "", title: "Lightweight SQL Paper One" },
      { itemID: 102, doi: "", extra: "DOI: 10.1000/sql-102", title: "Unmatched Library Entry Two" },
    ],
  };
  z.Items = {
    get: () => undefined,
    getAsync: async (ids: number[]) => {
      getAsyncCalls.push([...ids]);
      return ids.map((id) => (id === 101 ? item101 : id === 102 ? item102 : undefined)).filter(Boolean);
    },
  };

  try {
    const idx = new LibraryMatchIndex();
    await idx.warmLibrary(1);
    assert.equal(idx.isWarmed(1), true);
    assert.equal(getAsyncCalls.length, 0);

    const refHit: any = { title: "Lightweight SQL Paper One", identifiers: { DOI: "10.1000/sql-101" } };
    const refMiss: any = { title: "Completely Absent Reference", identifiers: { DOI: "10.9999/none" } };
    const matched = await idx.matchReferences([refHit, refMiss], 1);
    assert.equal(matched.get(refHit), item101);
    assert.equal(matched.get(refMiss), undefined);
    assert.deepEqual(getAsyncCalls, [[101]]);
  } finally {
    z.DB = savedDB;
    z.Items = savedItems;
  }
});
