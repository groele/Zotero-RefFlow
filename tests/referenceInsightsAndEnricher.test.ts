import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeBibliographyAnalytics } from "../src/modules/referenceInsights";
import { OpenAlexProvider } from "../src/modules/openalex";
import { enrichReferencesMetadata } from "../src/modules/referenceEnricher";
import { ReferenceModeBar } from "../src/modules/referenceModeBar";
import { computeCommonCitingWorks } from "../src/modules/coCitation";

test("computeBibliographyAnalytics aggregates KPIs, timeline buckets, venues, and authors", () => {
  const sample: ItemBaseInfo[] = [
    {
      title: "Paper 1",
      authors: ["Ashish Vaswani", "Noam Shazeer"],
      year: "2017",
      publicationVenue: "Nature Methods",
      identifiers: { DOI: "10.1038/nmeth.1" },
      isOA: true,
      mentionCount: 4,
      _item: { id: 1 } as any,
    },
    {
      title: "Paper 2",
      authors: ["Vaswani, A."],
      year: "2024",
      publicationVenue: "Nature Methods",
      identifiers: { DOI: "10.1038/nmeth.2" },
      mentionCount: 2,
    },
    {
      title: "Paper 3",
      authors: ["Kaiming He"],
      year: "2012",
      publicationVenue: "CVPR",
      identifiers: {},
      oaUrl: "https://example.org/p3.pdf",
      mentionCount: 1,
    },
  ];

  const stats = computeBibliographyAnalytics(sample);
  assert.equal(stats.total, 3);
  assert.equal(stats.inLibrary, 1);
  assert.equal(stats.oaCount, 2);
  assert.equal(stats.doiCount, 2);
  assert.equal(stats.multiMentionCount, 2);
  assert.equal(stats.retractedCount, 0);
  assert.equal(stats.yearBuckets.reduce((acc, b) => acc + b.count, 0), 3);
  assert.equal(stats.topVenues[0].query, 'venue:"Nature Methods"');
  assert.equal(stats.topVenues[0].count, 2);
  assert.equal(stats.topAuthors[0].query.toLowerCase(), "author:vaswani");
  assert.equal(stats.topAuthors[0].count, 2);
});

test("OpenAlexProvider.hydrateByDOIs batches normalized DOIs in one query and filters unrequested records", async () => {
  const urls: string[] = [];
  const provider = new OpenAlexProvider({
    get: async (url: string) => {
      urls.push(url);
      return {
        results: [
          {
            id: "https://openalex.org/W101",
            doi: "https://doi.org/10.1038/NATURE12373",
            title: "Hydrated Paper One",
            publication_year: 2021,
            primary_location: { source: { display_name: "Nature" } },
            open_access: { is_oa: true, oa_url: "https://example.org/oa1.pdf" },
            cited_by_count: 320,
            is_retracted: false,
          },
          {
            id: "https://openalex.org/W999",
            doi: "https://doi.org/10.9999/unrequested",
            title: "Unrequested Paper",
          },
        ],
      };
    },
  } as any);

  const map = await provider.hydrateByDOIs(["https://doi.org/10.1038/nature12373", "10.1038/NATURE12373"]);
  assert.equal(urls.length, 1);
  assert.equal(map.size, 1);
  const hit = map.get("10.1038/nature12373");
  assert.ok(hit);
  assert.equal(hit.citationCount, 320);
  assert.equal(hit.isOA, true);
  assert.equal(hit.oaUrl, "https://example.org/oa1.pdf");
});

test("enrichReferencesMetadata backfills metrics and missing DOIs while preserving PDF numbering and coordinates", async () => {
  const pdfRefs: ItemBaseInfo[] = [
    {
      number: 1,
      page: 9,
      x: 72,
      y: 412,
      mentionCount: 3,
      mentionPages: [2, 4],
      mentionContexts: [{ page: 2, snippet: "As shown in [1]..." }],
      title: "Hydrated Paper One",
      authors: ["Jane Doe"],
      year: "2021",
      publicationVenue: "Nat.",
      identifiers: { DOI: "10.1038/nature12373" },
      sources: ["PDF"],
    } as any,
    {
      number: 2,
      page: 9,
      x: 72,
      y: 380,
      title: "Attention Is All You Need",
      authors: ["Ashish Vaswani"],
      year: "2017",
      identifiers: {},
      sources: ["PDF"],
    } as any,
  ];

  const fakeViews: any = {
    isDisposed: () => false,
    storage: undefined,
    utils: {
      API: {
        openAlex: {
          hydrateByDOIs: async () =>
            new Map([
              [
                "10.1038/nature12373",
                {
                  openalexId: "https://openalex.org/W101",
                  doi: "10.1038/nature12373",
                  title: "Hydrated Paper One",
                  authors: ["Jane Doe"],
                  year: "2021",
                  venue: "Nature",
                  isOA: true,
                  oaUrl: "https://example.org/oa1.pdf",
                  citationCount: 450,
                  isRetracted: false,
                },
              ],
            ]),
        },
        resolveWork: async (title: string) =>
          title.includes("Attention")
            ? { doi: "10.48550/arXiv.1706.03762", citationCount: 98000, isOA: true, oaUrl: "https://arxiv.org/pdf/1706.03762.pdf", venue: "NeurIPS" }
            : undefined,
      },
    },
  };

  const res = await enrichReferencesMetadata(fakeViews, undefined, pdfRefs);
  assert.equal(res.enrichedCount, 2);
  assert.equal(res.doiResolvedCount, 1);
  assert.equal(res.oaFoundCount, 2);

  // Verify exact PDF order, numbering, coordinates, and mention contexts are untouched
  assert.equal(pdfRefs[0].number, 1);
  assert.equal(pdfRefs[0].page, 9);
  assert.equal(pdfRefs[0].y, 412);
  assert.equal(pdfRefs[0].mentionContexts?.[0].page, 2);
  assert.equal((pdfRefs[0] as any).citationCount, 450);
  assert.equal(pdfRefs[0].publicationVenue, "Nature");
  assert.deepEqual(pdfRefs[0].sources, ["PDF", "OpenAlex"]);

  assert.equal(pdfRefs[1].number, 2);
  assert.equal(pdfRefs[1].identifiers.DOI, "10.48550/arxiv.1706.03762");
  assert.equal((pdfRefs[1] as any).citationCount, 98000);
});

test("computeCommonCitingWorks prioritizes seed overlap then publication recency with seed indices", () => {
  const frontier = computeCommonCitingWorks([
    {
      itemID: 10,
      title: "Seed One",
      references: [
        { title: "Frontier 2026", year: "2026", identifiers: { DOI: "10.1000/f2026" }, citationCount: 5 } as any,
        { title: "Older 2022", year: "2022", identifiers: { DOI: "10.1000/f2022" }, citationCount: 200 } as any,
      ],
    },
    {
      itemID: 20,
      title: "Seed Two",
      references: [
        { title: "Frontier 2026", year: "2026", identifiers: { DOI: "10.1000/f2026" }, citationCount: 5 } as any,
        { title: "Older 2022", year: "2022", identifiers: { DOI: "10.1000/f2022" }, citationCount: 200 } as any,
      ],
    },
  ]);

  assert.equal(frontier.length, 2);
  assert.equal(frontier[0].reference.title, "Frontier 2026");
  assert.deepEqual(frontier[0].seedIndices, [1, 2]);
  assert.equal(frontier[1].reference.title, "Older 2022");
});

test("enrichReferencesMetadata runs Stage 2 with bounded concurrency and preserves cache metadata", async () => {
  let inflight = 0;
  let maxInflight = 0;
  let savedPayload: any;
  const storage = new Map<string, any>([
    ["pdf", {
      schema: 4,
      signature: "sig-1",
      savedAt: Date.now(),
      references: [],
      attempts: ["PDF: 5"],
      sourceEvidence: { source: "PDF", count: 5, partial: true, expected: 10 },
      snapshot: { source: "PDF", partial: true, expected: 10, status: "partial" },
    }],
  ]);

  const fakeViews: any = {
    isDisposed: () => false,
    pdfCacheSignature: async () => "sig-1",
    storage: {
      getAsync: async (_p: any, k: string) => storage.get(k),
      set: async (_p: any, k: string, v: any) => { savedPayload = v; storage.set(k, v); },
    },
    utils: {
      API: {
        resolveWork: async (title: string) => {
          inflight++;
          maxInflight = Math.max(maxInflight, inflight);
          await new Promise((r) => setTimeout(r, 15));
          inflight--;
          return { doi: `10.1000/${title.slice(-1)}`, oaUrl: "https://oa.example/pdf" };
        },
      },
    },
  };

  const refs: any[] = Array.from({ length: 6 }, (_, i) => ({
    title: `Paper Title Long Enough ${i + 1}`,
    authors: ["Author"],
    year: "2023",
  }));

  const summary = await enrichReferencesMetadata(fakeViews, { id: 1 } as any, refs);
  assert.equal(summary.doiResolvedCount, 6);
  assert.ok(maxInflight > 1 && maxInflight <= 3, `expected bounded concurrency 2..3, got ${maxInflight}`);
  assert.equal(savedPayload.snapshot.partial, true);
  assert.equal(savedPayload.snapshot.expected, 10);
  assert.deepEqual(savedPayload.attempts, ["PDF: 5"]);
  assert.deepEqual(savedPayload.sourceEvidence, { source: "PDF", count: 5, partial: true, expected: 10 });
});

test("ReferenceModeBar.cancelEnrich aborts active runEnrich", async () => {
  let capturedSignal: AbortSignal | undefined;
  const attrs = new Map<string, string>([
    ["data-refflow-item-id", "42"],
    ["data-refflow-type", "References"],
  ]);
  const makeEl = (): any => ({
    className: "",
    textContent: "",
    title: "",
    hidden: false,
    disabled: false,
    dataset: {},
    classList: { toggle: () => {} },
    setAttribute: () => {},
    addEventListener: () => {},
    append: () => {},
  });
  const doc: any = { createElement: makeEl };
  const label = makeEl();
  const cancelBtn = makeEl();
  const body: any = {
    isConnected: true,
    ownerDocument: doc,
    references: [{ title: "Long Paper Title Without DOI", authors: ["Lin"], year: "2024" }],
    getAttribute: (k: string) => attrs.get(k) || "",
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    hasAttribute: () => false,
    querySelector: (sel: string) => (sel === "#reference-num" ? label : sel === "#refflow-cancel" ? cancelBtn : undefined),
  };
  const fakeViews: any = {
    isDisposed: () => false,
    getPendingImports: () => new Map(),
    utils: {
      API: {
        resolveWork: async (_t: string, _a: string, _y: string, signal?: AbortSignal) => {
          capturedSignal = signal;
          await new Promise<void>((resolve) => {
            if (signal?.aborted) return resolve();
            signal?.addEventListener("abort", () => resolve(), { once: true });
          });
          return undefined;
        },
      },
    },
  };
  const bar = new ReferenceModeBar({
    views: fakeViews,
    body,
    resetPane: () => {},
    toggleInsights: () => {},
    isInsightsOpen: () => false,
    onEnriched: async () => {},
  });

  const runPromise = bar.runEnrich();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(bar.isEnriching(), true);
  assert.equal(capturedSignal?.aborted, false);
  bar.cancelEnrich();
  await runPromise;
  assert.equal(capturedSignal?.aborted, true);
  assert.equal(bar.isEnriching(), false);
});
