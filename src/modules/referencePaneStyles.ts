import { config } from "../../package.json";
import { REFERENCE_INSIGHT_STYLES } from "./referenceInsightStyles";

/**
 * Injects Zotero 10 native-aligned reference item pane and card styling.
 */
export function addReferencePaneStyles(doc: Document = document): void {
  const styles = ztoolkit.UI.createElement(doc, "style", {
    id: `${config.addonRef}-style`,
    properties: {
      innerHTML: `
        .refflow-search-wrap {position:relative;display:flex;align-items:center;margin:2px 0 6px;}
        .refflow-search-icon {position:absolute;inset-inline-start:8px;display:grid;place-items:center;opacity:.48;pointer-events:none;}
        .refflow-card-search {box-sizing:border-box;width:100%;margin:0;padding:5px 52px 5px 26px;border:1px solid var(--material-border,color-mix(in srgb,currentColor 15%,transparent));border-radius:7px;background:var(--material-background,Field);color:inherit;font-size:12.5px;line-height:1.4;transition:border-color .14s ease,box-shadow .14s ease;}
        .refflow-card-search:focus {outline:none;border-color:var(--color-accent,#245ac7);box-shadow:0 0 0 2px color-mix(in srgb,var(--color-accent,#245ac7) 18%,transparent);}
        .refflow-search-hit {position:absolute;inset-inline-end:24px;font-size:10.5px;font-variant-numeric:tabular-nums;padding:0 5px;border-radius:999px;background:color-mix(in srgb,var(--color-accent,#245ac7) 12%,transparent);color:var(--color-accent,#245ac7);font-weight:600;pointer-events:none;}
        .refflow-search-hit[hidden] {display:none!important;}
        .refflow-search-clear {position:absolute;inset-inline-end:4px;appearance:none;min-width:0!important;min-height:0!important;margin:0!important;padding:0!important;border:0;background:transparent;color:inherit;opacity:.55;width:18px;height:18px;border-radius:4px;cursor:pointer;font-size:13px;line-height:1;display:grid;place-items:center;}
        .refflow-search-clear:hover {opacity:1;background:color-mix(in srgb,currentColor 10%,transparent);}
        .refflow-search-clear[hidden] {display:none!important;}
        .refflow-status {font-size:11.5px;opacity:.78;border:0!important;padding:0!important;min-height:16px;}

        /* Compact Zotero-native filter & action bar */
        .refflow-toolbar-wrap {display:flex;flex-direction:column;gap:5px;margin:0 0 6px;}
        .refflow-toolbar-wrap[hidden],.refflow-selection-bar[hidden],.refflow-filter-chip[hidden] {display:none!important;}
        .refflow-filter-bar {display:flex;flex-direction:column;gap:5px;}
        .refflow-filter-chips {display:flex;align-items:center;flex-wrap:wrap;gap:4px;min-width:0;}
        .refflow-filter-actions {display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;}
        .refflow-filter-chip {appearance:none;min-width:0!important;min-height:0!important;margin:0!important;height:21px;padding:0 8px!important;border-radius:999px;border:1px solid color-mix(in srgb,currentColor 15%,transparent);background:color-mix(in srgb,currentColor 2%,transparent);color:inherit;font-size:11px!important;font-weight:500;line-height:19px!important;cursor:pointer;opacity:.82;display:inline-flex;align-items:center;transition:background-color .12s ease,border-color .12s ease,color .12s ease;}
        .refflow-filter-chip:hover {opacity:1;background:color-mix(in srgb,currentColor 6%,transparent);}
        .refflow-filter-chip.is-active {opacity:1;font-weight:600;color:var(--color-accent,#245ac7);border-color:color-mix(in srgb,var(--color-accent,#245ac7) 50%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 11%,transparent);}
        .refflow-filter-chip.is-danger {color:var(--color-red,#b42318);border-color:color-mix(in srgb,var(--color-red,#b42318) 42%,transparent);}
        .refflow-mini-btn {appearance:none;min-width:0!important;min-height:0!important;margin:0!important;height:22px;padding:0 8px!important;border-radius:5px;border:1px solid color-mix(in srgb,currentColor 15%,transparent);background:transparent;color:inherit;font-size:11px!important;font-weight:500;line-height:20px!important;cursor:pointer;display:inline-flex;align-items:center;transition:background-color .12s ease,border-color .12s ease;}
        .refflow-mini-btn:hover:not(:disabled) {background:color-mix(in srgb,currentColor 6%,transparent);}
        .refflow-mini-btn:disabled {opacity:.42;cursor:not-allowed;}
        .refflow-mini-btn.is-accent {color:var(--color-accent,#245ac7);border-color:color-mix(in srgb,var(--color-accent,#245ac7) 36%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 9%,transparent);}
        .refflow-mini-btn.is-accent:hover:not(:disabled) {background:color-mix(in srgb,var(--color-accent,#245ac7) 16%,transparent);}
        .refflow-selection-bar {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px;padding:4px 7px;border-radius:6px;border:1px solid color-mix(in srgb,var(--color-accent,#245ac7) 28%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 8%,transparent);font-size:11.5px;}
        .refflow-sel-count {font-weight:600;color:var(--color-accent,#245ac7);}
        .refflow-sel-actions {display:flex;align-items:center;flex-wrap:wrap;gap:4px;}

        /* Subtle disclosure for source details (borderless when closed, status dot indicator) */
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details {box-sizing:border-box;width:100%;margin:0 0 5px;padding:3px 6px;border:1px solid transparent;border-radius:6px;background:transparent;color:inherit;font-size:11.5px;overflow-wrap:anywhere;transition:background-color .12s ease,border-color .12s ease;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details:hover {background:color-mix(in srgb,currentColor 3.5%,transparent);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details[open] {padding:6px 8px;border-color:color-mix(in srgb,currentColor 14%,transparent);background:color-mix(in srgb,currentColor 2.5%,transparent);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details summary {cursor:pointer;font-weight:500;opacity:.74;user-select:none;display:flex;align-items:center;gap:6px;list-style:none;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details summary::-webkit-details-marker {display:none;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details summary::before {content:"";width:6px;height:6px;border-radius:50%;flex:none;background:light-dark(#16a34a,#4ade80);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details summary::after {content:"›";margin-inline-start:auto;font-size:14px;line-height:1;opacity:.6;transition:transform .14s ease;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details[open] summary::after {transform:rotate(90deg);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details[data-status="partial"] summary::before {background:light-dark(#d97706,#fbbf24);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details[data-status="unavailable"] summary::before,
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details[data-status="empty"] summary::before {background:light-dark(#9ca3af,#6b7280);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details summary:hover {opacity:1;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details p {margin-block:4px;font-size:11.5px;opacity:.85;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details ul {margin-block:4px;padding-inline-start:1.6em;max-height:10em;overflow:auto;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details li {margin-block:2px;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-source-details :focus-visible {outline:2px solid var(--color-accent,#245ac7);outline-offset:2px;}

        /* Journal & batch results panels */
        .zotero-editpane-related[data-refflow-item-id] .refflow-journal-status {padding:8px;margin-block:6px;border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:7px;overflow-wrap:anywhere;font-size:12px;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-journal-status button {font:inherit;margin:2px;max-width:100%;white-space:normal;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-results {margin-block:6px;padding:8px 10px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:7px;background:color-mix(in srgb,currentColor 2.5%,transparent);font-size:12px;overflow-wrap:anywhere;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-results.is-has-failures {border-inline-start:3px solid light-dark(#b42318,#f87171);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-results summary {cursor:pointer;font-weight:600;display:flex;align-items:center;gap:6px;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-results p {margin-block:5px;font-size:11.5px;opacity:.85;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-stats {display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 4px;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-stat {display:inline-flex;align-items:center;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;border:1px solid color-mix(in srgb,currentColor 14%,transparent);background:color-mix(in srgb,currentColor 4%,transparent);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-stat.is-added {color:light-dark(#15803d,#4ade80);border-color:light-dark(rgba(21,128,61,.32),rgba(74,222,128,.35));background:light-dark(rgba(21,128,61,.08),rgba(74,222,128,.12));}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-stat.is-failed {color:light-dark(#b42318,#fca5a5);border-color:light-dark(rgba(180,35,24,.32),rgba(248,113,113,.38));background:light-dark(rgba(180,35,24,.09),rgba(248,113,113,.14));}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-failures {max-height:14em;overflow:auto;padding-inline-start:1.8em;margin:6px 0;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-failures li {margin-block:5px;padding:4px 6px;border-radius:5px;background:color-mix(in srgb,currentColor 3%,transparent);}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-actions {display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;}
        .zotero-editpane-related[data-refflow-item-id] .refflow-batch-actions button {font:inherit;max-width:100%;white-space:normal;}

        /* Crisp unified 2-row x 3-col native card layout (zero orphan row, zero 1-line title gap) */
        .zotero-editpane-related[data-refflow-item-id] .reference-item {box-sizing:border-box;contain:paint layout style;display:flex;flex-direction:column;padding:6px 6px;border-radius:0;border-bottom:1px solid color-mix(in srgb,currentColor 7%,transparent);border-inline-start:2px solid transparent;cursor:default;min-width:0;font-family:system-ui,"Segoe UI","Microsoft YaHei UI",sans-serif;transition:background-color .12s ease,border-color .12s ease,border-radius .12s ease;}
        .zotero-editpane-related[data-refflow-item-id] .reference-item:last-child {border-bottom-color:transparent;}
        .zotero-editpane-related[data-refflow-item-id] .reference-item[hidden] {display:none!important;}
        .zotero-editpane-related[data-refflow-item-id] .reference-item:hover {border-radius:6px;border-bottom-color:transparent;background:var(--material-mix-quinary,color-mix(in srgb,currentColor 4.5%,transparent));}
        .zotero-editpane-related[data-refflow-item-id] .reference-item.selected {border-radius:6px;border-bottom-color:transparent;background:var(--color-accent-10,color-mix(in srgb,var(--color-accent,#245ac7) 12%,transparent));border-inline-start-color:var(--color-accent,#245ac7);}
        .zotero-editpane-related[data-refflow-item-id] .reference-item:focus-visible {outline:1.5px solid var(--color-accent,#245ac7);outline-offset:-1px;border-radius:6px;}

        .zotero-editpane-related[data-refflow-item-id] .reference-description {display:flex;flex-direction:column;gap:3px;min-width:0;overflow-wrap:anywhere;}
        .zotero-editpane-related[data-refflow-item-id] .reference-heading {display:grid;grid-template-columns:max(22px,calc(var(--refflow-number-width,3ch) + 2px)) minmax(0,1fr) 22px;column-gap:7px;align-items:start;}
        .zotero-editpane-related[data-refflow-item-id] .reference-marker {display:flex;justify-content:center;align-items:center;min-width:0;padding-top:0;}
        .zotero-editpane-related[data-refflow-item-id] .reference-number {box-sizing:border-box;padding:0;border:0;background:transparent;color:light-dark(#475569,#cbd5e1);font-variant-numeric:tabular-nums;font-weight:600;font-size:11.5px;line-height:17.5px;text-align:center;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;transition:color .12s ease;}
        .zotero-editpane-related[data-refflow-item-id] .reference-item.in-library .reference-number {color:var(--color-accent,light-dark(#1d4ed8,#93c5fd));}
        .zotero-editpane-related[data-refflow-item-id] .reference-item:hover .reference-number {color:var(--color-accent,light-dark(#1d4ed8,#93c5fd));}
        .zotero-editpane-related[data-refflow-item-id] .reference-title {font-size:12.5px;font-weight:600;line-height:1.4;letter-spacing:-0.004em;min-width:0;color:var(--fill-primary,light-dark(#1d2129,#eceef2));}
        .zotero-editpane-related[data-refflow-item-id] .reference-meta-row {display:grid;grid-template-columns:max(22px,calc(var(--refflow-number-width,3ch) + 2px)) minmax(0,1fr);column-gap:7px;align-items:center;}
        .zotero-editpane-related[data-refflow-item-id] .reference-dot-cell {display:flex;justify-content:center;align-items:center;}
        .zotero-editpane-related[data-refflow-item-id] .reference-state {width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;}
        .zotero-editpane-related[data-refflow-item-id] .reference-metadata {display:flex;align-items:center;flex-wrap:wrap;gap:3px 5px;min-width:0;line-height:1.35;}
        .zotero-editpane-related[data-refflow-item-id] .reference-about {font-size:11.5px;line-height:1.4;opacity:.65;}
        .zotero-editpane-related[data-refflow-item-id] .reference-venue {display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 6px;height:16px;line-height:15px;border-radius:4px;font-size:11px;font-style:italic;font-weight:500;color:var(--fill-primary,light-dark(#334155,#d8dee9));background:color-mix(in srgb,currentColor 6%,transparent);border:1px solid color-mix(in srgb,currentColor 9%,transparent);}
        .zotero-editpane-related[data-refflow-item-id] .reference-citation {margin:3px 0 0 calc(max(22px,calc(var(--refflow-number-width,3ch) + 2px)) + 7px);padding-inline-start:6px;border-inline-start:2px solid color-mix(in srgb,currentColor 14%,transparent);}
        .zotero-editpane-related[data-refflow-item-id] .reference-text {font-size:11px;line-height:1.4;opacity:.68;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;overflow-wrap:anywhere;}
        .zotero-editpane-related[data-refflow-item-id] .reference-text[hidden] {display:none!important;}
        .zotero-editpane-related[data-refflow-item-id] .reference-retracted {display:inline-flex;align-items:center;gap:4px;width:fit-content;padding:1px 6px;border-radius:4px;color:light-dark(#b42318,#fca5a5);background:light-dark(rgba(180,35,24,.09),rgba(248,113,113,.15));border:1px solid light-dark(rgba(180,35,24,.28),rgba(248,113,113,.35));font-size:10.5px;font-weight:600;margin-inline-start:calc(max(22px,calc(var(--refflow-number-width,3ch) + 2px)) + 7px);}

        /* Compact density mode */
        .zotero-editpane-related[data-refflow-item-id] .grid[data-density="compact"] .reference-item {padding:4.5px 5px;}
        .zotero-editpane-related[data-refflow-item-id] .grid[data-density="compact"] .reference-title {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;font-size:12px;}
        .zotero-editpane-related[data-refflow-item-id] .grid[data-density="compact"] .reference-about {font-size:11px;}

        /* Razor-sharp micro-badges (immune to native XUL button min-height bloat) */
        .zotero-editpane-related[data-refflow-item-id] .reference-inlib-badge,
        .zotero-editpane-related[data-refflow-item-id] .reference-cited-badge,
        .zotero-editpane-related[data-refflow-item-id] .reference-oa-badge,
        .zotero-editpane-related[data-refflow-item-id] .reference-copy-doi,
        .zotero-editpane-related[data-refflow-item-id] .reference-mention-badge {appearance:none;min-width:0!important;min-height:0!important;margin:0!important;height:15px;padding:0 4.5px!important;border-radius:3.5px;font-size:9.5px!important;font-weight:600;letter-spacing:.02em;line-height:13px!important;display:inline-flex;align-items:center;justify-content:center;}
        .zotero-editpane-related[data-refflow-item-id] .reference-oa-badge,
        .zotero-editpane-related[data-refflow-item-id] .reference-copy-doi,
        .zotero-editpane-related[data-refflow-item-id] .reference-mention-badge {cursor:pointer;}
        .zotero-editpane-related[data-refflow-item-id] .reference-inlib-badge {border:1px solid color-mix(in srgb,var(--color-accent,#245ac7) 30%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 9%,transparent);color:var(--color-accent,light-dark(#1d4ed8,#93c5fd));}
        .zotero-editpane-related[data-refflow-item-id] .reference-cited-badge {border:1px solid light-dark(rgba(161,98,7,.25),rgba(250,204,21,.28));background:light-dark(rgba(161,98,7,.07),rgba(250,204,21,.1));color:light-dark(#92400e,#fde047);}
        .zotero-editpane-related[data-refflow-item-id] .reference-cited-badge.is-high {border-color:light-dark(rgba(180,83,9,.38),rgba(251,191,36,.42));background:light-dark(rgba(180,83,9,.12),rgba(251,191,36,.16));}
        .zotero-editpane-related[data-refflow-item-id] .reference-oa-badge {border:1px solid light-dark(rgba(21,128,61,.3),rgba(74,222,128,.36));background:light-dark(rgba(21,128,61,.08),rgba(74,222,128,.13));color:light-dark(#15803d,#4ade80);}
        .zotero-editpane-related[data-refflow-item-id] .reference-oa-badge:hover {background:light-dark(rgba(21,128,61,.16),rgba(74,222,128,.22));}
        .zotero-editpane-related[data-refflow-item-id] .reference-mention-badge {border-radius:999px;border:1px solid color-mix(in srgb,var(--color-accent,#245ac7) 30%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 10%,transparent);color:var(--color-accent,#245ac7);}
        .zotero-editpane-related[data-refflow-item-id] .reference-mention-badge:hover {background:color-mix(in srgb,var(--color-accent,#245ac7) 18%,transparent);}
        .zotero-editpane-related[data-refflow-item-id] .reference-copy-doi {border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:transparent;color:inherit;opacity:0;transition:opacity .12s ease,color .12s ease,border-color .12s ease;}
        .zotero-editpane-related[data-refflow-item-id] .reference-item:hover .reference-copy-doi,
        .zotero-editpane-related[data-refflow-item-id] .reference-item:focus-within .reference-copy-doi,
        .zotero-editpane-related[data-refflow-item-id] .reference-copy-doi.is-copied {opacity:.78;}
        .zotero-editpane-related[data-refflow-item-id] .reference-copy-doi:hover {opacity:1;background:color-mix(in srgb,currentColor 7%,transparent);}
        .zotero-editpane-related[data-refflow-item-id] .reference-copy-doi.is-copied {opacity:1;color:light-dark(#15803d,#4ade80);border-color:light-dark(rgba(21,128,61,.4),rgba(74,222,128,.45));}

        /* Right-hand action icon button */
        .zotero-editpane-related[data-refflow-item-id] .reference-action {appearance:none;box-sizing:border-box;min-width:0!important;min-height:0!important;display:grid;place-items:center;margin:0!important;padding:0!important;border:1px solid transparent;background:transparent;color:inherit;opacity:.52;border-radius:5px;inline-size:21px;block-size:21px;cursor:pointer;font:inherit;line-height:1;transition:background-color .12s ease,opacity .12s ease,color .12s ease;}
        .zotero-editpane-related[data-refflow-item-id] .reference-item.in-library .reference-action {color:var(--color-accent,#245ac7);opacity:.78;}
        .zotero-editpane-related[data-refflow-item-id] .reference-action svg {display:block;width:12.5px;height:12.5px;pointer-events:none;}
        .zotero-editpane-related[data-refflow-item-id] .reference-item:hover .reference-action,
        .zotero-editpane-related[data-refflow-item-id] .reference-action:hover {opacity:1;}
        .zotero-editpane-related[data-refflow-item-id] .reference-action:hover {background:var(--material-mix-quaternary,color-mix(in srgb,currentColor 10%,transparent));color:var(--color-accent,#245ac7);}
        .zotero-editpane-related[data-refflow-item-id] .reference-action:focus-visible {outline:1.5px solid var(--color-accent,#245ac7);outline-offset:1px;}
        .zotero-editpane-related[data-refflow-item-id] .reference-action:disabled {cursor:progress;opacity:.4;}

        .zotero-editpane-related .header {display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent);}
        .zotero-editpane-related .header label#reference-num {flex-grow:1;font-weight:500;}
        .zotero-editpane-related .header button {min-width:0!important;min-height:0!important;padding:2px 8px!important;font-size:11.5px!important;cursor:pointer;border-radius:4px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:transparent;}
        .zotero-editpane-related .header button:hover {background:color-mix(in srgb,currentColor 7%,transparent);}
        .refflow-skeleton-row {display:flex;align-items:flex-start;gap:8px;padding:8px 6px;}
        .refflow-sk-num {width:25px;height:19px;border-radius:5px;flex:none;background:color-mix(in srgb,currentColor 9%,transparent);animation:refflow-pulse 1.3s ease-in-out infinite;}
        .refflow-sk-body {flex:1 1 auto;display:flex;flex-direction:column;gap:6px;padding-top:2px;}
        .refflow-sk-line {display:block;height:11px;border-radius:4px;width:88%;background:color-mix(in srgb,currentColor 9%,transparent);animation:refflow-pulse 1.3s ease-in-out infinite;}
        .refflow-sk-line.is-short {width:54%;height:9px;opacity:.7;}
        @keyframes refflow-pulse {0%,100%{opacity:.45;}50%{opacity:.95;}}
        @media (prefers-reduced-motion:reduce) {.refflow-sk-num,.refflow-sk-line{animation:none;}}
        ${REFERENCE_INSIGHT_STYLES}
      `
    },
  });
  doc.documentElement.appendChild(styles);
}
