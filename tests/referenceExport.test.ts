import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatReferencesAsBibTeX,
  formatReferencesAsRIS,
  formatReferencesAsMarkdown,
  formatReferencesAsCSV,
} from "../src/modules/referenceExport";

const sampleRefs: ItemBaseInfo[] = [
  {
    title: "Attention Is All You Need",
    authors: ["Ashish Vaswani", "Noam Shazeer"],
    year: "2017",
    publicationVenue: "NeurIPS",
    identifiers: { DOI: "10.48550/arXiv.1706.03762" },
    isOA: true,
    oaUrl: "https://arxiv.org/pdf/1706.03762.pdf",
    _item: { id: 1 } as any,
  },
  {
    title: 'Deep "Residual" Learning, Part 1',
    authors: ["Kaiming He"],
    year: "2016",
    publicationVenue: "CVPR",
    identifiers: { DOI: "10.1109/CVPR.2016.90" },
    retraction: { isRetracted: true, reason: "test" },
  },
];

test("referenceExport formats BibTeX with unique citekeys and escaped fields", () => {
  const bib = formatReferencesAsBibTeX([sampleRefs[0], { ...sampleRefs[0] }]);
  assert.match(bib, /@article\{vaswani2017attention,/);
  assert.match(bib, /@article\{vaswani2017attention_2,/);
  assert.match(bib, /doi = \{10\.48550\/arXiv\.1706\.03762\}/);
});

test("referenceExport formats RIS with standard tags", () => {
  const ris = formatReferencesAsRIS(sampleRefs);
  assert.match(ris, /^TY  - JOUR/m);
  assert.match(ris, /^AU  - Ashish Vaswani/m);
  assert.match(ris, /^DO  - 10\.1109\/CVPR\.2016\.90/m);
  assert.match(ris, /^ER  - /m);
});

test("referenceExport formats Markdown checklist with library status and OA/retraction badges", () => {
  const md = formatReferencesAsMarkdown(sampleRefs);
  assert.match(md, /^- \[x\] \*\*Attention Is All You Need\*\*/m);
  assert.match(md, /\[OA\]\(https:\/\/arxiv\.org\/pdf\/1706\.03762\.pdf\)/);
  assert.match(md, /^- \[ \] \*\*Deep "Residual" Learning, Part 1\*\*/m);
  assert.match(md, /\*\*RETRACTED\*\*/);
});

test("referenceExport formats CSV with RFC 4180 quoting", () => {
  const csv = formatReferencesAsCSV(sampleRefs);
  const lines = csv.split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^Index,InLibrary,Title,Authors,Year,Venue,DOI,Citations,OA,Retracted$/);
  assert.match(lines[2], /"Deep ""Residual"" Learning, Part 1"/);
});
