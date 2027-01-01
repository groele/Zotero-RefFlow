if (!/refflow-z10-release-/.test(Zotero.DataDirectory.dir)) throw Error("Isolated library required");
const report = { version: Zotero.version, passed: 0, failed: 0, checks: [], finished: false };
const check = (ok, name) => {
  if (!ok) throw Error(name);
  report.passed++;
  report.checks.push(name);
};
const original = Zotero.HTTP.request;
const client = Zotero.ZoteroRefFlow.views.utils.API.requests;
try {
  for (const mode of ["query", "cookie", "header"]) {
    const origin = "https://" + mode + ".invalid";
    let sent = 0;
    Zotero.HTTP.request = async (method, url, opts) => {
      if (!url.startsWith(origin + "/")) throw Error("External traffic disabled in fixture");
      if (++sent === 1) return { status: 429, getResponseHeader: key => key === "Retry-After" ? "120" : null };
      return { status: 200, response: "ok" };
    };
    const lookup = (path, value) => client.get(origin + "/" + path
      + (mode === "query" ? "?api_key=" + value : ""), "json",
      mode === "cookie" ? { Cookie: "session=" + value } : mode === "header" ? { "x-api-key": value } : {});
    await lookup("first", "fixture-a");
    check(await lookup("next", "fixture-a") === undefined && sent === 1, mode + " cooldown");
    check(!JSON.stringify(client.lastFailure).includes("fixture-a"), mode + " diagnostic privacy");
    check(await lookup("next", "fixture-b") === "ok", mode + " new account");
    check(await client.get(origin + "/public") === "ok", mode + " public access");
    const c = new window.AbortController();
    c.abort();
    await client.get(origin + "/cancelled", "json", {}, c.signal);
    check(sent === 3, mode + " cancellation");
  }
} catch (error) {
  report.failed++;
  report.error = String(error);
} finally {
  Zotero.HTTP.request = original;
  client.clearCache();
  report.finished = true;
  await Zotero.File.putContentsAsync(cfg.output, JSON.stringify(report, null, 2));
}
