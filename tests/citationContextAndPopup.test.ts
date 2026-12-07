import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMentionSnippet, matchSelectionToReferences } from "../src/modules/citationContext";
import { collectInTextMentions } from "../src/modules/readerNavigation";
import { referenceData } from "../src/modules/referenceData";
import { registerReaderCitationPopup } from "../src/modules/readerCitationPopup";

test("buildMentionSnippet joins hyphenated lines cleanly and bounds snippet length", () => {
  const lines = [
    { page: 2, y: 510, text: "Unlike recurrent sequence models that process tokens step by step, self-atten-" },
    { page: 2, y: 496, text: "tion architectures [12] compute global dependencies in parallel across positions." },
    { page: 2, y: 482, text: "This improves training throughput substantially on modern hardware." },
  ];
  const snippet = buildMentionSnippet(lines as any, 1, 18);
  assert.ok(snippet);
  assert.equal(snippet.page, 2);
  assert.equal(snippet.y, 496);
  assert.ok(snippet.snippet.includes("self-attention architectures [12]"), `unexpected snippet: ${snippet.snippet}`);
  assert.ok(snippet.snippet.length <= 175);
});

test("collectInTextMentions captures context snippets and referenceData sanitizes them", () => {
  const lines = [
    { page: 1, y: 600, text: "Deep residual networks [1, 2] and Vaswani et al. (2017) reshaped modern architectures." },
    { page: 4, y: 320, text: "As demonstrated by Vaswani et al., 2017, multi-head attention scales well." },
    { page: 6, y: 700, text: "References" },
    { page: 6, y: 680, text: "[1] Kaiming He. Deep Residual Learning. 2016." },
    { page: 6, y: 660, text: "[2] Karen Simonyan. Very Deep Convolutional Networks. 2015." },
    { page: 6, y: 640, text: "Ashish Vaswani. Attention Is All You Need. 2017." },
  ];
  const extracted = [
    { number: 1, text: lines[3].text, page: 6 },
    { number: 2, text: lines[4].text, page: 6 },
    { text: lines[5].text, page: 6 },
  ];
  const candidates = [
    { number: 1, authors: ["Kaiming He"], year: "2016" },
    { number: 2, authors: ["Karen Simonyan"], year: "2015" },
    { authors: ["Ashish Vaswani"], year: "2017" },
  ];

  const mentions = collectInTextMentions(lines as any, extracted as any, candidates);
  assert.equal(mentions.get(0)?.contexts.length, 1);
  assert.ok(mentions.get(0)?.contexts[0].snippet.includes("[1, 2]"));
  assert.equal(mentions.get(2)?.count, 2);
  assert.equal(mentions.get(2)?.contexts.length, 2);
  assert.deepEqual(mentions.get(2)?.contexts.map((c) => c.page), [1, 4]);

  const normalized = referenceData({
    title: "Attention Is All You Need",
    authors: ["Ashish Vaswani"],
    identifiers: {},
    mentionCount: 2,
    mentionPages: [1, 4],
    mentionContexts: mentions.get(2)?.contexts,
  });
  assert.equal(normalized.mentionContexts?.length, 2);
  assert.equal(normalized.mentionContexts?.[1].page, 4);
});

test("matchSelectionToReferences resolves bracket ranges, Author-Year, DOI, and titles without false positives", () => {
  const references: ItemBaseInfo[] = [
    { number: 1, title: "Deep Residual Learning for Image Recognition", authors: ["Kaiming He"], year: "2016", identifiers: { DOI: "10.1109/cvpr.2016.90" } },
    { number: 2, title: "Attention Is All You Need", authors: ["Ashish Vaswani"], year: "2017", identifiers: { DOI: "10.48550/arxiv.1706.03762" } },
    { number: 3, title: "BERT: Pre-training of Deep Bidirectional Transformers", authors: ["Jacob Devlin"], year: "2019", identifiers: {} },
  ];

  // Bracket range [1-2]
  const m1 = matchSelectionToReferences("prior architectures [1–2] achieved strong accuracy", references);
  assert.deepEqual(m1.map((r) => r.number), [1, 2]);

  // Author-Year
  const m2 = matchSelectionToReferences("introduced by (Vaswani et al., 2017) for translation", references);
  assert.equal(m2.length, 1);
  assert.equal(m2[0].number, 2);

  // DOI selection
  const m3 = matchSelectionToReferences("https://doi.org/10.1109/CVPR.2016.90.", references);
  assert.equal(m3.length, 1);
  assert.equal(m3[0].number, 1);

  // Title selection
  const m4 = matchSelectionToReferences("Pre-training of Deep Bidirectional Transformers", references);
  assert.equal(m4.length, 1);
  assert.equal(m4[0].number, 3);

  // Unrelated prose or bare number should not false-positive
  assert.equal(matchSelectionToReferences("accuracy improved by 2 percent in 2024", references).length, 0);
});

test("registerReaderCitationPopup hooks and unhooks Zotero.Reader cleanly", () => {
  const z: any = Zotero;
  const savedReader = z.Reader;
  const listeners = new Map<string, Function>();
  z.Reader = {
    registerEventListener: (type: string, fn: Function) => { listeners.set(type, fn); },
    unregisterEventListener: (type: string, fn: Function) => { if (listeners.get(type) === fn) listeners.delete(type); },
  };
  try {
    const fakeViews: any = { isDisposed: () => false, getPanes: () => new Set() };
    const dispose = registerReaderCitationPopup(fakeViews);
    assert.equal(listeners.has("renderTextSelectionPopup"), true);
    dispose();
    assert.equal(listeners.has("renderTextSelectionPopup"), false);
  } finally {
    z.Reader = savedReader;
  }
});
