import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { RefFlowProgress } from "../src/utils/progressWindow";

function nativeHarness(run: (events: unknown[], owner: object) => void) {
  const host = Zotero as any;
  const saved = { ProgressWindow: host.ProgressWindow, ProgressWindowSet: host.ProgressWindowSet, logError: host.logError };
  const events: unknown[] = [], owner = {};
  host.ProgressWindowSet = { closeAll: () => assert.fail("closed an unrelated popup") };
  host.logError = (error: Error) => events.push(error.message);
  host.ProgressWindow = class {
    constructor(options: any) { events.push(options.window); }
    changeHeadline(text: string) { events.push(text); }
    show() { events.push("show"); return true; }
    startCloseTimer(ms: number) { events.push(ms); }
    close() { events.push("closed"); }
    ItemProgress = class {
      constructor(type: string, text: string) { events.push([type, text]); }
      setProgress(value: number) { events.push(value); }
      setText(text: string) { events.push(text); }
      setError() { events.push("failed"); }
      get _image() { throw new Error("read a private icon"); }
    };
  };
  try { run(events, owner); }
  finally { RefFlowProgress.shutdown(); Object.assign(host, saved); }
}

test("native progress is scoped to its owner and cannot update after cancellation", () => {
  nativeHarness((events, owner) => {
    const controller = new AbortController();
    const popup = new RefFlowProgress("Import", { window: owner as Window, signal: controller.signal, closeTime: -1 })
      .createLine({ text: "Start", progress: 0 }).show();
    popup.changeLine({ text: "Working", progress: 25 });
    controller.abort();
    popup.changeHeadline("Too late").changeLine({ text: "Late" }).startCloseTimer(4000);
    RefFlowProgress.shutdown();
    assert.deepEqual(events, [owner, "Import", ["journalArticle", "Start"], 0, "show", "Working", 25, "closed"]);
  });
});

test("native progress finishes with host feedback and skips a pre-cancelled job", () => {
  nativeHarness((events, owner) => {
    new RefFlowProgress("Cancelled", { signal: AbortSignal.abort() }).createLine({}).show();
    new RefFlowProgress("Summary", { window: owner as Window }).createLine({ text: "Result", type: "success" }).show();
    new RefFlowProgress("Graph", { window: owner as Window, closeTime: -1 }).createLine({ type: "fail" }).show();
    RefFlowProgress.shutdown();
    assert.deepEqual(events, [owner, "Summary", ["journalArticle", "Result"], 100, "show", 5000,
      owner, "Graph", ["journalArticle", ""], "failed", "show", "closed"]);
  });
});

test("a host popup failure does not abort the caller's data operation", () => {
  nativeHarness(events => {
    (Zotero as any).ProgressWindow = class { constructor() { throw new Error("window gone"); } };
    new RefFlowProgress("Import").createLine({ text: "Start" }).show().changeLine({ type: "success" }).startCloseTimer(4000);
    assert.deepEqual(events, ["window gone"]);
  });
});
