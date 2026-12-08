import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import BatchImporter from "../src/modules/batchImporter";
import { executeCardSettingsAction } from "../src/modules/cardSettingsActions";

test("rapid batch IDs cannot collide in the same second",()=>{
  const ids=Array.from({length:1000},()=>BatchImporter.generateBatchId());
  assert.equal(new Set(ids).size,1000);
  assert.match(ids[0],/^refnexus_batch_\d{8}_\d{6}_\d{3}_\d+$/);
});

test("manifest note escapes imported titles and authors",()=>{
  const parent:any={getField:()=>'<img src=x onerror=bad()> & Parent'};
  const html=(BatchImporter as any).manifestHTML(parent,[{title:'<script>bad()</script>',authors:['A & B'],identifiers:{},year:'2024'}],'batch');
  assert.ok(!html.includes('<script>') && !html.includes('<img'));
  assert.ok(html.includes('&lt;script&gt;') && html.includes('A &amp; B'));
});

function journalEnvironment(){
 const z:any=Zotero,window=z.getMainWindow,db=z.DB;
 z.getMainWindow=()=>({IOUtils:{exists:async()=>false}});z.DB={executeTransaction:async(fn:any)=>fn()};
 return ()=>{z.getMainWindow=window;z.DB=db;};
}
test("legacy rollback retains creations without a user-edit baseline and keeps unrelated markers",async()=>{
  const restoreJournal=journalEnvironment();
  const z:any=Zotero,originalItems=z.Items,originalLibraries=z.Libraries;
  const id='ref_batch_20260929_120000';let trashed:number[]=[];
  const item=(itemID:number,libraryID:number,extra:string)=>({id:itemID,libraryID,deleted:false,isRegularItem:()=>true,getField:()=>extra});
  z.Libraries={get:()=>({editable:true})};
  z.Items={getAsync:async()=>[item(101,1,`import_batch: ${id}`),item(102,1,`import_batch: ${id}_other`),item(103,2,`import_batch: ${id}`),item(999,1,`import_batch: ${id}`)],trashTx:async(ids:number[])=>trashed=ids};
  let extra=`ref_batch_parent: ${id}\nkeep this user text\nResearch note: ${id}`;
  const parent:any={id:999,libraryID:1,getField:()=>extra,setField:(_:string,value:string)=>extra=value,save:async()=>{},saveTx:async()=>{}};
  try {
    assert.equal(await BatchImporter.rollbackBatch(parent,id),0);assert.deepEqual(trashed,[]);assert.deepEqual(BatchImporter.lastRollback.retainedIDs,[101]);assert.equal(extra,`keep this user text\nResearch note: ${id}`);
    trashed=[];assert.equal(await BatchImporter.rollbackBatch(parent,id),0);assert.deepEqual(trashed,[]);
  }finally{z.Items=originalItems;z.Libraries=originalLibraries;restoreJournal();}
});

test("rollback refuses a journal belonging to another parent",async()=>{
  const restoreJournal=journalEnvironment();
  const z:any=Zotero,original=z.Libraries;z.Libraries={get:()=>({editable:true})};
  const id='refnexus_batch_test';
  const record={version:1,parentID:123,libraryID:1,createdIDs:[],relations:[],memberships:[],attachments:[]};
  const parent:any={id:999,libraryID:1,getField:()=>`refnexus_batch_parent: ${id}\nrefnexus_record_${id}: ${JSON.stringify(record)}`};
  try{await assert.rejects(BatchImporter.rollbackBatch(parent,id),/ownership/);}finally{z.Libraries=original;restoreJournal();}
});

test("legacy migration preserves a manual Extra edit made while child identities load",async()=>{
 const z:any=Zotero,original={win:z.getMainWindow,Items:z.Items,Search:z.Search,DB:z.DB};
 let file:any,extra="SCI: 是",late=false;
 const record:any={version:2,parentID:501,libraryID:1,createdIDs:[502],relations:[],memberships:[],attachments:[]};
 extra+='\nrefnexus_batch_parent: refnexus_batch_migrate\nrefnexus_record_refnexus_batch_migrate: '+JSON.stringify(record);
 const parent:any={id:501,key:"PARENT01",libraryID:1,getField:()=>extra,setField:(_key:string,value:string)=>extra=value,save:async()=>{}};
 let childExtra='import_batch: refnexus_batch_migrate';const child:any={id:502,key:"CHILD001",libraryID:1,getField:()=>childExtra,setField:(_key:string,value:string)=>childExtra=value,save:async()=>{}};
 z.Search=class{addCondition(){}async search(){return [];}};
 z.Items={getAsync:async(id:any)=>{if(Array.isArray(id))return Promise.all(id.map(i=>z.Items.getAsync(i)));if(id===502){if(!late){late=true;extra+='\nLate manual note';}return child;}return parent;}};
 z.DB={executeTransaction:async(fn:any)=>fn()};z.getMainWindow=()=>({IOUtils:{exists:async()=>Boolean(file),readJSON:async()=>file,writeJSON:async(_p:string,data:any)=>file=JSON.parse(JSON.stringify(data))}});
 try{const journal=(await import('../src/modules/batchJournal')).default;await journal.transaction(()=>(BatchImporter as any).migrateRecords(1,parent));assert.equal(extra,'SCI: 是\nLate manual note');assert.equal(childExtra,'');assert.equal(file.entries.length,1);}
 finally{z.getMainWindow=original.win;z.Items=original.Items;z.Search=original.Search;z.DB=original.DB;}
});


test("per-call rollback results retain ownership across concurrent libraries",async()=>{
 const original=(BatchImporter as any).rollback,previous=BatchImporter.lastRollback;
 try{(BatchImporter as any).rollback=async(parent:any,_batch:string,outcome:any)=>{outcome.retainedIDs=[parent.id];await new Promise(resolve=>setTimeout(resolve,parent.libraryID===1?8:1));BatchImporter.lastRollback={retainedIDs:[999]};return parent.id;};
 const [a,b]=await Promise.all([BatchImporter.rollbackBatchDetailed({id:11,libraryID:1} as any,"a"),BatchImporter.rollbackBatchDetailed({id:22,libraryID:2} as any,"b")]);
 assert.deepEqual(a,{removed:11,retainedIDs:[11]});assert.deepEqual(b,{removed:22,retainedIDs:[22]});
 }finally{(BatchImporter as any).rollback=original;BatchImporter.lastRollback=previous;}
});

test("BatchImporter pre-resolves metadata concurrently before serial write transactions and respects allowMetadataWithoutDOI pref", async () => {
  const z: any = Zotero;
  const tool: any = (globalThis as any).ztoolkit;
  const savedTranslate = z.Translate;
  const savedItems = z.Items;
  const savedItem = z.Item;
  const savedLibraries = z.Libraries;
  const savedDB = z.DB;
  const savedSearch = z.Search;
  const savedItemTypes = z.ItemTypes;
  const savedItemFields = z.ItemFields;
  const savedGetMainWindow = z.getMainWindow;
  const savedPrefsGet = z.Prefs.get;
  const savedProgress = tool.ProgressWindow;
  let inflight = 0;
  let maxInflight = 0;

  tool.ProgressWindow = class {
    createLine() { return this; }
    show() { return this; }
    changeLine() {}
    changeHeadline() {}
    startCloseTimer() {}
  };
  z.Libraries = { get: () => ({ editable: true, filesEditable: true }) };
  z.DB = { executeTransaction: async (fn: any) => fn() };
  z.Search = class { addCondition() {} async search() { return []; } };
  z.ItemTypes = { getID: () => 1 };
  z.ItemFields = { getID: (f: string) => f, isValidForType: () => true };
  z.getMainWindow = () => ({ IOUtils: { exists: async () => false, readJSON: async () => undefined, writeJSON: async () => {} } });

  z.Translate = {
    Search: class {
      doi = "";
      setIdentifier(id: any) { this.doi = id.DOI; }
      async getTranslators() { return ["mock"]; }
      setTranslator() {}
      async translate() {
        inflight++;
        maxInflight = Math.max(maxInflight, inflight);
        await new Promise((r) => setTimeout(r, 15));
        inflight--;
        return [{ title: `Paper ${this.doi}`, DOI: this.doi, itemType: "journalArticle" }];
      }
    },
  };
  const parent: any = {
    id: 1, libraryID: 1, deleted: false, relatedItems: [],
    isRegularItem: () => true, isEditable: () => true,
    getField: () => "Parent", getCollections: () => [],
    addRelatedItem: () => {}, save: async () => {},
  };
  z.Items = { get: () => parent, getAsync: async () => [] };
  z.Item = class {
    id = Math.floor(Math.random() * 10000) + 10;
    key = `K${this.id}`;
    libraryID = 1; itemTypeID = 1; deleted = false; relatedItems: string[] = [];
    fields: Record<string, string> = {};
    isRegularItem() { return true; }
    getField(f: string) { return this.fields[f] || ""; }
    setField(f: string, v: string) { this.fields[f] = v; }
    setCreators() {}
    getCollections() { return []; }
    addToCollection() {}
    addRelatedItem() {}
    async save() {}
  };

  try {
    const refs = [1, 2, 3, 4].map((i) => ({
      title: `Concurrent Paper ${i}`,
      authors: ["Lin"],
      year: "2024",
      identifiers: { DOI: `10.1000/c-${i}` },
    }));
    const res = await BatchImporter.importAll(parent, refs as any, {
      downloadOA: false,
      createSubCollection: false,
      createManifestNote: false,
    });
    assert.equal(res.importedCount, 4);
    assert.ok(maxInflight > 1 && maxInflight <= 3, `expected bounded pre-resolve concurrency 2..3, got ${maxInflight}`);

    let capturedOpts: any;
    z.Prefs.get = (k: string) => (k.endsWith(".import.allowMetadataWithoutDOI") ? true : savedPrefsGet?.(k));
    await executeCardSettingsAction("import-all", {
      disposed: false,
      body: { isConnected: true, getAttribute: () => "1", ownerDocument: { defaultView: {} } } as any,
      parent,
      refs: [{ title: "No DOI Paper", year: "2024" }] as any,
      subset: [{ title: "No DOI Paper", year: "2024" }] as any,
      selectedCount: 1,
      views: { utils: { importCollections: () => [] } } as any,
      batchResults: {
        run: async (_p: any, _r: any, opts: any) => {
          capturedOpts = opts;
          return { importedCount: 1, existingCount: 0, failedCount: 0, failures: [] };
        },
      } as any,
      invalidateLibraryMatches: () => {},
      label: () => ({ textContent: "" } as any),
      open: () => {},
    });
    assert.equal(capturedOpts?.allowMetadataWithoutDOI, true);
  } finally {
    z.Translate = savedTranslate;
    z.Items = savedItems;
    z.Item = savedItem;
    z.Libraries = savedLibraries;
    z.DB = savedDB;
    z.Search = savedSearch;
    z.ItemTypes = savedItemTypes;
    z.ItemFields = savedItemFields;
    z.getMainWindow = savedGetMainWindow;
    z.Prefs.get = savedPrefsGet;
    tool.ProgressWindow = savedProgress;
  }
});

test("BatchResults renders stat pills, retry, filter-unimported, and dismiss controls", async () => {
  const { default: BatchResults } = await import("../src/modules/batchResults");
  const listeners = new Map<string, Array<() => void>>();
  const makeEl = (tag: string): any => {
    const children: any[] = [];
    const classes = new Set<string>();
    const el: any = {
      tagName: tag.toUpperCase(),
      children,
      dataset: {},
      style: {},
      hidden: false,
      disabled: false,
      classList: {
        add: (...c: string[]) => c.forEach((x) => classes.add(x)),
        remove: (...c: string[]) => c.forEach((x) => classes.delete(x)),
        toggle: (c: string, force?: boolean) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : force ? classes.add(c) : classes.delete(c)),
      },
      set className(v: string) { classes.clear(); v.split(/\s+/).filter(Boolean).forEach((x) => classes.add(x)); },
      get className() { return [...classes].join(" "); },
      setAttribute: (k: string, v: string) => { el[`attr_${k}`] = v; },
      removeAttribute: (k: string) => { delete el[`attr_${k}`]; },
      append: (...nodes: any[]) => children.push(...nodes),
      before: () => {},
      remove: () => { el.removed = true; },
      focus: () => {},
      querySelector: (sel: string): any => {
        if (sel.startsWith("[data-batch-action=")) {
          const act = sel.match(/="([^"]+)"/)?.[1];
          const find = (n: any): any => n?.dataset?.batchAction === act ? n : (n?.children || []).map(find).find(Boolean);
          return find(el);
        }
        return null;
      },
      addEventListener: (ev: string, fn: () => void) => {
        const arr = listeners.get(`${tag}:${ev}`) || [];
        arr.push(fn);
        listeners.set(`${tag}:${ev}`, arr);
      },
    };
    return el;
  };
  let filterApplied = "";
  let importCalls = 0;
  const doc = { createElement: makeEl } as any;
  const body: any = {
    ownerDocument: doc,
    isConnected: true,
    getAttribute: (k: string) => (k === "data-refflow-item-id" ? "42" : null),
    querySelector: () => null,
    _cards: {
      setFilterMode: (m: string) => { filterApplied = m; },
      invalidateLibraryMatches: () => {},
    },
  };
  const grid: any = { before: () => {} };
  const views: any = {
    utils: { copyText: () => {} },
    importReferences: async (_p: any, refs: any[]) => {
      importCalls++;
      return importCalls === 1
        ? {
            importedCount: 1,
            existingCount: 1,
            failedCount: 1,
            cancelled: false,
            failures: [{ index: 0, title: refs[0].title, doi: "10.1000/fail", code: "timeout", reason: "timeout" }],
          }
        : { importedCount: 1, existingCount: 0, failedCount: 0, cancelled: false, failures: [] };
    },
  };
  const br = new BatchResults(views, body, grid);
  const res = await br.run({ id: 42, deleted: false } as any, [{ title: "Fail Paper", identifiers: { DOI: "10.1000/fail" }, authors: [] } as any], {});
  assert.equal(res.failedCount, 1);
  const panel = (br as any).panel;
  assert.ok(panel.className.includes("is-has-failures"));
  const filterBtn = panel.querySelector('[data-batch-action="filter-unimported"]');
  assert.ok(filterBtn);
  const retryBtn = panel.querySelector('[data-batch-action="retry"]');
  assert.ok(retryBtn);
  const dismissBtn = panel.querySelector('[data-batch-action="dismiss"]');
  assert.ok(dismissBtn);
  filterBtn.addEventListener = () => {};
  const clickHandlers = listeners.get("button:click") || [];
  for (const fn of clickHandlers) fn();
  assert.equal(filterApplied, "unimported");
});
