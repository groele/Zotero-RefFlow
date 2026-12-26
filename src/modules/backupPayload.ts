import { validateBatchRecord } from "./batchOwnership";
import { validPaperKey } from "./paperCacheFiles";
import { utf8Bytes } from "./jsonData";

export const journalName = "refflow-batch-journal-v1.json";
export const paperName = "reference-cache.json";
export type RefFiles = Record<string, string>;
type Dict = Record<string, any>;

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("Unsupported or unsafe RefFlow backup");
}
function object(value: unknown): value is Dict {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function only(value: unknown, names: string) {
  check(object(value) && Object.keys(value).every(k => names.split(" ").includes(k)));
}
const credential = /(?:\b(?:api[-_]?key|authorization|password|access[-_]?token|refresh[-_]?token|cookie|client[-_]?secret|token|signature|x-amz-credential)\s*["'\\]*\s*[:=]\s*["'\\]*(?:bearer\s+)?[^\s"'\\,}]+)|(?:https?:\/\/[^/\s]+:[^/\s]+@)/i;
function scan(value: unknown): void {
  if (typeof value === "string") check(!credential.test(value));
  else if (value && typeof value === "object") {
    for (const [k,v] of Object.entries(value)) {
      check(!/^(?:__proto__|constructor|prototype|password|api[_-]?key|access[_-]?token|token|authorization|cookie)$/i.test(k));
      scan(v);
    }
  }
}

export function validateJournal(data: any) {
  only(data,"version pending entries");
  check(data.version === 1 && data.pending === false && Array.isArray(data.entries));
  const batches = new Set<string>();
  for (const row of data.entries) {
    only(row,"batchID parentKey record itemKeys");
    const r = row.record;
    only(r,"version parentID libraryID createdIDs noteID collectionID relations memberships attachments noteState collectionState uses states");
    check(typeof row.batchID==="string" && /^ref(?:nexus)?_batch_[A-Za-z0-9_]+$/.test(row.batchID));
    check(typeof row.parentKey==="string" && !!row.parentKey && object(row.itemKeys));
    check([r.libraryID,r.parentID].every(n=>Number.isSafeInteger(n) && n>0));
    const owner = r.libraryID + ":" + row.batchID;
    check(!batches.has(owner)); batches.add(owner);
    validateBatchRecord(r,r.parentID,r.libraryID);
    for (const [id,key] of Object.entries(row.itemKeys))
      check(/^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)) && typeof key==="string" && !!key);
    if (row.itemKeys[r.parentID]) check(row.itemKeys[r.parentID] === row.parentKey);
    for(const x of r.relations) only(x,"id parentID parentAdded itemAdded");
    for(const x of r.memberships) only(x,"id collectionID");
    for(const x of r.attachments) only(x,"id parentID metadata");
    for(const x of r.uses || []) only(x,"id parents collections");
    for(const x of Object.values(r.states || {})) only(x,"metadata collections related");
    if(r.collectionState) only(r.collectionState,"key name parentID");
  }
  scan(data);
}

function pick(source: Dict, fields: string) {
  const out: Dict = {};
  for (const key of fields.split(" ")) {
    const value = source[key];
    if (typeof value === "string" || typeof value === "boolean" || Number.isFinite(value)) out[key]=value;
  }
  return out;
}

// Persist the bibliography, direction, TTL and provenance only. Exclude provider
// response bodies, signed links, PDF excerpts, runtime objects and arbitrary fields.
function reference(row: Dict) {
  check(object(row));
  const result=pick(row,"title text type year number page x y mentionCount enriched confidence isOA source primaryVenue");
  result.identifiers=pick(row.identifiers || {},"DOI arXiv CNKI paperID PMID PMCID ISBN");
  for (const name of ["authors","sources"]) {
    if (Array.isArray(row[name])) result[name]=row[name].filter((v:unknown)=>typeof v==="string");
  }
  if (Array.isArray(row.mentionPages)) result.mentionPages=row.mentionPages.filter(Number.isSafeInteger);
  if (object(row.retraction)) result.retraction=pick(row.retraction,"isRetracted checked reason");
  check(typeof result.title==="string" && Array.isArray(result.authors));
  return result;
}

function filterPapers(papers: Dict) {
  const entries: Dict = {};
  check(object(papers) && Object.keys(papers).length <= 10000);
  for (const key of Object.keys(papers).sort()) {
    const paper=papers[key];
    check(validPaperKey(key) && paper?.schema===1 && paper.itemKey===key && object(paper.data));
    const data: Dict = {};
    for (const [field,v] of Object.entries(paper.data as Dict)) {
      if (!/^References-[A-Za-z0-9 _-]+$/.test(field) || v?.schema !== 4) continue;
      check(typeof v.signature === "string" && Number.isSafeInteger(v.savedAt) && v.savedAt>0 && Array.isArray(v.references));
      const entry=pick(v,"schema signature savedAt");
      entry.references=v.references.map(reference);
      if (object(v.snapshot)) entry.snapshot=pick(v.snapshot,"source expected partial status total truncated");
      scan(entry);
      data[field]=entry;
    }
    if (Object.keys(data).length) entries[key]={schema:1,itemKey:key,data};
  }
  return {schema:1,entries};
}

export function buildRefBackup(journal:unknown, papers:Record<string,unknown>={}):RefFiles {
  const files:RefFiles={};
  if(journal!==undefined) {
    validateJournal(journal);
    files[journalName]=JSON.stringify(journal);
  }
  const cache=filterPapers(papers);
  if(Object.keys(cache.entries).length) files[paperName]=JSON.stringify(cache);
  return files;
}

export function validateRefBackup(files:RefFiles) {
  const keys=Object.keys(files);
  check(keys.length>0 && keys.every(k=>[journalName,paperName].includes(k) && typeof files[k]==="string" && utf8Bytes(files[k])<=128*1048576));
  const journal=Object.hasOwn(files,journalName)?JSON.parse(files[journalName]):undefined;
  if(journal!==undefined) validateJournal(journal);
  const cache=Object.hasOwn(files,paperName)?JSON.parse(files[paperName]):undefined;
  if(cache!==undefined) {
    check(cache?.schema===1 && object(cache.entries));
    check(JSON.stringify(filterPapers(cache.entries))===JSON.stringify(cache));
  }
  return {journal,papers:(cache?.entries||{}) as Record<string,{schema:1;itemKey:string;data:Dict}>};
}
