import { config } from "../../package.json";
import { getString } from "../utils/locale";
import type Views from "./views";
import { emptyStates } from "./referenceEmptyState";

/**
 * Renders 4 animated loading skeleton rows inside the reference grid during active fetches.
 */
export function renderLoadingSkeleton(panel: Element): void {
  const grid = panel.querySelector("#related-grid") as HTMLElement | null;
  if (!grid || (panel as any).references?.length || typeof panel.ownerDocument?.createElement !== "function") return;
  grid.replaceChildren();
  for (let i = 0; i < 4; i++) {
    const sk = panel.ownerDocument.createElement("div");
    sk.className = "refflow-skeleton-row";
    sk.innerHTML = `<span class="refflow-sk-num"></span><div class="refflow-sk-body"><span class="refflow-sk-line"></span><span class="refflow-sk-line is-short"></span></div>`;
    grid.append(sk);
  }
}

/**
 * Interactive ready / empty call-to-action card mounted above #related-grid so users
 * immediately have one-click extraction actions when opening an uncached paper.
 */
export function createReferenceReadyCard(views: Views, body: HTMLElement): { root?: HTMLElement; sync: () => void } {
  const doc = body.ownerDocument;
  if (!doc || typeof doc.createElement !== "function") return { sync: () => {} };

  const root = doc.createElement("div");
  root.className = "refflow-ready-card";
  root.hidden = true;

  const titleEl = doc.createElement("p");
  titleEl.className = "refflow-ready-title";
  const descEl = doc.createElement("p");
  descEl.className = "refflow-ready-desc";
  const actionsEl = doc.createElement("div");
  actionsEl.className = "refflow-ready-actions";

  const makeAction = (label: string, onClick: () => void, primary = false) => {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = primary ? "refflow-ready-btn is-primary" : "refflow-ready-btn";
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    return btn;
  };

  root.append(titleEl, descEl, actionsEl);

  const sync = () => {
    const refs: ItemBaseInfo[] = (body as any).references || [];
    const busy = body.hasAttribute("aria-busy");
    const itemID = Number(body.getAttribute("data-refflow-item-id"));
    const item = itemID ? (Zotero.Items?.get?.(itemID) as Zotero.Item | undefined) : undefined;
    const isRegular = Boolean(item && typeof item.isRegularItem === "function" && item.isRegularItem() && !item.deleted);

    if (refs.length > 0 || busy || !isRegular) {
      root.hidden = true;
      return;
    }

    root.hidden = false;
    actionsEl.replaceChildren();
    const litType = body.getAttribute("data-refflow-type") || "References";
    const wasEmpty = emptyStates.has(body) || Boolean(body.getAttribute("data-refflow-result-type"));

    if (wasEmpty) {
      titleEl.textContent = getString("ready-empty-title") || "No entries returned yet";
      descEl.textContent = getString("ready-empty-desc") || "Try querying online academic APIs or switch discovery mode above.";
    } else {
      titleEl.textContent = getString("ready-unloaded-title") || "Ready to explore literature";
      descEl.textContent = getString("ready-unloaded-desc") || "Extract references from your local PDF or fetch live citation metadata on demand.";
    }

    actionsEl.append(
      makeAction(
        litType === "Citations"
          ? getString("ready-btn-fetch-citations") || "Fetch Citing Works"
          : litType === "Related"
            ? getString("ready-btn-fetch-related") || "Fetch Related Works"
            : getString("ready-btn-smart-fetch") || "Extract References",
        () => {
          const cur = Zotero.Items.get(Number(body.getAttribute("data-refflow-item-id"))) as Zotero.Item | undefined;
          if (cur) void views.refreshReferences(body as any, !wasEmpty, false, false, cur);
        },
        true,
      ),
    );

    if (litType === "References") {
      const hasAttachments = typeof item?.getAttachments === "function" && item.getAttachments().length > 0;
      if (hasAttachments && !wasEmpty) {
        actionsEl.append(
          makeAction(getString("ready-btn-pdf-only") || "Local PDF Only", () => {
            const cur = Zotero.Items.get(Number(body.getAttribute("data-refflow-item-id"))) as Zotero.Item | undefined;
            if (!cur) return;
            body.setAttribute("source", "PDF");
            const sel = body.querySelector<HTMLSelectElement>("#refflow-controls select");
            if (sel) sel.value = "PDF";
            void views.refreshReferences(body as any, true, false, false, cur);
          }),
        );
      }
      actionsEl.append(
        makeAction(getString("ready-btn-online-api") || "Online API", () => {
          const cur = Zotero.Items.get(Number(body.getAttribute("data-refflow-item-id"))) as Zotero.Item | undefined;
          if (cur) void views.refreshReferences(body as any, false, false, false, cur, undefined, false, "API");
        }),
      );
    }
  };

  return { root, sync };
}
