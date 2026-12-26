import {config, version} from "../../package.json";
import {createBackup} from "../backup/snapshots";
import batchJournal from "./batchJournal";
import type LocalStorage from "./localStorage";
import {buildRefBackup, validateRefBackup, type RefFiles} from "./backupPayload";

export const backupKey=(suffix:string)=>config.addonRef+".backup."+suffix;
const read=(name:string)=>Zotero.Prefs.get(backupKey(name));
const store=(name:string,v:string|number|boolean)=>Zotero.Prefs.set(backupKey(name),v);
const bounded=(key:string,min:number,max:number,def:number)=>{
  const n=Number(read(key));
  return Number.isInteger(n)&&n>=min&&n<=max ? n : def;
};
export function backupSettings() {
  return {
    root:String(read("root")||""),
    automatic:read("auto")!==false,
    includeCache:read("includeCache")===true,
    hours:bounded("hours",1,168,24),
    keep:bounded("keep",2,100,11),
  };
}

function vault() {
  const io=(globalThis as any).IOUtils ?? (Zotero.getMainWindow() as any)?.IOUtils;
  return createBackup({
    plugin:"RefFlow",addonId:config.addonID,version,
    host:{Zotero,IOUtils:io,PathUtils},
    sources:()=>[Zotero.DataDirectory.dir,PathUtils.join(Zotero.DataDirectory.dir,"refflow-reference-cache")],
  });
}

export function backupDirectory() {
  return vault().directory(backupSettings().root);
}
export async function chooseBackupDirectory(path:string) {
  const validated=await vault().validateRoot(path);
  store("root",path?validated:"");
  store("lastCheck","");
}
export function listBackups() {
  return vault().list(backupSettings().root);
}
export async function inspectBackup(id:string,root:string) {
  const files=await vault().read(root,id);
  const data=validateRefBackup(files);
  return {id,root,files,journals:data.journal?.entries.length||0,papers:Object.keys(data.papers).length};
}

let storage: LocalStorage | undefined;
let timer: ReturnType<typeof globalThis.setTimeout> | undefined;
let queue: Promise<unknown>=Promise.resolve();
function serialized<T>(run:(cache:LocalStorage)=>Promise<T>):Promise<T> {
  const owner=storage;
  const result=queue.catch(()=>{}).then(()=>{
    if (!owner || owner!==storage) throw new Error("RefFlow backup service stopped");
    return run(owner);
  });
  queue=result;
  return result;
}
function record(status:string) {
  store("status",JSON.stringify({status,time:Date.now()}));
}
function createSnapshot(cache:LocalStorage,manual:boolean) {
  const {root,includeCache,keep}=backupSettings();
  return batchJournal.withEvidence(async(current,exists)=>{
    const files=includeCache
      ? await cache.withBackup(async papers=>buildRefBackup(exists?current:undefined,papers))
      : buildRefBackup(exists?current:undefined);
    if(!Object.keys(files).length) return "empty";
    validateRefBackup(files);
    await vault().save(root,files,manual?"manual":"auto",keep);
    return "saved";
  });
}
export function backupNow(manual=true) {
  return serialized(async(cache)=>{
    const {automatic,hours}=backupSettings();
    const now=Date.now(),checked=Number(read("lastCheck"));
    if(!manual&&(!automatic || (checked>0 && checked<=now && now-checked<hours*3600000))) return;
    try {
      const result=await createSnapshot(cache,manual);
      if(result!=="empty") store("lastCheck",String(now));
      if(manual || result!=="empty") record(result);
      return result;
    } catch(error) {
      record("error");
      throw error;
    }
  });
}

export function restoreRefBackup(preview:Awaited<ReturnType<typeof inspectBackup>>) {
  return serialized(async cache=>{
    const {root,keep}=backupSettings();
    if(root!==preview.root) throw new Error("Backup location changed");
    const destination=vault();
    const verified=await destination.read(root,preview.id);
    const selected=validateRefBackup(verified);
    for (const key of new Set([...Object.keys(preview.files), ...Object.keys(verified)]))
      if (verified[key]!==preview.files[key]) throw new Error("Snapshot changed after preview");
    return batchJournal.withEvidence(async(current,_exists,merge)=>{
      const recover=async (before:RefFiles,add:()=>Promise<number>)=>{
        validateRefBackup(before);
        await destination.save(root,before,"pre-restore",keep);
        const addedPapers=await add();
        const addedEntries=selected.journal ? await merge(selected.journal) : 0;
        return {addedPapers,addedEntries};
      };
      if(Object.keys(selected.papers).length) {
        return cache.withBackup(async(papers,add)=>
          recover(buildRefBackup(current,papers),()=>add(selected.papers)));
      }
      return recover(buildRefBackup(current),async()=>0);
    });
  });
}

export function startRefBackup(cache:LocalStorage) {
  if(storage) return;
  storage=cache;
  const tick=()=>{
    if(storage!==cache) return;
    void backupNow(false).catch(()=>{}).finally(()=>{
      if(storage===cache) timer=globalThis.setTimeout(tick,5*60000);
    });
  };
  timer=globalThis.setTimeout(tick,12000);
}
export async function stopRefBackup() {
  storage=undefined;
  if(timer!==undefined) globalThis.clearTimeout(timer);
  timer=undefined;
  await queue.catch(()=>{});
}
