if(!/refflow-z10-release-/.test(Zotero.DataDirectory.dir))throw new Error('Isolated profile required');
const views=Zotero.ZoteroRefFlow.views,win=Zotero.getMainWindow(),report={host:Zotero.version,tests:[]};
const check=(v,m)=>{if(!v)throw new Error(m)},wait=async(fn)=>{for(let i=0;i<250;i++){if(fn())return;await Zotero.Promise.delay(20);}throw new Error('Timed out');};
const test=async(name,fn)=>{try{report.tests.push({name,ok:true,detail:await fn()});}catch(e){report.tests.push({name,ok:false,error:String(e),stack:e.stack});}await Zotero.File.putContentsAsync(cfg.output,JSON.stringify(report,null,2));};
Zotero.Prefs.set('refflow.autoRefresh',false);Zotero.Prefs.set('refflow.saveAPIReferences',false);Zotero.Prefs.set('refflow.prioritySource','Web');await win.Zotero_Tabs.getLoadPromise(win.ZoteroPane.libraryView.tabID);
const item=new Zotero.Item('journalArticle');item.setField('title','Settings on-demand test');item.setField('DOI','10.1234/settings-action');await item.saveTx({skipSelect:true});await win.ZoteroPane.selectItem(item.id);
let body;await wait(()=>{body=win.document.querySelector('item-pane-custom-section[data-pane$="-refflow-references"] [data-type="body"]');return body?._cards && Number(body.getAttribute('data-refflow-item-id'))===item.id;});body.closest('item-pane-custom-section').querySelector('collapsible-section').open=true;
const api=views.utils.API,oldOnline=api.getReferenceList,oldPub=api.publisherReferences.getReferences,oldCopy=views.utils.copyText;let copied='',calls=0;
try{
 api.publisherReferences.getReferences=async()=>undefined;api.getReferenceList=async()=>{calls++;return {references:[{title:'Native action result',text:'Native action result',authors:[],identifiers:{DOI:'10.1234/native-result'}}],source:'Crossref',partial:false};};views.utils.copyText=text=>copied=text;
 await test('Reference action loads missing references for its current item',async()=>{check(!body.references.length,'Fixture already loaded');const status=await views.runSettingsAction('copy-text');check(calls===1&&copied.includes('Native action result'),'Action did not load and copy');return {calls,copied:true,target:status};});
 await test('Grouped menu is compact and keeps every action', async () => {
   await new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
   body._cards.menu();
   const menu = win.document.querySelector('[data-refflow-menu="references"]');
   check(menu, 'Menu missing');
   try {
     await wait(() => menu.state === 'open' && menu.getBoundingClientRect().height > 0);
     const rect = menu.getBoundingClientRect(), roots = [...menu.children];
     const groups = [...menu.querySelectorAll('menu')], nested = [...menu.querySelectorAll('menuitem')];
     check(roots.length <= 8, 'Too many top-level rows: ' + roots.length);
     check(rect.height > 0 && rect.height < win.screen.availHeight, 'Menu height: ' + rect.height + '/' + win.screen.availHeight);
     // Copy, import, filter, source, sort, more. Each group must retain its actions.
     const counts = groups.map(group => group.querySelectorAll('menuitem').length);
     check(counts.join(',') === '8,2,5,4,5,3', 'Wrong action groups: ' + counts);
     check(nested.length === 29, 'Unexpected total action count: ' + nested.length);
     const branch=groups[0], child=branch.querySelector('menupopup');
     branch.open=true;
     await wait(() => child.state === 'open');
     branch.open=false;
     await wait(() => child.state === 'closed');
     check(menu.isConnected, 'Closing a real submenu removed the root');
     child.dispatchEvent(new win.Event('popuphidden',{bubbles:true}));
     check(menu.isConnected, 'Closing a submenu removed the root');
     const labels=nested.map(n=>n.getAttribute('label'));
     check(labels.some(x=>x.includes('DOI')), 'DOI action missing');
     return {topLevel:roots.length,groups:groups.length,actions:nested.length,height:rect.height,screenHeight:win.screen.availHeight};
   } finally { menu.hidePopup(); }
 });
 await test('A changed selected item cannot receive the earlier retrieval action',async()=>{const other=new Zotero.Item('journalArticle');other.setField('title','Changed selection');await other.saveTx({skipSelect:true});body._cards.clear();body.references=[];let release;api.getReferenceList=()=>new Promise(r=>release=r);copied='';const pending=views.runSettingsAction('copy-text');await wait(()=>release);await win.ZoteroPane.selectItem(other.id);release({references:[{title:'Stale',text:'Stale',authors:[],identifiers:{}}],source:'Crossref',partial:false});let rejected=false;try{await pending;}catch{rejected=true;}check(rejected&&!copied,'Old item action was executed after selection changed');return {rejected:true};});
 await test('Active PDF reader uses its parent instead of another library selection',async()=>{await win.ZoteroPane.selectItem(item.id);const attachment=await Zotero.Attachments.importFromFile({file:cfg.fixtures+'\\single.pdf',parentItemID:item.id});const reader=await Zotero.Reader.open(attachment.id);await wait(()=>views.utils.getReader(win)?.itemID===attachment.id);const context=win.document.getElementById('zotero-context-pane-inner');context.collapsed=false;let readerBody;await wait(()=>{readerBody=[...context.querySelectorAll('item-pane-custom-section[data-pane$="-refflow-references"] [data-type="body"]')].find(x=>x._cards&&Number(x.getAttribute('data-refflow-item-id'))===item.id);return readerBody;});readerBody.closest('item-pane-custom-section').querySelector('collapsible-section').open=true;readerBody.setAttribute('source','Web');api.getReferenceList=async()=>({references:[{title:'Reader reference',text:'Reader reference',authors:[],identifiers:{}}],source:'Crossref',partial:false});copied='';await views.runSettingsAction('copy-text');check(copied.includes('Reader reference'),'Reader current item was not used');return {readerItem:attachment.id,parent:item.id};});
}finally{api.getReferenceList=oldOnline;api.publisherReferences.getReferences=oldPub;views.utils.copyText=oldCopy;}
report.finished=new Date().toISOString();report.passed=report.tests.filter(t=>t.ok).length;report.failed=report.tests.filter(t=>!t.ok).length;await Zotero.File.putContentsAsync(cfg.output,JSON.stringify(report,null,2));
