import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { rememberProviderRetraction, applyRowLibraryMatch, appendCardMetadataBadges } from "../src/modules/referenceCardBadges";
import { ReferenceInsightsDrawer } from "../src/modules/referenceInsights";
import { loadOrFetchReferences } from "../src/modules/multiItemActions";
import BatchResults from "../src/modules/batchResults";
import { collectInTextMentions, navigateToPdfPage, buildCitationHighlightQuery } from "../src/modules/readerNavigation";
import { referenceData } from "../src/modules/referenceData";

function createMockElement(tag: string, doc?: any): any {
  const attrs = new Map<string, string>();
  const children: any[] = [];
  const listeners = new Map<string, Array<(ev: any) => any>>();
  const classes = new Set<string>();
  const node: any = {
    tagName: tag.toUpperCase(),
    get className() { return [...classes].join(" "); },
    set className(val: string) { classes.clear(); for (const c of String(val || "").split(/\s+/).filter(Boolean)) classes.add(c); },
    classList: {
      add: (...names: string[]) => names.forEach((n) => classes.add(n)),
      remove: (...names: string[]) => names.forEach((n) => classes.delete(n)),
      toggle: (n: string, force?: boolean) => { const on = force === undefined ? !classes.has(n) : force; if (on) classes.add(n); else classes.delete(n); },
      contains: (n: string) => classes.has(n),
    },
    style: {},
    dataset: {},
    textContent: "",
    title: "",
    disabled: false,
    hidden: false,
    open: false,
    tabIndex: 0,
    isConnected: true,
    children,
    ownerDocument: doc,
    setAttribute: (k: string, v: string) => attrs.set(k, String(v)),
    getAttribute: (k: string) => (attrs.has(k) ? attrs.get(k)! : null),
    hasAttribute: (k: string) => attrs.has(k),
    removeAttribute: (k: string) => attrs.delete(k),
    append: (...nodes: any[]) => { for (const n of nodes) { if (n && typeof n === "object") n.parentElement = node; children.push(n); } },
    prepend: (...nodes: any[]) => { for (const n of nodes) { if (n && typeof n === "object") n.parentElement = node; } children.unshift(...nodes); },
    before: (...nodes: any[]) => { children.unshift(...nodes); },
    after: (...nodes: any[]) => { children.push(...nodes); },
    replaceChildren: (...nodes: any[]) => { children.length = 0; node.append(...nodes); },
    remove: () => { node.isConnected = false; },
    addEventListener: (ev: string, fn: (e: any) => any) => { const list = listeners.get(ev) || []; list.push(fn); listeners.set(ev, list); },
    dispatchEvent: async (ev: any) => {
      for (const fn of listeners.get(ev.type) || []) await fn({ preventDefault: () => {}, stopPropagation: () => {}, ...ev });
    },
    querySelector: (sel: string): any => node.querySelectorAll(sel)[0] || null,
    querySelectorAll: (sel: string): any[] => {
      const out: any[] = [];
      const walk = (cur: any) => {
        for (const ch of cur.children || []) {
          if (!ch || typeof ch !== "object") continue;
          const matchClass = sel.startsWith(".") && ch.classList?.contains(sel.slice(1));
          const matchAttr = sel.startsWith("[") && sel.endsWith("]") && (() => {
            const inner = sel.slice(1, -1);
            const eq = inner.indexOf("=");
            if (eq < 0) return ch.hasAttribute?.(inner);
            const key = inner.slice(0, eq);
            const val = inner.slice(eq + 1).replace(/^["']|["']$/g, "");
            if (key === "data-batch-action") return ch.dataset?.batchAction === val;
            return ch.getAttribute?.(key) === val;
          })();
          const matchId = sel.startsWith("#") && ch.id === sel.slice(1);
          if (matchClass || matchAttr || matchId) out.push(ch);
          walk(ch);
        }
      };
      walk(node);
      return out;
    },
    focus: () => {},
  };
  return node;
}

function createMockDoc(): any {
  const doc: any = {
    defaultView: globalThis,
    createElement: (tag: string) => createMockElement(tag, doc),
    createElementNS: (_ns: string, tag: string) => createMockElement(tag, doc),
  };
  return doc;
}

test("Task 1a: rememberProviderRetraction preserves enriched retraction across applyRowLibraryMatch", () => {
  const doc = createMockDoc();
  const row = doc.createElement("div");
  const desc = doc.createElement("div");
  desc.className = "reference-description";
  row.append(desc);

  const ref: ItemBaseInfo = {
    title: "Enriched Retracted Paper",
    authors: ["Doe, J."],
    identifiers: { DOI: "10.1000/retracted" },
  };
  const providerRetractions = new WeakMap<ItemBaseInfo, ItemBaseInfo["retraction"]>();
  rememberProviderRetraction(providerRetractions, ref);
  assert.equal(providerRetractions.get(ref), undefined);

  // Simulate post-load enrichment setting retraction
  ref.enriched = true;
  ref.retraction = { isRetracted: true, checked: true, reason: "OpenAlex retraction flag" };
  rememberProviderRetraction(providerRetractions, ref);

  const prevLibraries = (Zotero as any).Libraries;
  (Zotero as any).Libraries = { get: () => ({ editable: true }) };
  try {
    const mockViews: any = {
      utils: { API: { retractionChecker: { checkLocal: () => undefined } } },
    };
    const parent: any = { id: 1, libraryID: 1, deleted: false };
    applyRowLibraryMatch(row, ref, parent, undefined, mockViews, providerRetractions);

    assert.equal(ref.retraction?.isRetracted, true);
    assert.ok(row.querySelector(".reference-retracted"));
  } finally {
    (Zotero as any).Libraries = prevLibraries;
  }
});

test("Task 1b: ReferenceInsightsDrawer renders clickable retracted filter alert", async () => {
  const doc = createMockDoc();
  const toggled: string[] = [];
  const drawer = new ReferenceInsightsDrawer(
    doc,
    () => "",
    (token) => toggled.push(token),
  );
  drawer.sync([
    {
      title: "Bad Paper",
      authors: ["Smith, A."],
      identifiers: {},
      retraction: { isRetracted: true, checked: true, reason: "Retracted" },
    },
  ]);
  drawer.toggle(true);
  const alertBtn = drawer.root?.querySelector(".refflow-retracted-alert");
  assert.ok(alertBtn, "Retracted alert button should render when retractedCount > 0");
  await alertBtn.dispatchEvent({ type: "click" });
  assert.deepEqual(toggled, ["retracted:true"]);
});

test("Task 2: loadOrFetchReferences persists to References-Auto only when mayPersist is true", async () => {
  const writes: Array<{ key: string; value: any }> = [];
  const item: any = {
    id: 42,
    getField: () => "Test",
    getCreators: () => [],
    getAttachments: () => [],
  };
  const views: any = {
    isDisposed: () => false,
    mayPersist: (res: any) => Boolean(res?.source && res.source !== "Error"),
    pdfCacheSignature: async () => "pdf-sig-1",
    pdfAttachment: async () => ({ id: 101, isPDFAttachment: () => true }),
    pdf: {
      readReferences: async () => [{ title: "Ref 1", authors: [], identifiers: {} }],
      diagnostic: () => ({}),
    },
    pdfReferences: async () => ({
      references: [{ title: "Ref 1", authors: [], identifiers: {} }],
      source: "PDF",
      status: "ok",
    }),
    onlineReferences: async () => ({
      references: [{ title: "Ref 1", authors: [], identifiers: {} }],
      source: "Crossref",
      status: "ok",
    }),
    utils: {
      API: {
        crossref: { getReferences: async () => ({ references: [] }) },
        openalex: { getReferences: async () => ({ references: [] }) },
        semanticScholar: { getReferences: async () => ({ references: [] }) },
      },
    },
    storage: {
      getAsync: async () => undefined,
      set: async (_it: any, key: string, value: any) => { writes.push({ key, value }); },
    },
  };
  const label = createMockDoc().createElement("span");
  const controller = new AbortController();
  const refs = await loadOrFetchReferences(views, item, controller.signal, label);
  assert.equal(refs.length, 1);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].key, "References-Auto");
});

test("Task 3: BatchResults shows rollback button on full success and invokes rollbackReferences + invalidation", async () => {
  const doc = createMockDoc();
  const body = doc.createElement("div");
  body.setAttribute("data-refflow-item-id", "77");
  const label = doc.createElement("span");
  label.id = "reference-num";
  body.append(label);
  const grid = doc.createElement("div");
  body.append(grid);

  let invalidated = 0;
  body._cards = { invalidateLibraryMatches: () => { invalidated++; } };

  const rollbacks: Array<{ parentID: number; batchID: string }> = [];
  const views: any = {
    importReferences: async () => ({
      importedCount: 2,
      existingCount: 0,
      failedCount: 0,
      downloadFailedCount: 0,
      cancelled: false,
      batchId: "batch-xyz",
      failures: [],
    }),
    rollbackReferences: async (p: any, batchID: string) => {
      rollbacks.push({ parentID: p.id, batchID });
      return 2;
    },
    utils: { copyText: () => {} },
  };

  const br = new BatchResults(views, body, grid);
  const parent: any = { id: 77, libraryID: 1, deleted: false };
  await br.run(parent, [{ title: "R1", authors: [], identifiers: {} }], {});

  const panel = body.querySelector(".refflow-batch-results");
  assert.ok(panel);
  const rollbackBtn = panel.querySelector('[data-batch-action="rollback"]');
  assert.ok(rollbackBtn, "Rollback button should be shown when batchId is present even with 0 failures");
  await rollbackBtn.dispatchEvent({ type: "click" });
  assert.deepEqual(rollbacks, [{ parentID: 77, batchID: "batch-xyz" }]);
  assert.equal(invalidated, 1);
  assert.equal(rollbackBtn.hidden, true);
});

test("Task 4: collectInTextMentions & referenceData retain >5 contexts and navigateToPdfPage highlights citation", async () => {
  const lines = [];
  for (let p = 1; p <= 8; p++) {
    lines.push({ page: p, y: 700 - p * 10, text: `Section ${p} discusses prior work [1] in detail.` });
  }
  lines.push({ page: 9, y: 700, text: "References" });
  lines.push({ page: 9, y: 680, text: "[1] Author A. Foundational Work. 2024." });

  const mentions = collectInTextMentions(lines, [{ text: "[1] Author A. Foundational Work. 2024.", number: 1, page: 9, y: 680 }]);
  const info = mentions.get(0)!;
  assert.equal(info.contexts.length, 8);
  assert.equal(info.pages.length, 8);

  const sanitized = referenceData({
    title: "Foundational Work",
    authors: ["Author A"],
    identifiers: {},
    mentionCount: info.count,
    mentionPages: info.pages,
    mentionContexts: info.contexts,
  });
  assert.equal(sanitized.mentionContexts?.length, 8);

  // Same-page multiple mentions with distinct y-coordinates + findBar highlighting
  const doc = createMockDoc();
  const metadata = doc.createElement("div");
  const row = doc.createElement("div");
  const scrolled: any[] = [];
  const dispatched: string[] = [];
  const findField = { value: "" };
  const mockReader = {
    itemID: 10,
    _internalReader: {
      _primaryView: {
        _iframeWindow: {
          PDFViewerApplication: {
            pdfViewer: { scrollPageIntoView: (opts: any) => scrolled.push(opts) },
            findBar: { findField, dispatchEvent: (t: string) => dispatched.push(`${t}:${findField.value}`) },
          },
        },
      },
    },
  };
  const mockViews: any = {
    utils: { getReader: () => mockReader },
    pdfAttachment: async () => ({ id: 10 }),
  };

  const multiSamePageRef: ItemBaseInfo = {
    number: 12,
    title: "Target",
    authors: ["Smith"],
    identifiers: {},
    mentionCount: 2,
    mentionPages: [3],
    mentionContexts: [
      { page: 3, y: 600, snippet: "First mention [12] on page 3." },
      { page: 3, y: 240, snippet: "Second mention [12] lower on page 3." },
    ],
  };

  appendCardMetadataBadges(doc, metadata, row, multiSamePageRef, mockViews, () => ({ id: 1 } as any));
  const badge = metadata.querySelector(".reference-mention-badge");
  assert.ok(badge);
  await badge.dispatchEvent({ type: "click" });
  await badge.dispatchEvent({ type: "click" });
  await Promise.resolve();

  assert.equal(scrolled.length, 2);
  assert.equal(scrolled[0].destArray[3], 624);
  assert.equal(scrolled[1].destArray[3], 264);
  assert.deepEqual(dispatched, [":[12]", ":[12]"]);

  assert.equal(buildCitationHighlightQuery({ authors: ["Vaswani, A."], year: "2017", identifiers: {} }, "As shown by Vaswani et al., 2017 in experiments"), "Vaswani et al., 2017");
  const ok = await navigateToPdfPage(mockViews, { id: 1 } as any, 3, doc.defaultView, { y: 300, highlightQuery: "Vaswani et al., 2017" });
  assert.equal(ok, true);
  assert.equal(findField.value, "Vaswani et al., 2017");
});
