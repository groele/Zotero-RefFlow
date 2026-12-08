import type Views from './views';
import type {BatchImportOptions,BatchImportResult} from './batchImporter';
import {getString} from '../utils/locale';
import {importErrorText,importFailureText,importSummaryText} from './importErrors';

/** Per-pane, runtime-only recovery. Never infer a new destination on retry. */
export default class BatchResults {
  private panel?:HTMLDetailsElement;
  private generation=0;
  constructor(private views:Views,private body:HTMLElement,private grid:HTMLElement){}
  clear(){this.generation++;this.panel?.remove();this.panel=undefined;}
  async run(parent:Zotero.Item,refs:ItemBaseInfo[],options:BatchImportOptions,positions=refs.map((_,i)=>i+1),focus=false,attempts:BatchImportResult[]=[]):Promise<BatchImportResult>{
    const generation=++this.generation;
    const current=()=>generation===this.generation&&this.body.isConnected&&Number(this.body.getAttribute('data-refflow-item-id'))===parent.id&&!parent.deleted;
    // Capture metadata and membership before the request can yield to selection changes.
    const snapshot=refs.map(ref=>({...ref,identifiers:{...ref.identifiers},authors:[...(ref.authors||[])]}));
    const captured={...options,collections:options.collections?[...options.collections]:undefined};
    const old=this.panel;
    old?.setAttribute('aria-busy','true');
    const oldRetry=old?.querySelector<HTMLButtonElement>('[data-batch-action="retry"]');if(oldRetry)oldRetry.disabled=true;
    try{
      const result=await this.views.importReferences(parent,refs,captured);
      if(!current())return result;
      const label=this.body.querySelector('#reference-num');if(label)label.textContent=(result.cancelled?getString('cards-import-cancelled')+' · ':'')+importSummaryText(result);
      const doc=this.body.ownerDocument,panel=doc.createElement('details');panel.className=result.failedCount>0?'refflow-batch-results is-has-failures':'refflow-batch-results';panel.open=result.failedCount>0||Boolean(result.downloadFailedCount);panel.dataset.parentId=String(parent.id);
      const summary=doc.createElement('summary');summary.textContent=getString('cards-batch-results')+' · '+importSummaryText(result);summary.tabIndex=0;panel.append(summary);
      const stats=doc.createElement('div');stats.className='refflow-batch-stats';
      const addStat=(key:string,count:number,cls:string,fallback:string)=>{const pill=doc.createElement('span');pill.className=`refflow-batch-stat ${cls}`.trim();pill.textContent=getString(key,{args:{count}})||fallback;stats.append(pill);};
      addStat('cards-batch-stat-added',result.importedCount,result.importedCount>0?'is-added':'',`+${result.importedCount}`);
      addStat('cards-batch-stat-existing',result.existingCount,'',`${result.existingCount}`);
      if(result.failedCount>0)addStat('cards-batch-stat-failed',result.failedCount,'is-failed',`${result.failedCount}`);
      panel.append(stats);
      const status=doc.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.textContent=result.cancelled?getString('cards-import-cancelled'):importSummaryText(result);panel.append(status);
      const usable=()=>this.panel===panel&&this.body.isConnected&&Number(this.body.getAttribute('data-refflow-item-id'))===parent.id&&!parent.deleted;
      const history=[...attempts,result];
      if(history.length>1){const list=doc.createElement('ol');list.className='refflow-batch-attempts';for(const [index,attempt] of history.entries()){const row=doc.createElement('li');row.textContent=getString('cards-batch-attempt',{args:{number:index+1}})+' · '+importSummaryText(attempt);list.append(row);}panel.append(list);}
      const failed=result.failures.filter(f=>Number.isSafeInteger(f.index)&&f.index>=0&&f.index<snapshot.length);
      if(failed.length){
        const list=doc.createElement('ol');list.className='refflow-batch-failures';
        let shown=0;const more=doc.createElement('button');more.type='button';more.dataset.batchAction='more';
        const appendPage=()=>{for(const failure of failed.slice(shown,shown+100)){const row=doc.createElement('li');row.value=positions[failure.index];
          const title=doc.createElement('strong');title.textContent=failure.title||snapshot[failure.index].title||snapshot[failure.index].text||'';
          const doi=doc.createElement('div');doi.textContent=failure.doi||getString('cards-batch-no-doi');
          const reason=doc.createElement('div');reason.textContent=importFailureText(failure);row.append(title,doi,reason);list.append(row);
        }shown=Math.min(shown+100,failed.length);more.hidden=shown>=failed.length;more.textContent=getString('cards-batch-more',{args:{remaining:failed.length-shown}});};
        appendPage();more.addEventListener('click',()=>{if(usable())appendPage();});panel.append(list,more);
      }
      if(result.importedCount>0||result.existingCount>0||failed.length>0){
        const actions=doc.createElement('div');actions.className='refflow-batch-actions';
        if(failed.length){
          const copy=doc.createElement('button');copy.type='button';copy.className='refflow-mini-btn';copy.dataset.batchAction='copy';copy.textContent=getString('cards-batch-copy-doi');
          const dois=[...new Set(failed.map(f=>f.doi).filter(Boolean))];copy.disabled=!dois.length;
          copy.addEventListener('click',()=>{if(usable()){this.views.utils.copyText(dois.join('\n'),false);status.textContent=getString('cards-batch-copied');}});
          const retry=doc.createElement('button');retry.type='button';retry.className='refflow-mini-btn is-accent';retry.dataset.batchAction='retry';retry.textContent=getString('cards-batch-retry');
          retry.addEventListener('click',()=>{
            if(retry.disabled||!usable())return;
            const nextOptions={...captured,collections:result.subCollection?[result.subCollection.id]:captured.collections,createSubCollection:result.subCollection?false:captured.createSubCollection};
            void this.run(parent,failed.map(f=>snapshot[f.index]),nextOptions,failed.map(f=>positions[f.index]),true,history).then(()=>{if(this.body.isConnected&&Number(this.body.getAttribute('data-refflow-item-id'))===parent.id)(this.body as any)._cards?.invalidateLibraryMatches();}).catch(error=>{ztoolkit.log(error);});
          });
          actions.append(retry,copy);
        }
        if(result.batchId){
          const batchId=result.batchId;
          const rollbackBtn=doc.createElement('button');rollbackBtn.type='button';rollbackBtn.className='refflow-mini-btn';rollbackBtn.dataset.batchAction='rollback';rollbackBtn.textContent=getString('cards-batch-rollback')||'Rollback this import';
          rollbackBtn.addEventListener('click',async()=>{
            if(rollbackBtn.disabled||!usable())return;
            rollbackBtn.disabled=true;
            try{
              const removed=await this.views.rollbackReferences(parent,batchId);
              if(!usable())return;
              rollbackBtn.hidden=true;
              status.textContent=getString('cards-rollback-summary',{args:{count:removed}})||`Rolled back ${removed}`;
              if(this.body.isConnected&&Number(this.body.getAttribute('data-refflow-item-id'))===parent.id)(this.body as any)._cards?.invalidateLibraryMatches?.();
            }catch(err){
              rollbackBtn.disabled=false;
              if(usable())status.textContent=importErrorText(err);
            }
          });
          actions.append(rollbackBtn);
        }
        const filterBtn=doc.createElement('button');filterBtn.type='button';filterBtn.className='refflow-mini-btn';filterBtn.dataset.batchAction='filter-unimported';filterBtn.textContent=getString('cards-batch-filter-unimported')||'Show unimported';
        filterBtn.addEventListener('click',()=>{if(usable())(this.body as any)._cards?.setFilterMode?.('unimported');});
        const dismissBtn=doc.createElement('button');dismissBtn.type='button';dismissBtn.className='refflow-mini-btn';dismissBtn.dataset.batchAction='dismiss';dismissBtn.textContent=getString('cards-batch-dismiss')||'Dismiss';
        dismissBtn.addEventListener('click',()=>{if(usable())this.clear();});
        actions.append(filterBtn,dismissBtn);panel.append(actions);
        if(failed.length){const hint=doc.createElement('p');hint.textContent=getString('cards-batch-retry-hint');panel.append(hint);}
      }
      if(result.downloadFailedCount){const note=doc.createElement('p');note.textContent=getString('cards-batch-pdf-hint');panel.append(note);}
      old?.remove();this.panel=panel;this.grid.before(panel);
      if(focus)summary.focus();
      return result;
    }catch(error){
      if(current()){
        const status=old?.querySelector<HTMLElement>('[role="status"]');if(status)status.textContent=importErrorText(error);
        const label=this.body.querySelector('#reference-num');if(label)label.textContent=importErrorText(error);
      }
      throw error;
    }finally{if(current()){old?.removeAttribute('aria-busy');if(oldRetry)oldRetry.disabled=false;}}
  }
}
