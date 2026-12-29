import assert from "node:assert/strict";
import { test } from "node:test";
import { affectedRoot, changeSource, inspectWindow, loadCatalog } from "../src/utils/fluentSource";

function fixture(translate: () => Promise<void> = async () => { throw undefined; }) {
  const events: string[] = [];
  const node = { isConnected: true };
  const l10n = {
    ready: Promise.resolve(),
    formatMessages: async () => Array(4).fill(null),
    translateRoots: translate,
    disconnectRoot(el: unknown) { assert.equal(el, node); events.push("disconnect"); },
    connectRoot(el: unknown, translate: boolean) {
      assert.equal(el, node);
      assert.equal(translate, false);
      events.push("connect");
    }
  };
  return { events, node, l10n, doc: { l10n, documentElement: node, querySelector: () => node } as any };
}

test("all application locales get a complete catalogue while each source file is read once", async () => {
  const reads: string[] = [];
  const files = await loadCatalog(["en-US", "zh-CN", "it", "zh-TW", "fr-FR", "fr-FR"], async path => {
    reads.push(path); return path;
  });
  assert.equal(files.length, 10);
  assert.equal(reads.length, 6);
  assert.equal(new Set(reads).size, 6);
  assert.equal(files.find(file => file.path.endsWith("zh-TW/refflow-addon.ftl"))?.source, "fluent/zh-CN/refflow-addon.ftl");
  assert.equal(files.find(file => file.path.endsWith("it/refflow-preferences.ftl"))?.source, "fluent/it-IT/refflow-preferences.ftl");
  assert.equal(files.find(file => file.path.endsWith("fr-FR/refflow-addon.ftl"))?.source, "fluent/en-US/refflow-addon.ftl");
  await assert.rejects(loadCatalog(["en-US"], async () => "  "), /Empty RefFlow/);
});

test("healthy, disconnected, partially translated and closing roots are not touched", async () => {
  const healthy = fixture(async () => {});
  assert.equal(await affectedRoot(healthy.doc), undefined);
  const partial = fixture();
  partial.l10n.formatMessages = async () => [null, {}, null, null];
  assert.equal(await affectedRoot(partial.doc), undefined);
  const closed = fixture();
  closed.node.isConnected = false;
  assert.equal(await affectedRoot(closed.doc), undefined);
  const missingControl = fixture();
  missingControl.doc.querySelector = () => null;
  assert.equal(await affectedRoot(missingControl.doc), undefined);
  const detached = fixture(async () => { detached.node.isConnected = false; throw undefined; });
  assert.equal(await affectedRoot(detached.doc), undefined);
  for (const item of [healthy, partial, closed, missingControl, detached]) assert.deepEqual(item.events, []);
});

test("unrelated Fluent failures propagate", async () => {
  const { doc, events } = fixture(async () => { throw new Error("broken translation"); });
  await assert.rejects(affectedRoot(doc), /broken translation/);
  assert.deepEqual(events, []);
});

test("an unloading window cannot hold another window's translation setup open", async () => {
  const a = fixture(), b = fixture();
  const host = (doc: unknown) => Object.assign(new EventTarget(), { document: doc, closed: false, AbortController });
  const first = host(a.doc), second = host(b.doc);
  a.l10n.ready = new Promise<void>(() => {});
  const pending = Promise.all([inspectWindow(first as any), inspectWindow(second as any)]);
  first.closed = true;
  first.dispatchEvent(new Event("unload"));
  const [closed, remaining] = await pending;
  assert.equal(closed, undefined);
  assert.equal(remaining?.node, b.node);
  assert.equal(remaining?.l10n, b.l10n);
});

test("only affected windows are isolated during each synchronous source change", async () => {
  const a = fixture(), b = fixture();
  const roots = [(await affectedRoot(a.doc))!, (await affectedRoot(b.doc))!];
  changeSource(roots, () => {
    assert.deepEqual(a.events, ["disconnect"]);
    assert.deepEqual(b.events, ["disconnect"]);
  });
  assert.throws(() => changeSource(roots, () => { throw new Error("registration failed"); }), /registration failed/);
  for (const window of [a, b]) assert.deepEqual(window.events, ["disconnect", "connect", "disconnect", "connect"]);
});

test("one failed observer does not strand any other affected window", async () => {
  const a = fixture(), b = fixture();
  const roots = [(await affectedRoot(a.doc))!, (await affectedRoot(b.doc))!];
  b.l10n.connectRoot = () => { throw new Error("window closed"); };
  assert.throws(() => changeSource(roots, () => {}), /restore native Fluent observers/);
  assert.deepEqual(a.events, ["disconnect", "connect"]);
  b.l10n.disconnectRoot = () => { throw new Error("detachment failed"); };
  assert.throws(() => changeSource(roots, () => assert.fail("must not change source")), /detachment failed/);
  assert.deepEqual(a.events, ["disconnect", "connect", "disconnect", "connect"]);
});
