import {config} from "../../../package.json";
import {
  backupDirectory,backupKey,backupNow,backupSettings,chooseBackupDirectory,
  inspectBackup,listBackups,restoreRefBackup,
} from "../refBackup";

export function bindBackupPanel(root:Element,win:Window,signal:AbortSignal) {
  const id=(name:string)=>config.addonRef+"-backup-"+name;
  const field=<T extends HTMLElement=HTMLInputElement>(name:string)=>root.querySelector<T>("#"+id(name))!;
  if (!field("path")) return;
  const history=field<HTMLSelectElement>("history");
  const status=field("status");
  const button=(name:string)=>field<HTMLButtonElement>(name);
  const doc=win.document;
  let busy=false,generation=0;

  const show=(name:string,args:Record<string,string|number>={})=>{
    if(signal.aborted) return;
    status.dataset.level=name==="error"||name==="blocked"?"error":"normal";
    (doc as any).l10n.setAttributes(status,id(name),args);
  };
  const sync=()=>{
    if(signal.aborted) return;
    const settings=backupSettings();
    try {
      const path=backupDirectory();
      field("path").value=field("path").title=path;
    } catch {field("path").value=""; show("error");}
    field("auto").checked=settings.automatic;
    field("includeCache").checked=settings.includeCache;
    field("hours").value=String(settings.hours);
    field("keep").value=String(settings.keep);
    for(const name of ["hours","keep"]) field(name).disabled=busy||!settings.automatic;
    for(const name of ["auto","includeCache","choose","default","open","run","refresh"]) field(name).disabled=busy;
    history.disabled=busy||!history.value;
    for(const name of ["verify","restore"]) button(name).disabled=history.disabled;
  };
  const refresh=async()=>{
    const current=++generation;
    const was=history.value;
    history.replaceChildren();
    sync();
    const list=await listBackups();
    if(signal.aborted||current!==generation) return;
    for(const value of list) {
      const option=doc.createElementNS("http://www.w3.org/1999/xhtml","option") as HTMLOptionElement;
      option.value=option.textContent=value;
      history.append(option);
    }
    if(list.includes(was)) history.value=was;
    sync();
  };
  const stored=()=>{
    try {
      const value=JSON.parse(String(Zotero.Prefs.get(backupKey("status"))||"null"));
      if (["error","saved","empty"].includes(value?.status))
        show(value.status,{time:new Date(value.time).toLocaleString()});
    } catch {show("error");}
  };
  const bind=(name:string,action:()=>Promise<void>)=>{
    button(name).addEventListener("click",async()=>{
      if(busy||signal.aborted) return;
      busy=true; sync(); show("working");
      try {await action();}
      catch {show(name==="restore"||name==="verify"?"blocked":"error");}
      finally {busy=false;sync();}
    },{signal});
  };
  const pathChanged=async(path:string)=>{
    await chooseBackupDirectory(path);
    await refresh();
    show("changed");
  };
  bind("default",()=>pathChanged(""));
  bind("choose",async()=>{
    const {Cc,Ci,browsingContext}=win as any;
    const picker=Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
    picker.init(browsingContext,await (doc as any).l10n.formatValue(id("choose")),Ci.nsIFilePicker.modeGetFolder);
    if(signal.aborted) return;
    const result=await new Promise<number>(resolve=>picker.open(resolve));
    if(signal.aborted) return;
    if(result===Ci.nsIFilePicker.returnOK && picker.file?.path) await pathChanged(picker.file.path);
    else show("cancelled");
  });
  bind("open",async()=>{
    const rootPath=backupSettings().root;
    await listBackups();
    const path=backupDirectory();
    if(signal.aborted||rootPath!==backupSettings().root) return;
    if(!await (win as any).IOUtils.exists(path)){show("no-directory");return;}
    await Zotero.launchFile(path);
    show("opened");
  });
  bind("run",async()=>{
    await backupNow();
    await refresh();
    stored();
  });
  bind("refresh",async()=>{await refresh();show("count",{count:history.options.length});});
  for(const name of ["verify","restore"]) bind(name,async()=>{
    const preview=await inspectBackup(history.value,backupSettings().root);
    if(signal.aborted)return;
    const args={journals:preview.journals,papers:preview.papers};
    if(name==="verify"){show("valid",args);return;}
    const message=await (doc as any).l10n.formatValue(id("confirm"),{...args,snapshot:preview.id});
    if(signal.aborted || !message || message===id("confirm") || !win.confirm(message)){show("cancelled");return;}
    const result=await restoreRefBackup(preview);
    await refresh();
    show("restored",{papers:result.addedPapers,journals:result.addedEntries});
  });

  const observers=["root","auto","includeCache","hours","keep","status"].map(name=>
    Zotero.Prefs.registerObserver(backupKey(name),()=>{
      if(signal.aborted)return;
      if(name==="root") void refresh().catch(()=>show("error"));
      if(name==="status") {
        stored();
        if (!busy) void refresh().catch(()=>show("error"));
      }
      sync();
    }));
  signal.addEventListener("abort",()=>{
    for(const observer of observers) Zotero.Prefs.unregisterObserver(observer);
  },{once:true});
  for(const name of ["auto","includeCache","hours","keep"]) {
    const input=field(name);
    input.addEventListener("change",()=>{
      if(input.disabled || !input.validity.valid || (input.type==="number"&&!Number.isInteger(input.valueAsNumber))) {
        sync();return;
      }
      Zotero.Prefs.set(backupKey(name),input.type==="checkbox"?input.checked:input.valueAsNumber);
      if(name==="includeCache"||name==="auto") Zotero.Prefs.set(backupKey("lastCheck"),"");
      sync();show("updated");
    },{signal});
  }
  sync();stored();
  void refresh().catch(()=>show("error"));
}
