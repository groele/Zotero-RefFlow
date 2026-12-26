if(!/refflow-z10-release-/.test(Zotero.DataDirectory.dir)) throw Error("Isolated library required");
const root=Zotero.Prefs.get("refflow.backup.root");
if(root!==PathUtils.join(PathUtils.parent(cfg.profile),"isolated-backups")) throw Error("Isolated backup root required");
const report={version:Zotero.version,passed:0,failed:0,checks:[],finished:false};
const expect=(v,k)=>{if(!v)throw Error(k);report.passed++;report.checks.push(k);};
const wait=async pred=>{for(let i=0;i<340;i++){if(pred())return;await Zotero.Promise.delay(60);}throw Error("Timeout");};
const view=Zotero.ZoteroRefFlow.views;
const cache=view.storage;
let pref;
try {
  const io=window.IOUtils;
  report.host={profile:typeof Zotero.Profile?.dir,crypto:!!window.crypto?.subtle,ioGetFile:typeof io.getFile};
  const item=new Zotero.Item("journalArticle");
  item.setField("title","Test batch owner");await item.saveTx();
  const journal=PathUtils.join(Zotero.DataDirectory.dir,"refflow-batch-journal-v1.json");
  const data={version:1,pending:false,entries:[{batchID:"ref_batch_example",parentKey:item.key,itemKeys:{[item.id]:item.key},record:{version:2,parentID:item.id,libraryID:item.libraryID,createdIDs:[],relations:[],memberships:[],attachments:[]}}]};
  await io.writeJSON(journal,data);
  await cache.set(item,"References-PDF",{schema:4,savedAt:Date.now(),signature:"example",references:[{title:"Example",authors:["Q"],identifiers:{},debug:"test-only-private"}],snapshot:{source:"PDF",status:"success"}});
  await cache.flush();
  pref=Zotero.Utilities.Internal.openPreferences("refflow-preferences");
  const get=id=>pref.document.getElementById("refflow-backup-"+id);
  await wait(()=>get("hours")?.value==="24");
  pref.document.getElementById("zrf-tab-maintenance").click();
  expect(get("path").value===PathUtils.join(root,"RefFlow"),"isolated path");
  expect(get("auto").checked&&!get("includeCache").checked&&get("keep").value==="11","defaults");
  Zotero.Prefs.set("refflow.backup.keep",7);
  expect(get("keep").value==="7","custom retention takes precedence");
  expect(!!pref.Cc&&!!pref.Ci&&!!pref.browsingContext,"native picker environment");
  await wait(()=>get("history").options.length===1);
  const owner=(await io.getChildren(PathUtils.join(root,"RefFlow","backups")))[0];
  const automatic=await io.readJSON(PathUtils.join(owner,"snapshots",get("history").value,"manifest.json"));
  expect(automatic.kind==="auto"&&automatic.files.length===1&&automatic.files[0].path==="refflow-batch-journal-v1.json","automatic journal-only startup snapshot");
  expect(Zotero.Prefs.get("refflow.backup.keep")===7,"automatic backup preserves custom retention");
  get("auto").click();
  expect(!Zotero.Prefs.get("refflow.backup.auto")&&get("keep").disabled,"switch off");
  get("includeCache").click();
  expect(Zotero.Prefs.get("refflow.backup.includeCache"),"cache opt-in");
  const action=async name=>{
    get(name).click();
    await wait(()=>!get(name).disabled);
    report.status=get("status").getAttribute("data-l10n-id");
    return report.status;
  };
  expect(await action("run")==="refflow-backup-saved","manual save");
  expect(get("history").options.length===2,"history populated");
  get("history").value=Array.from(get("history").options).find(option=>option.value!==automatic.snapshot).value;
  const dir=(await io.getChildren(PathUtils.join(root,"RefFlow","backups")))[0];
  const snapshots=PathUtils.join(dir,"snapshots");
  const id=get("history").value;
  const dest=PathUtils.join(snapshots,id,"data","reference-cache.json");
  const text=await io.readUTF8(dest);
  expect(!text.includes("test-only-private")&&text.includes("Example"),"filtered payload");
  expect(await action("verify")==="refflow-backup-valid","checksum");
  await cache.clearAll();await cache.flush();
  await io.writeJSON(journal,{version:1,pending:false,entries:[]});
  const confirm=pref.confirm;
  try {
    pref.confirm=()=>false;
    expect(await action("restore")==="refflow-backup-cancelled","cancel");
    pref.confirm=()=>true;
    expect(await action("restore")==="refflow-backup-restored","restore");
  } finally {pref.confirm=confirm;}
  expect((await io.readJSON(journal)).entries.length===1,"journal recovered");
  expect((await cache.getAsync(item,"References-PDF"))?.signature==="example","cache recovered");
  expect(get("history").options.length===3,"safety snapshot");
  await io.writeUTF8(dest,text+" ");
  get("history").value=id;
  expect(await action("verify")==="refflow-backup-blocked","tamper rejected");
  expect((await Zotero.Items.getAsync(item.id)).key===item.key,"library identity unchanged");
  expect(!await io.exists(PathUtils.join(Zotero.DataDirectory.dir,"RefFlow")),"no misplaced directories");
} catch(error) {
  report.failed++;report.error=String(error);report.stack=String(error.stack).slice(0,650);
  report.feedback=pref?.document.getElementById("refflow-backup-status")?.textContent;
  report.messages=Zotero.getErrors?.(true)?.slice(-4).map(v=>String(v).slice(0,300));
} finally {
  pref?.close();
  report.finished=true;
  await Zotero.File.putContentsAsync(cfg.output,JSON.stringify(report,null,2));
}
