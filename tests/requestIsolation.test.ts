import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import Requests from "../src/modules/requests";
import { markFresh } from "../src/modules/cachePolicy";
import { requestAttempt } from "../src/modules/requestAttempt";

test("a cancelled attempt does not start a native request or report a timeout", async () => {
  const original = Zotero.HTTP.request;
  let calls = 0;
  Zotero.HTTP.request = (async () => { calls++; return { status: 200 }; }) as any;
  try {
    const c = new AbortController();
    c.abort();
    await assert.rejects(requestAttempt("GET", "https://abort.fixture/", {}, 100, c.signal, () => assert.fail()), { name: "AbortError" });
    assert.equal(calls, 0);
  } finally { Zotero.HTTP.request = original; }
});

for (const mode of ["query", "cookie"]) {
  test(mode + " cooldown applies only to the same credential across paths", async () => {
    const original = Zotero.HTTP.request;
    const client = new Requests({ budgetMs: 300 });
    let calls = 0;
    Zotero.HTTP.request = (async () => ++calls === 1
      ? { status: 429, getResponseHeader: () => "90" }
      : { status: 200, response: "ok" }) as any;
    const get = (path: string, credential: string) => client.get("https://" + mode + ".fixture/" + path
      + (mode === "query" ? "?api_key=" + credential : ""), "json",
      mode === "cookie" ? { Cookie: "account=" + credential } : {});
    try {
      await get("one", "test-a");
      assert.equal(await get("two", "test-a"), undefined);
      assert.equal(calls, 1);
      assert.doesNotMatch(JSON.stringify(client.lastFailure), /test-a/);
      assert.equal(await get("three", "test-b"), "ok");
      assert.equal(await client.get("https://" + mode + ".fixture/public"), "ok");
      assert.equal(calls, 3);
    } finally { client.dispose(); Zotero.HTTP.request = original; }
  });
}

for (const method of ["get", "post"] as const) {
  test(method + " refresh isolates an older flight but coalesces simultaneous refreshes", async () => {
    const original = Zotero.HTTP.request;
    const client = new Requests();
    const refresh = new AbortController();
    markFresh(refresh.signal);
    const replies: Array<(result: any) => void> = [];
    Zotero.HTTP.request = (() => new Promise(resolve => replies.push(resolve))) as any;
    const url = "https://fresh.fixture/" + method;
    const call = (signal?: AbortSignal) => method === "get"
      ? client.get(url, "json", {}, signal)
      : client.post(url, { q: "q" }, "json", {}, signal);
    try {
      const old = call(), next = call(refresh.signal), twin = call(refresh.signal);
      await Promise.resolve();
      assert.equal(replies.length, 2);
      replies[1]({ status: 200, response: { revision: 2 } });
      assert.deepEqual(await next, { revision: 2 });
      assert.deepEqual(await twin, { revision: 2 });
      replies[0]({ status: 200, response: { revision: 1 } });
      assert.deepEqual(await old, { revision: 1 });
      assert.deepEqual(await call(), { revision: 2 });
      assert.equal(replies.length, 2);
    } finally {
      client.dispose();
      Zotero.HTTP.request = original;
    }
  });
}

test("concurrent 429 responses cannot shorten a cooldown or expose server text", async () => {
  const original = Zotero.HTTP.request;
  const client = new Requests({ budgetMs: 300 });
  const url = "https://limited.fixture/";
  let calls = 0;
  Zotero.HTTP.request = (async () => {
    const wait = ++calls === 1 ? "60" : "1";
    return { status: 429, response: { message: "echo secret-token" },
      getResponseHeader: (name: string) => name === "Retry-After" ? wait : null };
  }) as any;
  try {
    await Promise.all([client.get(url + "one"), client.get(url + "two")]);
    await client.get(url + "three");
    assert.equal(calls, 2);
    assert.ok(client.lastFailure!.retryAfterMs! > 50000);
    assert.doesNotMatch(JSON.stringify(client.lastFailure), /secret-token/);
  } finally { client.dispose(); Zotero.HTTP.request = original; }
});

test("a backoff does not occupy the only network slot for an unrelated provider", async () => {
  const original = Zotero.HTTP.request;
  const client = new Requests({ maxConcurrent: 1, retryDelayMs: 100, budgetMs: 2000 });
  const order: string[] = [];
  Zotero.HTTP.request = (async (_: string, url: string) => {
    order.push(new URL(url).hostname);
    return order.length === 1 ? { status: 503 } : { status: 200, response: "ok" };
  }) as any;
  try {
    const result = await Promise.all([client.get("https://busy.fixture"), client.get("https://free.fixture")]);
    assert.deepEqual(result, ["ok", "ok"]);
    assert.deepEqual(order, ["busy.fixture", "free.fixture", "busy.fixture"]);
  } finally { client.dispose(); Zotero.HTTP.request = original; }
});

test("transport error diagnostics contain neither raw exceptions nor URL credentials", async () => {
  const original = Zotero.HTTP.request;
  const client = new Requests();
  Zotero.HTTP.request = (async () => { throw Object.assign(Error("secret-token"), { status: 403 }); }) as any;
  try {
    await client.get("https://private.fixture/search?key=secret-token");
    assert.equal(client.lastFailure?.status, 403);
    assert.doesNotMatch(JSON.stringify(client.lastFailure), /secret-token/);
  } finally { client.dispose(); Zotero.HTTP.request = original; }
});
