import { config } from "../../package.json";

/**
 * Injects citation graph stylesheets aligned with Zotero 10 native design tokens
 * and full light/dark theme adaptation.
 */
export function addGraphStyles(doc: Document): void {
  const id = `${config.addonRef}-related-container`;
  ztoolkit.UI.appendElement({
    tag: "style",
    id: `${config.addonRef}-graph-style`,
    namespace: "html",
    properties: {
      innerHTML: `
        #${id} {
          color: var(--fill-primary, light-dark(#1f2328, #eeeeee));
          background: var(--material-background, light-dark(#ffffff, #1e1e1e));
          font-family: system-ui, "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
        }
        #${id} * {
          transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
        }
        #${id} .button, #${id} .item, #${id} .filter-button {
          height: 2.1em;
          line-height: 2.1em;
          cursor: pointer;
          border-radius: 5px;
        }
        #${id} .button:hover, #${id} .item.hover {
          background-color: var(--material-mix-quinary, color-mix(in srgb, currentColor 7%, transparent));
        }
        #${id} .item.selected {
          background-color: color-mix(in srgb, var(--color-accent, #245ac7) 16%, transparent);
          border-inline-start: 2px solid var(--color-accent, #245ac7);
        }
        #${id} .filter-button {
          display: inline-block;
          width: 50%;
          border: 1px solid var(--material-border, color-mix(in srgb, currentColor 16%, transparent));
          text-align: center;
          color: var(--fill-primary, light-dark(#1f2328, #eeeeee));
          background: color-mix(in srgb, currentColor 2%, transparent);
          font-weight: 500;
        }
        #${id} .filter-button:hover {
          background-color: color-mix(in srgb, var(--color-accent, #245ac7) 10%, transparent);
        }
        #${id} .filter-button.activate {
          color: #ffffff;
          border-color: var(--color-accent, #245ac7);
          background-color: var(--color-accent, #245ac7);
        }
        #${id} .item.highlight {
          background-color: color-mix(in srgb, var(--color-accent, #245ac7) 14%, transparent);
        }
        #${id} .item.highlight.hover {
          background-color: color-mix(in srgb, var(--color-accent, #245ac7) 22%, transparent);
        }
      `
      + (Zotero.isMac ? "" : `
      #${config.addonRef}-show-hide-graph-view .toolbarbutton-icon {
        width: 16px;
        height: 16px;
      }
      `),
    },
  }, doc.documentElement);
}
