import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseReferenceQuery, matchesReferenceQuery } from "../src/modules/referenceSearch";
import { collectInTextMentions } from "../src/modules/readerNavigation";
import { formatReferenceNumber, shouldShowRawCitationText } from "../src/modules/referenceCardBadges";
import LibraryMatchIndex from "../src/modules/libraryIndex";

const refs: ItemBaseInfo[] = [
  {
    title: "Attention Is All You Need",
    authors: ["Ashish Vaswani", "Noam Shazeer"],
    year: "2017",
    publicationVenue: "NeurIPS",
    identifiers: { DOI: "10.48550/arXiv.1706.03762" },
    citationCount: 95000,
    isOA: true,
    _item: { id: 10 } as any,
  } as any,
  {
    title: "Deep Residual Learning",
    authors: ["Kaiming He"],
    year: "2016",
    publicationVenue: "CVPR",
    identifiers: { DOI: "10.1109/CVPR.2016.90" },
    citationCount: 150000,
    isOA: false,
  } as any,
  {
    title: "Scaling Laws for Neural Language Models",
    authors: ["Jared Kaplan", "Geoffrey Hinton"],
    year: "2020",
    publicationVenue: "arXiv",
    identifiers: {},
    citationCount: 5000,
    oaUrl: "https://arxiv.org/pdf/2001.08361.pdf",
  } as any,
];

const hay = (r: ItemBaseInfo) =>
  [r.text, r.title, ...(r.authors || []), r.year, r.publicationVenue, r.identifiers?.DOI].join(" ").toLowerCase();

test("referenceSearch parses and evaluates structured academic predicates", () => {
  const q1 = parseReferenceQuery("year:>2016 oa:true inlib:false author:hinton");
  const m1 = refs.filter((r) => matchesReferenceQuery(r, q1, hay));
  assert.equal(m1.length, 1);
  assert.equal(m1[0].title, "Scaling Laws for Neural Language Models");

  const q2 = parseReferenceQuery("year:2016-2017 cited:>100000");
  const m2 = refs.filter((r) => matchesReferenceQuery(r, q2, hay));
  assert.equal(m2.length, 1);
  assert.equal(m2[0].title, "Deep Residual Learning");

  const enrichedRefs: ItemBaseInfo[] = [
    { ...refs[0], mentionCount: 4, publicationVenue: "Nature Methods" } as any,
    { ...refs[1], mentionCount: 1, retraction: { isRetracted: true } } as any,
    { ...refs[2], mentionCount: 0 } as any,
  ];
  const q3 = parseReferenceQuery('venue:"nature methods" mentions:>=2 doi:true');
  const m3 = enrichedRefs.filter((r) => matchesReferenceQuery(r, q3, hay));
  assert.equal(m3.length, 1);
  assert.equal(m3[0].title, "Attention Is All You Need");

  const q4 = parseReferenceQuery('doi:false "neural language"');
  const m4 = enrichedRefs.filter((r) => matchesReferenceQuery(r, q4, hay));
  assert.equal(m4.length, 1);
  assert.equal(m4[0].title, "Scaling Laws for Neural Language Models");

  const q5 = parseReferenceQuery("retracted:true");
  assert.equal(enrichedRefs.filter((r) => matchesReferenceQuery(r, q5, hay)).length, 1);
});

test("collectInTextMentions captures both numeric and Author-Year citations with page lists", () => {
  const lines = [
    { page: 1, text: "Transformers were introduced by Vaswani et al. (2017) and extended in [1]." },
    { page: 3, text: "Later work (Vaswani et al., 2017; Hinton, 2006) confirmed the scaling." },
    { page: 5, text: "References" },
    { page: 5, text: "[1] Kaiming He. Deep Residual Learning. 2016." },
    { page: 5, text: "Vaswani A. Attention Is All You Need. 2017." },
  ];
  const extracted = [
    { number: 1, text: "[1] Kaiming He. Deep Residual Learning. 2016.", page: 5 },
    { text: "Vaswani A. Attention Is All You Need. 2017.", page: 5 },
  ];
  const candidates = [
    { number: 1, authors: ["Kaiming He"], year: "2016" },
    { authors: ["Ashish Vaswani"], year: "2017" },
  ];

  const mentions = collectInTextMentions(lines as any, extracted as any, candidates);
  assert.equal(mentions.get(0)?.count, 1);
  assert.deepEqual(mentions.get(0)?.pages, [1]);
  assert.equal(mentions.get(1)?.count, 2);
  assert.deepEqual(mentions.get(1)?.pages, [1, 3]);
});

test("formatReferenceNumber supports all presets and custom {n}/{0n} templates", () => {
  const z: any = Zotero;
  const saved = z.Prefs;
  const store = new Map<string, string>();
  z.Prefs = { get: (k: string) => store.get(k) };
  try {
    assert.equal(formatReferenceNumber(3), "3.");
    store.set("refflow.numberFormat", "plain");
    assert.equal(formatReferenceNumber(3), "3");
    store.set("refflow.numberFormat", "bracket");
    assert.equal(formatReferenceNumber(3), "[3]");
    store.set("refflow.numberFormat", "paren");
    assert.equal(formatReferenceNumber(3), "(3)");
    store.set("refflow.numberFormat", "padded");
    assert.equal(formatReferenceNumber(3), "03");
    store.set("refflow.numberFormat", "hash");
    assert.equal(formatReferenceNumber(3), "#3");
    store.set("refflow.numberFormat", "custom");
    store.set("refflow.numberCustomTemplate", "Ref-{0n}/{n}");
    assert.equal(formatReferenceNumber(3), "Ref-03/3");
  } finally {
    z.Prefs = saved;
  }
});

test("shouldShowRawCitationText suppresses redundant text in compact/standard modes", () => {
  const ref: ItemBaseInfo = {
    title: "Attention Is All You Need",
    text: "Vaswani et al. Attention Is All You Need. NeurIPS 2017.",
    authors: ["Vaswani"],
    identifiers: {},
  };
  assert.equal(shouldShowRawCitationText(ref, "standard"), false);
  assert.equal(shouldShowRawCitationText(ref, "compact"), false);
  assert.equal(shouldShowRawCitationText(ref, "detailed"), true);
  assert.equal(shouldShowRawCitationText({ ...ref, text: ref.title }, "detailed"), false);
});

test("LibraryMatchIndex.warmLibrary bulk-loads DOI/title matches and removeItem evicts cleanly", async () => {
  const z: any = Zotero;
  const savedDB = z.DB;
  const savedItems = z.Items;
  const fakeItem: any = {
    id: 42,
    libraryID: 1,
    deleted: false,
    isRegularItem: () => true,
    getField: (f: string) => (f === "DOI" ? "10.1038/nature12373" : f === "title" ? "A Warmed Library Paper Title" : ""),
  };
  z.DB = { queryAsync: async () => [{ itemID: 42 }] };
  z.Items = { getAsync: async () => [fakeItem] };
  try {
    const idx = new LibraryMatchIndex();
    assert.equal(idx.isWarmed(1), false);
    await idx.warmLibrary(1);
    assert.equal(idx.isWarmed(1), true);
    const found = idx.findFastMatch({ title: "A Warmed Library Paper Title", authors: [], identifiers: { DOI: "10.1038/nature12373" } }, 1);
    assert.equal(found?.id, 42);
    idx.removeItem(42, 1);
    const afterRemove = idx.findFastMatch({ title: "A Warmed Library Paper Title", authors: [], identifiers: { DOI: "10.1038/nature12373" } }, 1);
    assert.equal(afterRemove, undefined);
  } finally {
    z.DB = savedDB;
    z.Items = savedItems;
  }
});
