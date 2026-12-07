import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import type { SharedReferenceEntry } from "./coCitation";
import { formatReferences } from "./referenceExport";
import BatchImporter from "./batchImporter";
import { importSummaryText } from "./importErrors";

const OVERLAY_ID = "refflow-cocitation-overlay";
const STYLE_ID = "refflow-cocitation-style";

function ensureDialogStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${OVERLAY_ID}{position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.42);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:20px;}
    .zrf-cc-dialog{width:min(780px,92vw);max-height:84vh;display:flex;flex-direction:column;gap:10px;padding:16px 18px;border-radius:10px;background:var(--material-background,light-dark(#ffffff,#1f2328));color:var(--fill-primary,light-dark(#1f2328,#eeeeee));border:1px solid var(--material-border,color-mix(in srgb,currentColor 18%,transparent));box-shadow:0 20px 52px rgba(0,0,0,.28);font-family:system-ui,"Microsoft YaHei UI","Microsoft YaHei",sans-serif;font-size:13px;}
    .zrf-cc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}
    .zrf-cc-title{margin:0;font-size:16px;font-weight:600;line-height:1.4;}
    .zrf-cc-sub{margin:3px 0 0;font-size:12px;opacity:.72;line-height:1.45;}
    .zrf-cc-close{width:28px;height:28px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:transparent;color:inherit;font-size:16px;cursor:pointer;flex:none;}
    .zrf-cc-close:hover{background:color-mix(in srgb,currentColor 8%,transparent);}
    .zrf-cc-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
    .zrf-cc-search{flex:1 1 200px;min-width:140px;padding:5px 8px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:Field;color:inherit;font-size:12.5px;}
    .zrf-cc-select{padding:4px 8px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:Field;color:inherit;font-size:12.5px;}
    .zrf-cc-toggle{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;cursor:pointer;user-select:none;}
    .zrf-cc-list{flex:1 1 auto;overflow-y:auto;display:flex;flex-direction:column;gap:6px;padding:6px 2px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent);border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent);}
    .zrf-cc-row{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:7px;border:1px solid color-mix(in srgb,currentColor 12%,transparent);cursor:pointer;transition:background-color .12s ease,border-color .12s ease;}
    .zrf-cc-row:hover{background:color-mix(in srgb,currentColor 4%,transparent);border-color:color-mix(in srgb,var(--color-accent,#245ac7) 30%,transparent);}
    .zrf-cc-badge{flex:none;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:600;background:color-mix(in srgb,var(--color-accent,#245ac7) 14%,transparent);color:var(--color-accent,#245ac7);}
    .zrf-cc-info{min-width:0;flex:1 1 auto;}
    .zrf-cc-row-title{font-weight:600;line-height:1.4;}
    .zrf-cc-row-meta{font-size:11.5px;opacity:.72;margin-top:2px;}
    .zrf-cc-empty{text-align:center;padding:24px 12px;opacity:.7;}
    .zrf-cc-status{font-size:12px;opacity:.82;min-height:16px;}
    .zrf-cc-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
    .zrf-cc-btn-group{display:flex;gap:6px;flex-wrap:wrap;}
    .zrf-cc-btn{padding:5px 12px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);background:color-mix(in srgb,currentColor 3%,transparent);color:inherit;font-size:12.5px;cursor:pointer;}
    .zrf-cc-btn:hover:not(:disabled){background:color-mix(in srgb,currentColor 8%,transparent);}
    .zrf-cc-btn.is-primary{border-color:var(--color-accent,#245ac7);background:var(--color-accent,#245ac7);color:#ffffff;font-weight:500;}
    .zrf-cc-btn:disabled{opacity:.48;cursor:not-allowed;}
  `;
  doc.documentElement.append(style);
}

export function openCoCitationDialog(
  views: Views,
  win: Window,
  parents: Zotero.Item[],
  entries: SharedReferenceEntry[],
): void {
  const doc = win.document;
  doc.getElementById(OVERLAY_ID)?.remove();
  ensureDialogStyles(doc);

  const overlay = doc.createElement("div");
  overlay.id = OVERLAY_ID;
  const dialog = doc.createElement("div");
  dialog.className = "zrf-cc-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");

  const header = doc.createElement("div");
  header.className = "zrf-cc-head";
  const titleWrap = doc.createElement("div");
  const titleEl = doc.createElement("h2");
  titleEl.className = "zrf-cc-title";
  titleEl.textContent = getString("cocite-title", { args: { papers: parents.length, count: entries.length } })
    || `Shared References (${entries.length})`;
  const subtitle = doc.createElement("p");
  subtitle.className = "zrf-cc-sub";
  subtitle.textContent = getString("cocite-subtitle") || "Aggregated co-citation view across selected papers (not a single provider list).";
  titleWrap.append(titleEl, subtitle);
  const closeBtn = doc.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "zrf-cc-close";
  closeBtn.textContent = "×";
  header.append(titleWrap, closeBtn);

  const controls = doc.createElement("div");
  controls.className = "zrf-cc-controls";
  const search = doc.createElement("input");
  search.type = "search";
  search.className = "zrf-cc-search";
  search.placeholder = getString("relatedbox-search-placeholder") || "Search";
  const minSelect = doc.createElement("select");
  minSelect.className = "zrf-cc-select";
  const maxShared = Math.max(2, ...entries.map((e) => e.citedByCount));
  for (let n = 2; n <= Math.min(maxShared, 6); n++) {
    const opt = doc.createElement("option");
    opt.value = String(n);
    opt.textContent = `≥ ${n} / ${parents.length}`;
    minSelect.append(opt);
  }
  const onlyMissingWrap = doc.createElement("label");
  onlyMissingWrap.className = "zrf-cc-toggle";
  const onlyMissing = doc.createElement("input");
  onlyMissing.type = "checkbox";
  const onlyMissingText = doc.createElement("span");
  onlyMissingText.textContent = getString("toolbar-filter-unimported") || "Not in library";
  onlyMissingWrap.append(onlyMissing, onlyMissingText);
  controls.append(search, minSelect, onlyMissingWrap);

  const list = doc.createElement("div");
  list.className = "zrf-cc-list";
  const statusLine = doc.createElement("div");
  statusLine.className = "zrf-cc-status";
  statusLine.setAttribute("role", "status");

  const selected = new Set<SharedReferenceEntry>(entries.filter((e) => !e.reference._item));

  const renderRows = () => {
    list.replaceChildren();
    const q = search.value.trim().toLowerCase();
    const minN = Number(minSelect.value || 2);
    const hideLib = onlyMissing.checked;
    const filtered = entries.filter((e) => {
      if (e.citedByCount < minN) return false;
      if (hideLib && e.reference._item) return false;
      if (!q) return true;
      const hay = [e.reference.title, ...(e.reference.authors || []), e.reference.year, e.reference.publicationVenue, e.reference.identifiers?.DOI].join(" ").toLowerCase();
      return hay.includes(q);
    });
    if (!filtered.length) {
      const empty = doc.createElement("p");
      empty.className = "zrf-cc-empty";
      empty.textContent = getString("cocite-empty") || "No shared references found.";
      list.append(empty);
      return;
    }
    for (const entry of filtered) {
      const row = doc.createElement("label");
      row.className = "zrf-cc-row";
      const cb = doc.createElement("input");
      cb.type = "checkbox";
      cb.checked = selected.has(entry);
      cb.addEventListener("change", () => { if (cb.checked) selected.add(entry); else selected.delete(entry); });
      const badge = doc.createElement("span");
      badge.className = "zrf-cc-badge";
      badge.textContent = `${entry.citedByCount}/${parents.length}`;
      badge.title = entry.citedByTitles.join("\n");
      const info = doc.createElement("div");
      info.className = "zrf-cc-info";
      const t = doc.createElement("div");
      t.className = "zrf-cc-row-title";
      t.textContent = entry.reference.title || entry.reference.text || "Untitled";
      const meta = doc.createElement("div");
      meta.className = "zrf-cc-row-meta";
      meta.textContent = [
        (entry.reference.authors || []).slice(0, 3).join(", "),
        entry.reference.year,
        entry.reference.publicationVenue,
        entry.reference.identifiers?.DOI ? `DOI: ${entry.reference.identifiers.DOI}` : "",
      ].filter(Boolean).join(" · ");
      info.append(t, meta);
      row.append(cb, badge, info);
      list.append(row);
    }
  };
  search.addEventListener("input", renderRows);
  minSelect.addEventListener("change", renderRows);
  onlyMissing.addEventListener("change", renderRows);
  renderRows();

  const footer = doc.createElement("div");
  footer.className = "zrf-cc-foot";
  const leftBtns = doc.createElement("div");
  leftBtns.className = "zrf-cc-btn-group";
  const rightBtns = doc.createElement("div");
  rightBtns.className = "zrf-cc-btn-group";

  const makeBtn = (label: string, onClick: () => void, primary = false) => {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = primary ? "zrf-cc-btn is-primary" : "zrf-cc-btn";
    b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  };

  leftBtns.append(
    makeBtn(getString("cocite-copy-bibtex") || "Copy BibTeX", () => {
      const target = [...selected].map((e) => e.reference);
      if (target.length) views.utils.copyText(formatReferences(target, "bibtex"), false);
      statusLine.textContent = getString("relatedbox-copy-success") || "Copied to clipboard";
    }),
    makeBtn(getString("cocite-copy-md") || "Copy Markdown", () => {
      const target = [...selected].map((e) => e.reference);
      if (target.length) views.utils.copyText(formatReferences(target, "markdown"), false);
      statusLine.textContent = getString("relatedbox-copy-success") || "Copied to clipboard";
    }),
  );

  const importBtn = makeBtn(getString("cocite-import-selected") || "Import Selected", async () => {
    const chosen = [...selected].map((e) => e.reference);
    if (!chosen.length || !parents[0]) return;
    importBtn.disabled = true;
    statusLine.textContent = getString("cards-importing-doi") || "Importing…";
    try {
      const collections = views.utils.importCollections(parents[0], win);
      const res = await BatchImporter.importAll(parents[0], chosen, {
        collections,
        relatedParents: parents,
        downloadOA: Boolean(Zotero.Prefs.get(`${config.addonRef}.downloadOA`)),
        createSubCollection: Zotero.Prefs.get(`${config.addonRef}.import.createSubCollection`) !== false,
        createManifestNote: Zotero.Prefs.get(`${config.addonRef}.import.createManifestNote`) !== false,
        resolveMissingDOI: Zotero.Prefs.get(`${config.addonRef}.import.resolveMissingDOI`) !== false,
        autoTag: String(Zotero.Prefs.get(`${config.addonRef}.import.autoTag`) || "").trim() || undefined,
      });
      statusLine.textContent = importSummaryText(res);
    } catch (err: any) {
      statusLine.textContent = String(err?.message || err);
    } finally {
      importBtn.disabled = false;
    }
  }, true);
  importBtn.disabled = !entries.length;

  const dispose = () => { win.removeEventListener("keydown", onKey); overlay.remove(); };
  const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape") dispose(); };
  win.addEventListener("keydown", onKey);
  closeBtn.addEventListener("click", dispose);
  overlay.addEventListener("click", (ev) => { if (ev.target === overlay) dispose(); });

  rightBtns.append(makeBtn(getString("relatedbox-cancel-label") || "Close", dispose), importBtn);
  footer.append(leftBtns, rightBtns);
  dialog.append(header, controls, list, statusLine, footer);
  overlay.append(dialog);
  doc.documentElement.append(overlay);
}
