import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import type { SharedReferenceEntry } from "./coCitation";
import { formatReferences } from "./referenceExport";
import BatchImporter from "./batchImporter";
import { importSummaryText } from "./importErrors";

const OVERLAY_ID = "refflow-cocitation-overlay";

export function openCoCitationDialog(
  views: Views,
  win: Window,
  parents: Zotero.Item[],
  entries: SharedReferenceEntry[],
): void {
  const doc = win.document;
  doc.getElementById(OVERLAY_ID)?.remove();

  const overlay = doc.createElement("div");
  overlay.id = OVERLAY_ID;
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "99999",
    background: "rgba(15, 23, 42, 0.45)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "20px",
  });

  const dialog = doc.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  Object.assign(dialog.style, {
    width: "min(760px, 92vw)",
    maxHeight: "82vh",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "16px",
    borderRadius: "10px",
    background: "var(--material-background, light-dark(#ffffff, #1e1e1e))",
    color: "var(--fill-primary, light-dark(#1f2328, #eeeeee))",
    border: "1px solid color-mix(in srgb, currentColor 18%, transparent)",
    boxShadow: "0 18px 48px rgba(0, 0, 0, 0.28)",
    fontFamily: 'system-ui, "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
    fontSize: "13px",
  });

  const header = doc.createElement("div");
  Object.assign(header.style, { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" });
  const titleWrap = doc.createElement("div");
  const titleEl = doc.createElement("h2");
  titleEl.textContent = getString("cocite-title", { args: { papers: parents.length, count: entries.length } })
    || `Shared References (${entries.length})`;
  Object.assign(titleEl.style, { margin: "0", fontSize: "16px", fontWeight: "600" });
  const subtitle = doc.createElement("p");
  subtitle.textContent = getString("cocite-subtitle") || "Aggregated co-citation view across selected papers (not a single provider list).";
  Object.assign(subtitle.style, { margin: "3px 0 0", fontSize: "12px", opacity: "0.72" });
  titleWrap.append(titleEl, subtitle);

  const closeBtn = doc.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "×";
  Object.assign(closeBtn.style, {
    width: "28px", height: "28px", borderRadius: "6px", border: "1px solid color-mix(in srgb, currentColor 20%, transparent)",
    background: "transparent", color: "inherit", fontSize: "16px", cursor: "pointer",
  });
  header.append(titleWrap, closeBtn);

  const statusLine = doc.createElement("div");
  statusLine.setAttribute("role", "status");
  Object.assign(statusLine.style, { fontSize: "12px", opacity: "0.8", minHeight: "16px" });

  const selected = new Set<SharedReferenceEntry>(entries.filter((e) => !e.reference._item));
  const checkboxes: HTMLInputElement[] = [];

  const list = doc.createElement("div");
  Object.assign(list.style, {
    flex: "1 1 auto",
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "4px 2px",
    borderTop: "1px solid color-mix(in srgb, currentColor 12%, transparent)",
    borderBottom: "1px solid color-mix(in srgb, currentColor 12%, transparent)",
  });

  if (!entries.length) {
    const empty = doc.createElement("p");
    empty.textContent = getString("cocite-empty") || "No shared references found across the selected papers.";
    Object.assign(empty.style, { textAlign: "center", padding: "24px 12px", opacity: "0.7" });
    list.append(empty);
  } else {
    for (const entry of entries) {
      const row = doc.createElement("label");
      Object.assign(row.style, {
        display: "flex", alignItems: "flex-start", gap: "8px", padding: "7px 8px",
        borderRadius: "7px", border: "1px solid color-mix(in srgb, currentColor 12%, transparent)",
        cursor: "pointer",
      });
      const cb = doc.createElement("input");
      cb.type = "checkbox";
      cb.checked = selected.has(entry);
      cb.addEventListener("change", () => {
        if (cb.checked) selected.add(entry);
        else selected.delete(entry);
      });
      checkboxes.push(cb);

      const badge = doc.createElement("span");
      badge.textContent = `${entry.citedByCount}/${parents.length}`;
      badge.title = entry.citedByTitles.join("\n");
      Object.assign(badge.style, {
        flex: "none", padding: "1px 6px", borderRadius: "999px", fontSize: "11px", fontWeight: "600",
        background: "color-mix(in srgb, var(--color-accent, #245ac7) 14%, transparent)",
        color: "var(--color-accent, #245ac7)",
      });

      const info = doc.createElement("div");
      Object.assign(info.style, { minWidth: "0", flex: "1 1 auto" });
      const t = doc.createElement("div");
      t.textContent = entry.reference.title || entry.reference.text || "Untitled";
      Object.assign(t.style, { fontWeight: "600", lineHeight: "1.4" });
      const meta = doc.createElement("div");
      meta.textContent = [
        (entry.reference.authors || []).slice(0, 3).join(", "),
        entry.reference.year,
        entry.reference.publicationVenue,
        entry.reference.identifiers?.DOI ? `DOI: ${entry.reference.identifiers.DOI}` : "",
      ].filter(Boolean).join(" · ");
      Object.assign(meta.style, { fontSize: "11.5px", opacity: "0.7", marginTop: "2px" });
      info.append(t, meta);
      row.append(cb, badge, info);
      list.append(row);
    }
  }

  const footer = doc.createElement("div");
  Object.assign(footer.style, { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" });
  const leftBtns = doc.createElement("div");
  Object.assign(leftBtns.style, { display: "flex", gap: "6px", flexWrap: "wrap" });
  const rightBtns = doc.createElement("div");
  Object.assign(rightBtns.style, { display: "flex", gap: "6px", flexWrap: "wrap" });

  const makeBtn = (label: string, onClick: () => void, accent = false) => {
    const b = doc.createElement("button");
    b.type = "button";
    b.textContent = label;
    Object.assign(b.style, {
      padding: "5px 11px", borderRadius: "5px", cursor: "pointer", fontSize: "12.5px",
      border: accent ? "1px solid var(--color-accent, #245ac7)" : "1px solid color-mix(in srgb, currentColor 20%, transparent)",
      background: accent ? "var(--color-accent, #245ac7)" : "transparent",
      color: accent ? "#ffffff" : "inherit",
    });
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

  const dispose = () => {
    win.removeEventListener("keydown", onKey);
    overlay.remove();
  };
  const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape") dispose(); };
  win.addEventListener("keydown", onKey);
  closeBtn.addEventListener("click", dispose);
  overlay.addEventListener("click", (ev) => { if (ev.target === overlay) dispose(); });

  rightBtns.append(makeBtn(getString("relatedbox-cancel-label") || "Close", dispose), importBtn);
  footer.append(leftBtns, rightBtns);
  dialog.append(header, list, statusLine, footer);
  overlay.append(dialog);
  doc.documentElement.append(overlay);
}
