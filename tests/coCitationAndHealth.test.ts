import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildProbeRequest, probeServiceHealth } from "../src/modules/serviceHealth";
import { computeSharedReferences } from "../src/modules/coCitation";

test("serviceHealth builds authenticated Semantic Scholar and OpenAlex probe requests", () => {
  const z: any = Zotero;
  const saved = z.Prefs;
  const store = new Map<string, string>([
    ["refflow.semanticScholarKey", "s2-secret"],
    ["refflow.openAlexKey", "oa-secret"],
    ["refflow.unpaywallEmail", "researcher@example.edu"],
  ]);
  z.Prefs = { get: (k: string) => store.get(k) };
  try {
    const s2 = buildProbeRequest("semanticscholar");
    assert.equal(s2.authenticated, true);
    assert.equal(s2.headers["x-api-key"], "s2-secret");
    assert.match(s2.url, /^https:\/\/api\.semanticscholar\.org\/graph\/v1\//);

    const oa = buildProbeRequest("openalex");
    assert.equal(oa.authenticated, true);
    assert.match(oa.url, /api_key=oa-secret/);

    const up = buildProbeRequest("unpaywall");
    assert.equal(up.authenticated, true);
    assert.match(up.url, /email=researcher%40example\.edu/);
  } finally {
    z.Prefs = saved;
  }
});

test("serviceHealth classifies 200, 429, and 403 responses accurately", async () => {
  const ok = await probeServiceHealth("semanticscholar", {
    transport: { fetch: async () => ({ status: 200, ok: true }) },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.code, "ok");

  const limited = await probeServiceHealth("openalex", {
    transport: { fetch: async () => ({ status: 429, ok: false }) },
  });
  assert.equal(limited.ok, false);
  assert.equal(limited.code, "rate-limited");

  const unauth = await probeServiceHealth("semanticscholar", {
    transport: { fetch: async () => ({ status: 403, ok: false }) },
  });
  assert.equal(unauth.ok, false);
  assert.equal(unauth.code, "unauthorized");
});

test("computeSharedReferences aggregates co-cited works across papers and merges richer metadata", () => {
  const shared = computeSharedReferences([
    {
      itemID: 1,
      title: "Paper A",
      references: [
        { title: "Foundational Work", year: "2020", identifiers: { DOI: "10.1000/foundational" } },
        { title: "Foundational Work", year: "2020", identifiers: { DOI: "10.1000/foundational" } }, // duplicate in same paper
        { title: "Only In A", year: "2021", identifiers: { DOI: "10.1000/only-a" } },
      ],
    },
    {
      itemID: 2,
      title: "Paper B",
      references: [
        { title: "Foundational Work", year: "2020", identifiers: { DOI: "10.1000/foundational" }, isOA: true, oaUrl: "https://example.org/oa.pdf" },
        { title: "Second Shared", year: "2019", identifiers: { DOI: "10.1000/second" } },
      ],
    },
    {
      itemID: 3,
      title: "Paper C",
      references: [
        { title: "Foundational Work", year: "2020", identifiers: { DOI: "10.1000/foundational" } },
        { title: "Second Shared", year: "2019", identifiers: { DOI: "10.1000/second" } },
      ],
    },
  ]);

  assert.equal(shared.length, 2);
  assert.equal(shared[0].citedByCount, 3);
  assert.equal(shared[0].reference.oaUrl, "https://example.org/oa.pdf");
  assert.deepEqual(shared[0].citedByItemIDs, [1, 2, 3]);
  assert.equal(shared[1].citedByCount, 2);
});
