/**
 * Additional Zotero 10 native-aligned styles for the v17.3.0 segmented mode switcher,
 * search syntax helper, interactive ready state card, bibliography insights drawer,
 * and in-card citation context snippets.
 */
export const REFERENCE_INSIGHT_STYLES = `
  /* Segmented mode bar (References | Citations | Related + Insights / Enrich triggers) */
  .refflow-mode-row {display:flex;align-items:center;justify-content:space-between;gap:5px;margin:0 0 6px;flex-wrap:wrap;}
  .refflow-mode-tabs {display:inline-flex;align-items:center;padding:2px;border-radius:7px;background:color-mix(in srgb,currentColor 6%,transparent);border:1px solid color-mix(in srgb,currentColor 10%,transparent);flex:1 1 auto;min-width:0;}
  .refflow-mode-tab {appearance:none;min-width:0!important;min-height:22px!important;height:auto!important;max-height:none!important;margin:0!important;padding:3px 7px!important;border:0;border-radius:5px;background:transparent;color:inherit;font-size:11.5px!important;font-weight:500;line-height:1.35!important;cursor:pointer;flex:1 1 0;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.75;transition:background-color .14s ease,color .14s ease,opacity .14s ease,box-shadow .14s ease;}
  .refflow-mode-tab:hover {opacity:1;}
  .refflow-mode-tab.is-active {opacity:1;font-weight:600;color:var(--color-accent,light-dark(#1d4ed8,#93c5fd));background:var(--material-background,light-dark(#ffffff,#2a2e35));box-shadow:0 1px 2px rgba(0,0,0,.1);}
  .refflow-mode-tools {display:inline-flex;align-items:center;gap:4px;flex:none;}
  .refflow-tool-pill {appearance:none;min-width:0!important;min-height:24px!important;height:auto!important;max-height:none!important;margin:0!important;padding:2px 8px!important;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 15%,transparent);background:color-mix(in srgb,currentColor 2.5%,transparent);color:inherit;font-size:11px!important;font-weight:500;line-height:1.35!important;cursor:pointer;display:inline-flex;align-items:center;gap:3px;white-space:nowrap;transition:background-color .12s ease,border-color .12s ease,color .12s ease;}
  .refflow-tool-pill:hover:not(:disabled) {background:color-mix(in srgb,currentColor 7%,transparent);}
  .refflow-tool-pill.is-active {color:var(--color-accent,#245ac7);border-color:color-mix(in srgb,var(--color-accent,#245ac7) 45%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 11%,transparent);font-weight:600;}
  .refflow-tool-pill:disabled {opacity:.38;cursor:not-allowed;}
  .refflow-tool-pill[hidden] {display:none!important;}

  /* Search syntax quick-insert helper */
  .refflow-search-syntax-btn {position:absolute;inset-inline-end:22px;appearance:none;min-width:0!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;width:17px;height:17px!important;border-radius:50%;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:transparent;color:inherit;opacity:.52;font-size:10.5px!important;font-weight:600;line-height:15px!important;cursor:pointer;display:grid;place-items:center;}
  .refflow-search-syntax-btn:hover,.refflow-search-syntax-btn.is-active {opacity:1;color:var(--color-accent,#245ac7);border-color:color-mix(in srgb,var(--color-accent,#245ac7) 45%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 10%,transparent);}
  .refflow-search-wrap.has-hit .refflow-search-syntax-btn {display:none!important;}
  .refflow-syntax-drawer {display:flex;align-items:center;flex-wrap:wrap;gap:4px;padding:5px 7px;margin:0 0 6px;border-radius:6px;border:1px dashed color-mix(in srgb,currentColor 16%,transparent);background:color-mix(in srgb,currentColor 2.5%,transparent);font-size:10.5px;}
  .refflow-syntax-drawer[hidden] {display:none!important;}
  .refflow-syntax-chip {appearance:none;min-width:0!important;min-height:20px!important;height:auto!important;max-height:none!important;margin:0!important;padding:2px 6px!important;border-radius:4px;border:1px solid color-mix(in srgb,currentColor 15%,transparent);background:var(--material-background,transparent);color:inherit;font-family:ui-monospace,Consolas,monospace;font-size:10.5px!important;line-height:1.3!important;cursor:pointer;}
  .refflow-syntax-chip:hover {color:var(--color-accent,#245ac7);border-color:color-mix(in srgb,var(--color-accent,#245ac7) 42%,transparent);}

  /* Collapsible Bibliography Insights Drawer (<details> disclosure + div[role=button] immune to host button clamping) */
  .refflow-insights-panel {box-sizing:border-box;width:100%;margin:0 0 6px;padding:4px 7px;border-radius:7px;border:1px solid color-mix(in srgb,currentColor 11%,transparent);background:color-mix(in srgb,currentColor 2%,transparent);font-size:11.5px;transition:background-color .14s ease,border-color .14s ease;}
  .refflow-insights-panel:hover {background:color-mix(in srgb,currentColor 3.5%,transparent);}
  .refflow-insights-panel[open] {padding:7px 9px 9px;border-color:color-mix(in srgb,currentColor 15%,transparent);background:color-mix(in srgb,currentColor 2.5%,transparent);}
  .refflow-insights-panel[hidden] {display:none!important;}
  .refflow-insights-summary {cursor:pointer;user-select:none;list-style:none;display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;line-height:1.4;opacity:.84;}
  .refflow-insights-summary::-webkit-details-marker {display:none;}
  .refflow-insights-summary:hover {opacity:1;}
  .refflow-insights-summary::before {content:"";width:6px;height:6px;border-radius:50%;flex:none;background:var(--color-accent,light-dark(#245ac7,#7aa7ff));}
  .refflow-insights-summary::after {content:"›";margin-inline-start:auto;font-size:14px;line-height:1;opacity:.65;transition:transform .15s ease;}
  .refflow-insights-panel[open] .refflow-insights-summary::after {transform:rotate(90deg);}
  .refflow-insights-brief {font-size:10.5px;font-weight:400;opacity:.72;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .refflow-insights-panel[open] .refflow-insights-brief {opacity:.55;}
  .refflow-insights-body {display:flex;flex-direction:column;gap:9px;margin-top:8px;padding-top:7px;border-top:1px solid color-mix(in srgb,currentColor 9%,transparent);}
  .refflow-insights-kpis {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;}
  .refflow-kpi-card {box-sizing:border-box;padding:6px 4px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 12%,transparent);background:var(--material-background,light-dark(#ffffff,#252930));color:inherit;cursor:pointer;user-select:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;min-width:0;transition:border-color .12s ease,background-color .12s ease;}
  .refflow-kpi-card:hover,.refflow-kpi-card.is-active {border-color:color-mix(in srgb,var(--color-accent,#245ac7) 48%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 8%,transparent);}
  .refflow-kpi-card:focus-visible,.refflow-year-btn:focus-visible,.refflow-facet-pill:focus-visible {outline:1.5px solid var(--color-accent,#245ac7);outline-offset:1px;}
  .refflow-kpi-val {font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--color-accent,light-dark(#1d4ed8,#93c5fd));line-height:1.2;}
  .refflow-kpi-lbl {font-size:10.5px;line-height:1.25;opacity:.78;white-space:normal;word-break:keep-all;max-width:100%;}
  .refflow-kpi-progress {width:82%;height:3px;border-radius:999px;background:color-mix(in srgb,currentColor 11%,transparent);overflow:hidden;margin-top:1px;}
  .refflow-kpi-progress-fill {height:100%;border-radius:999px;background:var(--color-accent,light-dark(#245ac7,#7aa7ff));transition:width .2s ease;}
  .refflow-insights-sec {display:flex;flex-direction:column;gap:5px;}
  .refflow-insights-head {font-size:11px;font-weight:600;opacity:.76;display:flex;justify-content:space-between;align-items:center;}
  .refflow-year-bars {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;align-items:stretch;}
  .refflow-year-btn {box-sizing:border-box;padding:5px 4px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 11%,transparent);background:var(--material-background,light-dark(#ffffff,#252930));color:inherit;cursor:pointer;user-select:none;display:flex;flex-direction:column;justify-content:space-between;gap:3px;align-items:stretch;min-width:0;transition:border-color .12s ease,background-color .12s ease;}
  .refflow-year-btn:hover,.refflow-year-btn.is-active {border-color:color-mix(in srgb,var(--color-accent,#245ac7) 52%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 10%,transparent);}
  .refflow-year-count {text-align:center;font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.2;color:var(--color-accent,light-dark(#1d4ed8,#93c5fd));}
  .refflow-year-track {height:22px;display:flex;align-items:flex-end;justify-content:center;padding:0 4px;}
  .refflow-year-fill {width:72%;min-height:3px;border-radius:3px 3px 0 0;background:linear-gradient(180deg,color-mix(in srgb,var(--color-accent,#245ac7) 82%,transparent),color-mix(in srgb,var(--color-accent,#245ac7) 48%,transparent));transition:height .2s ease;}
  .refflow-year-btn.is-peak .refflow-year-fill {background:linear-gradient(180deg,var(--color-accent,light-dark(#1d4ed8,#7aa7ff)),color-mix(in srgb,var(--color-accent,#245ac7) 70%,transparent));}
  .refflow-year-lbl {text-align:center;font-size:10.5px;line-height:1.25;font-variant-numeric:tabular-nums;opacity:.82;white-space:nowrap;}
  .refflow-facet-pills {display:flex;flex-wrap:wrap;gap:4px;}
  .refflow-facet-pill {box-sizing:border-box;padding:2px 8px;min-height:21px;max-width:100%;border-radius:999px;border:1px solid color-mix(in srgb,currentColor 14%,transparent);background:var(--material-background,light-dark(#ffffff,#252930));color:inherit;font-size:11px;line-height:1.35;cursor:pointer;user-select:none;display:inline-flex;align-items:center;gap:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;transition:border-color .12s ease,background-color .12s ease,color .12s ease;}
  .refflow-facet-pill:hover,.refflow-facet-pill.is-active {color:var(--color-accent,#245ac7);border-color:color-mix(in srgb,var(--color-accent,#245ac7) 48%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 10%,transparent);font-weight:500;}
  .refflow-retracted-alert {box-sizing:border-box;padding:5px 8px;border-radius:6px;border:1px solid light-dark(rgba(220,38,38,.32),rgba(248,113,113,.38));background:light-dark(rgba(220,38,38,.07),rgba(248,113,113,.1));color:light-dark(#b91c1c,#fca5a5);font-size:11px;font-weight:600;cursor:pointer;user-select:none;display:flex;align-items:center;justify-content:center;gap:4px;transition:background-color .12s ease,border-color .12s ease;}
  .refflow-retracted-alert:hover,.refflow-retracted-alert.is-active {border-color:light-dark(#dc2626,#f87171);background:light-dark(rgba(220,38,38,.14),rgba(248,113,113,.2));}

  /* Interactive Ready / Empty Call-to-Action Card */
  .refflow-ready-card {display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:16px 12px;margin:4px 0;border-radius:8px;border:1px dashed color-mix(in srgb,currentColor 16%,transparent);background:color-mix(in srgb,currentColor 2%,transparent);font-size:12px;}
  .refflow-ready-card[hidden] {display:none!important;}
  .refflow-ready-title {margin:0;font-size:12.5px;font-weight:600;opacity:.9;}
  .refflow-ready-desc {margin:0;font-size:11.5px;opacity:.68;line-height:1.45;max-width:260px;}
  .refflow-ready-actions {display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:2px;}
  .refflow-ready-btn {appearance:none;min-width:0!important;min-height:26px!important;height:auto!important;max-height:none!important;margin:0!important;padding:4px 11px!important;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:var(--material-background,transparent);color:inherit;font-size:11.5px!important;line-height:1.35!important;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;gap:4px;}
  .refflow-ready-btn:hover {background:color-mix(in srgb,currentColor 6%,transparent);}
  .refflow-ready-btn.is-primary {border-color:color-mix(in srgb,var(--color-accent,#245ac7) 45%,transparent);background:color-mix(in srgb,var(--color-accent,#245ac7) 12%,transparent);color:var(--color-accent,light-dark(#1d4ed8,#93c5fd));font-weight:600;}
  .refflow-ready-btn.is-primary:hover {background:color-mix(in srgb,var(--color-accent,#245ac7) 19%,transparent);}

  /* Detailed-mode in-text citation context preview */
  .zotero-editpane-related[data-refflow-item-id] .reference-context-preview {margin:2px 0 0 calc(max(22px,calc(var(--refflow-number-width,3ch) + 2px)) + 7px);padding:3px 6px;border-radius:4px;background:color-mix(in srgb,var(--color-accent,#245ac7) 6%,transparent);border-inline-start:2px solid color-mix(in srgb,var(--color-accent,#245ac7) 40%,transparent);font-size:11px;line-height:1.38;opacity:.86;cursor:pointer;}
  .zotero-editpane-related[data-refflow-item-id] .reference-context-preview:hover {background:color-mix(in srgb,var(--color-accent,#245ac7) 11%,transparent);}
`;
