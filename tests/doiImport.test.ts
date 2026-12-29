import './setup';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import BatchImporter from '../src/modules/batchImporter';
import Views from '../src/modules/views';
import ReferenceCards from '../src/modules/referenceCards';
import Utils from '../src/modules/utils';
import CitationVerifier from '../src/modules/verifier';

const row=(doi?:string)=>({title:'Provider short title',authors:[],identifiers:doi?{DOI:doi}:{}} as any);
async function fixture(run:(ctx:any)=>Promise<void>){
 const z:any=Zotero,tool:any=ztoolkit;
 const saved=Object.fromEntries(['Libraries','DB','Translate','Item','ItemTypes','ItemFields','Collections','Collection','Attachments','getMainWindow','Items','Search'].map(k=>[k,z[k]]));
 const oldProgress=tool.ProgressWindow,oldUtils=(BatchImporter as any)._utils;
 let ids=100,lookups=0,writes=0,collectionCreates=0;const items:any[]=[];let translate:any=async()=>[{DOI:'10.1234/one',title:'Native full title',creators:[{creatorType:'author',lastName:'Native'}]}];
 class Item {id=0;key='';libraryID=1;itemTypeID=1;fields:any={};relatedItems:string[]=[];collections:number[]=[];creators:any[]=[];
 constructor(public itemType='journalArticle'){} getField(f:string){return this.fields[f]||'';}setField(f:string,v:any){this.fields[f]=v;}
 getCollections(){return [...this.collections];} addToCollection(id:number){this.collections.push(id);}isRegularItem(){return true;}
 getAttachments(){return [];}getCreators(){return this.creators;}setCreators(v:any){this.creators=v;}addRelatedItem(item:any){this.relatedItems.push(item.key);}
 async save(){writes++;if(!this.id){this.id=++ids;this.key='K'+this.id;items.push(this);}return this.id;}
 }
 let journal:any;
 z.getMainWindow=()=>({IOUtils:{exists:async()=>journal!==undefined,readJSON:async()=>JSON.parse(JSON.stringify(journal)),writeJSON:async(_path:string,data:any)=>{journal=JSON.parse(JSON.stringify(data));}}});
 z.Search=class{libraryID=1;addCondition(){}async search(){return [];}};
 z.Items={getAsync:async(ids:number|number[])=>Array.isArray(ids)?ids.map(id=>id===1?parent:items.find(item=>item.id===id)).filter(Boolean):ids===1?parent:items.find(item=>item.id===ids)};
 const parent=new Item();parent.id=1;parent.key='PARENT';parent.fields.title='Parent';parent.collections=[8];
 z.Item=Item;z.ItemTypes={getID:()=>1};z.ItemFields={getID:(f:string)=>f,isValidForType:()=>true};
 z.Libraries={get:()=>({editable:true,filesEditable:true})};z.DB={executeTransaction:(fn:any)=>fn()};
 z.Collections={getAsync:async(id:number)=>({id,libraryID:1})};z.Collection=class{libraryID=1;id=42;async save(){collectionCreates++;}};
 z.Translate={Search:class{setIdentifier(value:any){assert.equal(value.DOI,'10.1234/one');lookups++;}async getTranslators(){return ['fixture'];}setTranslator(){}async translate(opts:any){assert.equal(opts.libraryID,false);assert.equal(opts.saveAttachments,false);return translate();}}};
 const progress:any[]=[];
 tool.ProgressWindow=class{createLine(){return this;}show(){return this;}changeLine(value:any){progress.push(value);}changeHeadline(){}startCloseTimer(){}};
 BatchImporter.setUtils({clearLibraryItemCache(){},searchLibraryItem:async(ref:any)=>items.find(i=>ref.identifiers.DOI?CitationVerifier.normalizeDOI(i.getField('DOI'))===CitationVerifier.normalizeDOI(ref.identifiers.DOI):i.getField('title')===ref.title),splitCreator:(name:string)=>({name})} as any);
 try{await run({parent,items,z,progress,counts:()=>({lookups,writes,collectionCreates}),setTranslate:(fn:any)=>translate=fn});}
 finally{Object.assign(z,saved);tool.ProgressWindow=oldProgress;(BatchImporter as any)._utils=oldUtils;}
}
const opts={downloadOA:false,createSubCollection:false,createManifestNote:false};
for (const intervention of ["none", "new title", "new note", "permission revoked"] as const) {
  test("rollback rechecks live state after relation saves: " + intervention, async () => fixture(async c => {
    const result = await BatchImporter.importAll(c.parent, [row("10.1234/one")], opts);
    assert.equal(result.importedCount, 1);
    const child = c.items[0];
    const trash: number[] = [], notes: number[] = [];
    c.z.Items.trash = async (ids: number[]) => trash.push(...ids);
    c.z.Items.get = (id: number) => id === 1 ? c.parent : c.items.find((i: any) => i.id === id);
    for (const item of [c.parent, child]) {
      item.isNote = () => false;
      item.getNotes = () => notes;
      item.removeRelatedItem = (other: any) => { item.relatedItems = item.relatedItems.filter((key: string) => key !== other.key); };
    }
    child.save = async () => {
      if (intervention === "new title") child.setField("title", "Revised by collaborator");
      if (intervention === "new note") notes.push(802);
      if (intervention === "permission revoked") c.z.Libraries.get = () => ({ editable: false });
    };
    const rollback = BatchImporter.rollbackBatchDetailed(c.parent, result.batchId);
    if (intervention === "permission revoked") {
      await assert.rejects(rollback, /editable|read-only/);
    } else {
      const changes = await rollback;
      assert.deepEqual(changes, intervention === "none" ? { removed: 1, retainedIDs: [] } : { removed: 0, retainedIDs: [child.id] });
    }
    assert.deepEqual(trash, intervention === "none" ? [child.id] : []);
  }));
}

test("a second editor revoking write access after a child save prevents all subsequent saves", async () => fixture(async c => {
  let attempts = 0, allowed = true;
  const save = c.z.Item.prototype.save;
  c.z.Libraries.get = () => ({ editable: allowed });
  c.z.Item.prototype.save = async function () {
    attempts++;
    const id = await save.call(this);
    allowed = false;
    return id;
  };
  const result = await BatchImporter.importAll(c.parent, [row("10.1234/one")], opts);
  assert.equal(result.failedCount, 1);
  assert.equal(attempts, 1);
}));
test('a trashed origin cannot start an online import',async()=>fixture(async c=>{
 c.parent.inTrash=true;
 await assert.rejects(BatchImporter.importAll(c.parent,[row('10.1234/one')],opts),/editable/);
 assert.equal(c.counts().lookups,0);
 assert.equal(c.counts().writes,0);
}));
test('revoking item access during translation prevents collection and item writes',async()=>fixture(async c=>{
 c.setTranslate(async()=>{c.parent.isEditable=()=>false;return [{DOI:'10.1234/one',title:'Not saved'}];});
 const result=await BatchImporter.importAll(c.parent,[row('10.1234/one')],{...opts,createSubCollection:true});
 assert.equal(result.failedCount,1);
 assert.equal(c.counts().writes,0);
 assert.equal(c.counts().collectionCreates,0);
}));
test('a file permission change before the OA phase stops downloads without losing the import',async()=>fixture(async c=>{
 let calls=0;
 c.z.Libraries.get=()=>({editable:true,filesEditable:c.items.length===0});
 c.z.Attachments={importFromURL:async()=>{calls++;return undefined;}};
 const result=await BatchImporter.importAll(c.parent,[{...row('10.1234/one'),oaUrl:'https://oa.test/paper.pdf'}],{...opts,downloadOA:true});
 assert.equal(result.importedCount,1);
 assert.equal(result.downloadFailedCount,1);
 assert.equal(calls,0);
}));
test('OA URLs with embedded login details are never passed to the attachment service',async()=>fixture(async c=>{
 let calls=0;
 c.z.Attachments={importFromURL:async()=>{calls++;return undefined;}};
 const result=await BatchImporter.importAll(c.parent,[{...row('10.1234/one'),oaUrl:'https://user:pass@oa.test/paper.pdf'}],{...opts,downloadOA:true});
 assert.equal(result.importedCount,1);
 assert.equal(result.downloadFailedCount,1);
 assert.equal(calls,0);
}));
test('shared jobs update matching callers only when another caller changes its DOI mid-flight',async()=>fixture(async c=>{
 const views:any=Object.create(Views.prototype);
 Object.assign(views,{disposed:false,panes:new Set(),importJobs:new Map()});
 (BatchImporter as any)._utils.API={resolveWork:async()=>({doi:'10.1234/one'})};
 let release:any;
 c.setTranslate(()=>new Promise(resolve=>release=resolve));
 const changed=row(),stable=row();
 const one=views.importReferences(c.parent,[changed],{...opts,resolveMissingDOI:true});
 const two=views.importReferences(c.parent,[stable],{...opts,resolveMissingDOI:true});
 while(!release)await new Promise(resolve=>setTimeout(resolve,0));
 changed.identifiers.DOI='10.1234/changed';
 release([{DOI:'10.1234/one',title:'Stable result'}]);
 const [first,second]=await Promise.all([one,two]);
 assert.equal(first.batchId,second.batchId);
 assert.equal(c.counts().lookups,1);
 assert.equal(changed._item,undefined);
 assert.equal(changed.identifiers.DOI,'10.1234/changed');
 assert.equal(stable._item,c.items[0]);
 assert.equal(stable.identifiers.DOI,'10.1234/one');
}));
test('cold batches check local matches before sending titles or requesting native metadata',async()=>fixture(async c=>{
 const existing=new c.z.Item();
 existing.setField('DOI','10.1234/one');
 existing.setField('title','Provider short title');
 await existing.save();
 let titleRequests=0;
 (BatchImporter as any)._utils.API={resolveWork:async()=>{titleRequests++;return {doi:'10.1234/one'};}};
 const refs=[row(),row('10.1234/one')];
 const result=await BatchImporter.importAll(c.parent,refs,{...opts,resolveMissingDOI:true});
 assert.equal(result.existingCount,2);
 assert.equal(titleRequests,0);
 assert.equal(c.counts().lookups,0);
 assert.ok(refs.every(r=>r._item===existing));
}));
test('resolved aliases and a known DOI share native metadata and preserve row identity',async()=>fixture(async c=>{
 let titleRequests=0;
 (BatchImporter as any)._utils.API={resolveWork:async()=>{titleRequests++;return {doi:'https://doi.org/10.1234/ONE'};}};
 const refs=[row(),row(),row('10.1234/one')];
 const result=await BatchImporter.importAll(c.parent,refs,{...opts,resolveMissingDOI:true});
 assert.equal(titleRequests,1);
 assert.equal(c.counts().lookups,1);
 assert.equal(result.importedCount,1);
 assert.equal(result.existingCount,2);
 assert.ok(refs.every(r=>r.identifiers.DOI==='10.1234/one'&&r._item===c.items[0]));
}));
test('a DOI discovered from a title is checked locally again before any translation',async()=>fixture(async c=>{
 const existing=new c.z.Item();
 existing.setField('DOI','10.1234/one');
 existing.setField('title','Different local title');
 await existing.save();
 (BatchImporter as any)._utils.API={resolveWork:async()=>({doi:'10.1234/one'})};
 const refs=[row()];
 const result=await BatchImporter.importAll(c.parent,refs,{...opts,resolveMissingDOI:true});
 assert.equal(result.existingCount,1);
 assert.equal(refs[0]._item,existing);
 assert.equal(c.counts().lookups,0);
}));
test('resolved DOI failures are shared once without silently retrying or writing',async()=>fixture(async c=>{
 (BatchImporter as any)._utils.API={resolveWork:async()=>({doi:'10.1234/one'})};
 c.setTranslate(async()=>[]);
 const refs=[row(),row()];
 const result=await BatchImporter.importAll(c.parent,refs,{...opts,resolveMissingDOI:true});
 assert.equal(result.failedCount,2);
 assert.equal(c.counts().lookups,1);
 assert.equal(c.counts().writes,0);
 assert.ok(result.failures.every(f=>f.code==='identity'&&f.doi==='10.1234/one'));
}));
test('cancelling in local lookup starts no external requests or writes',async()=>fixture(async c=>{
 const ctrl=new AbortController();
 const utils=(BatchImporter as any)._utils;
 let titleRequests=0;
 utils.searchLibraryItem=async()=>{ctrl.abort();return undefined;};
 utils.API={resolveWork:async()=>{titleRequests++;return {doi:'10.1234/one'};}};
 const result=await BatchImporter.importAll(c.parent,[row()],{...opts,resolveMissingDOI:true,signal:ctrl.signal});
 assert.equal(result.cancelled,true);
 assert.equal(titleRequests,0);
 assert.equal(c.counts().lookups,0);
 assert.equal(c.counts().writes,0);
}));
test('an OA attempt returning no attachment is reported as a download failure',async()=>fixture(async c=>{
 c.z.Attachments={importFromURL:async()=>undefined};
 const result=await BatchImporter.importAll(c.parent,[{...row('10.1234/one'),oaUrl:'https://oa.test/paper.pdf'}],{...opts,downloadOA:true});
 assert.equal(result.importedCount,1);assert.equal(result.failedCount,0);assert.equal(result.downloadCount,0);assert.equal(result.downloadFailedCount,1);
 assert.equal(c.progress.at(-1).type,'fail');assert.match(c.progress.at(-1).text,/PDF/);
}));
test('a rejected OA download remains visible in the completion summary',async()=>fixture(async c=>{
 c.z.Attachments={importFromURL:async()=>{throw new Error('Controlled PDF failure');}};
 const result=await BatchImporter.importAll(c.parent,[{...row('10.1234/one'),oaUrl:'https://oa.test/paper.pdf'}],{...opts,downloadOA:true});
 assert.equal(result.importedCount,1);assert.equal(result.downloadFailedCount,1);assert.equal(c.progress.at(-1).type,'fail');assert.match(c.progress.at(-1).text,/PDF/);
}));
test('disabled OA fetching does not call the downloader or report an attachment failure',async()=>fixture(async c=>{
 let calls=0;c.z.Attachments={importFromURL:async()=>{calls++;}};
 const result=await BatchImporter.importAll(c.parent,[{...row('10.1234/one'),oaUrl:'https://oa.test/paper.pdf'}],opts);
 assert.equal(calls,0);assert.equal(result.downloadFailedCount,0);assert.equal(c.progress.at(-1).type,'success');
}));
test('actual import chain normalizes DOI, uses native metadata and deduplicates aliases',async()=>fixture(async c=>{
 const refs=[row('https://doi.org/10.1234/ONE'),row('10.1234/one')];const r=await BatchImporter.importAll(c.parent,refs,opts);
 assert.equal(r.importedCount,1);assert.equal(r.existingCount,1);assert.equal(c.counts().lookups,1);assert.equal(c.items[0].getField('title'),'Native full title');assert.equal(refs[0]._item,refs[1]._item);assert.deepEqual(c.items[0].getCollections(),[8]);
}));
test('DOI lookup selects matching metadata beyond the first translator row',async()=>fixture(async c=>{
 c.setTranslate(async()=>[{DOI:'10.1234/wrong',title:'Wrong'}, {DOI:'10.1234/one',title:'Matching native title'}]);
 const result=await BatchImporter.importAll(c.parent,[row('10.1234/one')],opts);
 assert.equal(result.importedCount,1);assert.equal(c.items[0].getField('title'),'Matching native title');
}));
test('external item created during DOI lookup is reused before committing',async()=>fixture(async c=>{
 let release:any;c.setTranslate(()=>new Promise(resolve=>release=resolve));
 const refs=[row('10.1234/one')];const job=BatchImporter.importAll(c.parent,refs,opts);
 while(!release)await new Promise(resolve=>setTimeout(resolve,0));
 const external=new c.z.Item();external.setField('DOI','10.1234/one');external.setField('title','External import');await external.save();
 release([{DOI:'10.1234/one',title:'Native'}]);const result=await job;
 assert.equal(result.importedCount,0);assert.equal(result.existingCount,1);assert.equal(c.items.length,1);assert.equal(refs[0]._item,external);
}));
for(const sub of [true,false])test('invalid collection fails without writing even with subcollection '+sub,async()=>fixture(async c=>{
 c.z.Collections={getAsync:async()=>({id:8,libraryID:2})};
 const result=await BatchImporter.importAll(c.parent,[row('10.1234/one')],{...opts,collections:[8],createSubCollection:sub});
 assert.equal(result.failedCount,1);assert.equal(c.counts().writes,0);assert.equal(c.counts().collectionCreates,0);
}));
for(const [name,value] of [['missing DOI',[{title:'Unproven'}]],['conflict',[{DOI:'10.1234/wrong',title:'Wrong'}]],['empty title',[{DOI:'10.1234/one',title:''}]],['empty result',[]]] as any[]){
 test('DOI import rejects '+name+' without writing a partial provider item or empty journal',async()=>fixture(async c=>{c.setTranslate(async()=>value);const r=await BatchImporter.importAll(c.parent,[row('10.1234/one')],{...opts,createSubCollection:true,createManifestNote:true});assert.equal(r.failedCount,1);assert.equal(r.failures.length,1);assert.equal(c.counts().writes,0);assert.equal(c.counts().collectionCreates,0);}));
}
test('no DOI is an explicit skipped failure without lookup or destination creation',async()=>fixture(async c=>{const r=await BatchImporter.importAll(c.parent,[row()],{...opts,createSubCollection:true});assert.equal(r.failedCount,1);assert.match(r.failures[0].reason,/No DOI/);assert.deepEqual(c.counts(),{lookups:0,writes:0,collectionCreates:0});}));
test('timeout never falls back; late metadata cannot save and retry succeeds',async()=>fixture(async c=>{let release:any;c.setTranslate(()=>new Promise(resolve=>release=resolve));const refs=[row('10.1234/one')];const r=await BatchImporter.importAll(c.parent,refs,{...opts,translatorTimeoutMs:10});assert.equal(r.failedCount,1);assert.match(r.failures[0].reason,/timed out/);release([{DOI:'10.1234/one',title:'Late'}]);await Promise.resolve();assert.equal(c.items.length,0);c.setTranslate(async()=>[{DOI:'10.1234/one',title:'Retried'}]);assert.equal((await BatchImporter.importAll(c.parent,refs,opts)).importedCount,1);}));
test('abort stops native metadata wait without saving; retry remains available',async()=>fixture(async c=>{const controller=new AbortController();c.setTranslate(()=>{controller.abort();return new Promise(()=>{});});const r=await BatchImporter.importAll(c.parent,[row('10.1234/one')],{...opts,signal:controller.signal});assert.equal(r.cancelled,true);assert.equal(c.counts().writes,0);}));
test('destination collections and requested DOI remain stable while native lookup is pending',async()=>fixture(async c=>{let release:any;c.setTranslate(()=>new Promise(resolve=>release=resolve));const refs=[row('10.1234/one')],collections=[8];const job=BatchImporter.importAll(c.parent,refs,{...opts,collections});while(!release)await new Promise(resolve=>setTimeout(resolve,0));collections[0]=99;c.parent.collections=[99];refs[0].identifiers.DOI='10.1234/changed';release([{DOI:'10.1234/one',title:'Native'}]);await job;assert.deepEqual(c.items[0].getCollections(),[8]);assert.equal(c.items[0].getField('DOI'),'10.1234/one');}));
test('readonly library fails before DOI lookup and write',async()=>fixture(async c=>{c.z.Libraries={get:()=>({editable:false})};await assert.rejects(BatchImporter.importAll(c.parent,[row('10.1234/one')],opts),/read-only/);assert.deepEqual(c.counts(),{lookups:0,writes:0,collectionCreates:0});}));
test('same-operation double invocation shares one native import and synchronizes both callers',async()=>fixture(async c=>{const views:any=Object.create(Views.prototype);views.disposed=false;views.panes=new Set();views.importJobs=new Map();let release:any;c.setTranslate(()=>new Promise(resolve=>release=resolve));const a=[row('10.1234/one')],b=[row('10.1234/one')];const one=views.importReferences(c.parent,a,opts),two=views.importReferences(c.parent,b,opts);while(!release)await new Promise(resolve=>setTimeout(resolve,0));release([{DOI:'10.1234/one',title:'Native'}]);const results=await Promise.all([one,two]);assert.equal(c.counts().lookups,1);assert.equal(results[0].batchId,results[1].batchId);assert.equal(a[0]._item,b[0]._item);assert.equal(views.importJobs.size,0);}));

test('failed duplicate DOI aliases share a single lookup within the batch',async()=>fixture(async c=>{c.setTranslate(async()=>[]);const r=await BatchImporter.importAll(c.parent,[row('10.1234/ONE'),row('https://doi.org/10.1234/one')],opts);assert.equal(r.failedCount,2);assert.equal(c.counts().lookups,1);assert.equal(c.counts().writes,0);}));
test('metadata-only creation requires an explicit opt-in and never bypasses DOI identity failure',async()=>fixture(async c=>{const refs=[row()];assert.equal((await BatchImporter.importAll(c.parent,refs,{...opts,allowMetadataWithoutDOI:true})).importedCount,1);c.setTranslate(async()=>[]);assert.equal((await BatchImporter.importAll(c.parent,[row('10.1234/one')],{...opts,allowMetadataWithoutDOI:true})).failedCount,1);}));

for(const stillBusy of [true,false])test('late local match cannot overwrite DOI import '+(stillBusy?'while busy':'after completion'),async()=>{
 let release:any;const imported={id:42};const ref:any={title:'Race',identifiers:{DOI:'10.1234/one'},_item:imported};
 const cards:any=Object.create(ReferenceCards.prototype);cards.matchedRows=new WeakSet();cards.providerRetractions=new WeakMap();cards.matchGeneration=1;cards.matchQueue=[];
 cards.views={utils:{searchLibraryItem:()=>new Promise(resolve=>release=resolve)}};
 const row:any={reference:ref,dataset:{importRevision:'0'},isConnected:true,querySelector:()=>({hasAttribute:()=>stillBusy})};
 cards.queueLibraryMatch(row,{libraryID:1},()=>true);const task=cards.matchQueue.shift()();while(!release)await Promise.resolve();row.dataset.importRevision=stillBusy?'1':'2';release(undefined);await task;assert.equal(ref._item,imported);
});

test('independent abort signals never share one import result',async()=>fixture(async c=>{
 const views:any=Object.create(Views.prototype);views.disposed=false;views.panes=new Set();views.importJobs=new Map();
 let release:any;c.setTranslate(()=>new Promise(resolve=>release=resolve));
 const one=views.importReferences(c.parent,[row('10.1234/one')],opts);
 while(!release)await new Promise(resolve=>setTimeout(resolve,0));
 const controller=new AbortController();const two=views.importReferences(c.parent,[row('10.1234/one')],{...opts,signal:controller.signal});
 controller.abort();release([{DOI:'10.1234/one',title:'Native'}]);
 const [a,b]=await Promise.all([one,two]);assert.equal(a.importedCount,1);assert.equal(b.cancelled,true);assert.equal(b.importedCount,0);assert.notEqual(a.batchId,b.batchId);
}));
test('destination deleted during DOI lookup creates no item, collection or journal',async()=>fixture(async c=>{
 let release:any;c.setTranslate(()=>new Promise(resolve=>release=resolve));const job=BatchImporter.importAll(c.parent,[row('10.1234/one')],{...opts,createSubCollection:true});
 while(!release)await new Promise(resolve=>setTimeout(resolve,0));c.z.Collections={getAsync:async()=>undefined};release([{DOI:'10.1234/one',title:'Native'}]);
 const result=await job;assert.equal(result.failedCount,1);assert.equal(result.failures[0].code,'destination');assert.equal(c.counts().writes,0);assert.equal(c.counts().collectionCreates,0);
}));
test('reference-array edits during lookup do not corrupt caller synchronization',async()=>fixture(async c=>{
 let release:any;c.setTranslate(()=>new Promise(resolve=>release=resolve));const ref=row('10.1234/one'),refs=[ref];
 const job=BatchImporter.importAll(c.parent,refs,opts);while(!release)await new Promise(resolve=>setTimeout(resolve,0));refs.splice(0,1);
 release([{DOI:'10.1234/one',title:'Native'}]);assert.equal((await job).importedCount,1);assert.equal(ref._item,c.items[0]);
}));
test('no DOI still reuses an existing local item without a translator',async()=>fixture(async c=>{
 const existing=new c.z.Item();existing.setField('title','Provider short title');await existing.save();
 const result=await BatchImporter.importAll(c.parent,[row()],opts);assert.equal(result.existingCount,1);assert.equal(c.counts().lookups,0);
}));
test('import lookup bypasses display caches and stale-generation miss handling',async()=>{
 const utils:any=Object.create(Utils.prototype),target={id:4};let lookups=0;
 utils.itemCache=new Map([['1:doi:10.1234/one:library-item',null]]);utils.searchItem=async()=>{lookups++;return target;};
 assert.equal(await utils.searchLibraryItem(row('10.1234/one'),1,true),target);assert.equal(lookups,1);
});
test('import destinations follow the parent item collections instead of unrelated ZoteroPane selection',()=>{
 const utils:any=Object.create(Utils.prototype);
 const parent:any={libraryID:2,isRegularItem:()=>true,getCollections:()=>[8,9,8]};
 const win:any={ZoteroPane:{getSelectedCollections:()=>[{id:3,libraryID:1},{id:4,libraryID:2},{id:5,libraryID:2,deleted:true}]}};
 assert.deepEqual(utils.importCollections(parent,win),[8,9]);
 const unfiled:any={libraryID:2,isRegularItem:()=>true,getCollections:()=>[]};
 assert.deepEqual(utils.importCollections(unfiled,win),[]);
 const z:any=Zotero,savedCollections=z.Collections;
 try{
  z.Collections={get:(id:number)=>({8:{id:8,libraryID:2,deleted:false},9:{id:9,libraryID:2,deleted:true},10:{id:10,libraryID:1,deleted:false}}[id])};
  const mixed:any={libraryID:2,isRegularItem:()=>true,getCollections:()=>[8,9,10,-1,NaN]};
  assert.deepEqual(utils.importCollections(mixed,win),[8]);
  const attachment:any={libraryID:2,isRegularItem:()=>false,parentItem:mixed,getCollections:()=>[]};
  assert.deepEqual(utils.importCollections(attachment,win),[8]);
 }finally{z.Collections=savedCollections;}
});


test('already cancelled queued import never starts legacy migration',async()=>fixture(async c=>{
 const importer:any=BatchImporter,original=importer.migrateRecords;let migrations=0;
 importer.migrateRecords=async()=>{migrations++;};
 try{const controller=new AbortController();controller.abort();const result=await BatchImporter.importAll(c.parent,[row('10.1234/one')],{...opts,signal:controller.signal});assert.equal(result.cancelled,true);assert.equal(migrations,0);assert.equal(c.counts().writes,0);}
 finally{importer.migrateRecords=original;}
}));

test('resolveMissingDOI resolves federated DOI when DOI is missing and completes native import',async()=>fixture(async c=>{
 (BatchImporter as any)._utils.API={
  resolveWork:async(title:string)=>{
   assert.equal(title,'Resolvable Title');
   return {doi:'10.1234/one'};
  }
 };
 const ref={title:'Resolvable Title',authors:['Author A'],identifiers:{}} as any;
 const result=await BatchImporter.importAll(c.parent,[ref],{...opts,resolveMissingDOI:true});
 assert.equal(result.importedCount,1);
 assert.equal(ref.identifiers.DOI,'10.1234/one');
 assert.equal(c.items[0].getField('title'),'Native full title');
}));

for (const invalid of ['deleted', 'foreign', 'wrong ID', 'missing', 'unavailable']) {
 test('invalid destination blocks all title and DOI requests before preparation: '+invalid,async()=>fixture(async c=>{
  let titleRequests=0, checks=0;
  (BatchImporter as any)._utils.API={resolveWork:async()=>{titleRequests++;return {doi:'10.1234/one'};}};
  c.z.Collections={getAsync:async(id:number)=>{
   checks++;
   if(invalid==='unavailable')throw new Error('Cannot open collection');
   if(invalid==='missing')return false;
   return {id:invalid==='wrong ID'?999:id,deleted:invalid==='deleted',libraryID:invalid==='foreign'?2:1};
  }};
  const refs=[row(),row('10.1234/one'),row('10.1234/one')];
  const result=await BatchImporter.importAll(c.parent,refs,{...opts,collections:[8],resolveMissingDOI:true,createSubCollection:true});
  assert.equal(titleRequests,0);
  assert.deepEqual(c.counts(),{lookups:0,writes:0,collectionCreates:0});
  assert.deepEqual(result.failures.map(f=>[f.index,f.code]),[[0,'destination'],[1,'destination'],[2,'destination']]);
  assert.equal(result.failedCount,3);
  assert.equal(checks,1);
  assert.equal(refs[0].identifiers.DOI,undefined);
 }));
}
test('cancellation while checking the destination stops the remaining checks and every lookup',async()=>fixture(async c=>{
 const abort=new AbortController(); const asked:number[]=[];
 c.z.Collections={getAsync:async(id:number)=>{asked.push(id);abort.abort();return {id,libraryID:1};}};
 const result=await BatchImporter.importAll(c.parent,[row('10.1234/one')],{...opts,signal:abort.signal,collections:[8,9]});
 assert.equal(result.cancelled,true);
 assert.deepEqual(asked,[8]);
 assert.deepEqual(c.counts(),{lookups:0,writes:0,collectionCreates:0});
}));
