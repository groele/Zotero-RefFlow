import "./setup";
import {test} from "node:test";
import assert from "node:assert/strict";
import {buildRefBackup,journalName,paperName,validateRefBackup} from "../src/modules/backupPayload";

function fixtures(){
  const journal={version:1,pending:false,entries:[{
    batchID:"ref_batch_test",parentKey:"OWNER123",itemKeys:{31:"OWNER123"},
    record:{version:2,parentID:31,libraryID:1,relations:[],memberships:[],createdIDs:[],attachments:[]}
  }]};
  const key="1:OWNER123";
  const papers={[key]:{schema:1,itemKey:key,data:{
    "References-API-Citations":{schema:4,savedAt:123,signature:"fixture",references:[
      {title:"Title",authors:["One"],identifiers:{DOI:"10.1000/abc",apiKey:"secret"},url:"https://example.invalid?token=secret",_item:{},response:"secret"},
    ],snapshot:{source:"OpenAlex",status:"partial",truncated:true,raw:"secret"}},
    "provider":{"apiKey":"secret"}
  }}};
  return {journal,papers,key};
}

test("snapshot allowlist preserves reference direction, provenance and ownership without credentials",()=>{
  const {journal,papers,key}=fixtures();
  const files=buildRefBackup(journal,papers);
  assert.deepEqual(Object.keys(files),[journalName,paperName]);
  assert.doesNotMatch(files[paperName],/secret|apiKey|_item|provider/);
  const payload=validateRefBackup(files);
  assert.deepEqual(payload.journal,journal);
  const saved=payload.papers[key].data["References-API-Citations"];
  assert.deepEqual(saved.snapshot,{source:"OpenAlex",status:"partial",truncated:true});
  assert.equal(saved.references[0].identifiers.DOI,"10.1000/abc");
  assert.equal(saved.signature,"fixture");
});
test("snapshot rejects interrupted, duplicate, malformed and sensitive evidence",()=>{
  const {journal,papers,key}=fixtures();
  assert.throws(()=>buildRefBackup({...journal,pending:true}));
  assert.throws(()=>buildRefBackup({...journal,entries:[...journal.entries,...journal.entries]}));
  assert.throws(()=>buildRefBackup({...journal,token:"secret"}));
  assert.throws(()=>buildRefBackup(undefined,{"2:OTHER":papers[key]}));
  assert.throws(()=>validateRefBackup({"unknown.json":"{}"}));
  assert.throws(()=>validateRefBackup({[paperName]:JSON.stringify({schema:1,entries:papers})}));
  const row=journal.entries[0];
  assert.throws(()=>buildRefBackup({...journal,entries:[{...row,record:{...row.record,noteState:"https://example.invalid/?access_token=secret"}}]}));
});
test("no empty snapshot and no inclusion of the reference cache by default",()=>{
  const {journal}=fixtures();
  assert.deepEqual(buildRefBackup(undefined),{});
  assert.throws(()=>validateRefBackup({}));
  assert.deepEqual(Object.keys(buildRefBackup(journal)),[journalName]);
});

test("RefFlow retention defaults to eleven and respects explicit settings",async()=>{
  const {backupSettings}=await import("../src/modules/refBackup");
  const z:any=Zotero;
  const original=z.Prefs;
  let chosen:unknown=undefined;
  z.Prefs={get:(key:string)=>key==="refflow.backup.keep"?chosen:undefined};
  try {
    assert.equal(backupSettings().keep,11);
    for(const n of [2,7,15,100]){chosen=n;assert.equal(backupSettings().keep,n);}
    for(const n of [1,101,1.5,"bad"]){chosen=n;assert.equal(backupSettings().keep,11);}
  }finally{z.Prefs=original;}
});
