import { config } from "../../package.json";
import { getString } from "../utils/locale";
import Utils from "./utils";

export interface TipTag {
  source: string;
  text: string;
  color: string;
  tip?: string;
  url?: string;
  item?: Zotero.Item;
}

export interface TipOptionConfig {
  size: number;
  color: {
    active: string;
    default: string;
  };
}

export class TipDOM {
  public static async translateNode(event: any) {
    if (
      (
        (Zotero.isMac && event.metaKey && !event.ctrlKey) ||
        (!Zotero.isMac && event.ctrlKey)
      ) &&
      Zotero.Prefs.get(`${config.addonRef}.ctrlClickTranslate`)
    ) {
      const node = (event.currentTarget || event.target) as HTMLElement;
      if (!node) return;
      let sourceText = node.getAttribute("sourceText");
      let translatedText = node.getAttribute("translatedText")!;
      ztoolkit.log(sourceText, translatedText);
      if (!sourceText) {
        sourceText = node.innerText;
        node.setAttribute("sourceText", sourceText);
      }
      if (!translatedText) {
        const provider = (Zotero as typeof Zotero & {
          PDFTranslate?: { api: { translate(text: string): Promise<{ result?: string }> } };
        }).PDFTranslate;
        translatedText = (provider ? (await provider.api.translate(sourceText))?.result : undefined) || "";
        if (!translatedText) {
          if (typeof ztoolkit !== "undefined" && ztoolkit.ProgressWindow) {
            (new ztoolkit.ProgressWindow("Translate"))
              .createLine({ text: getString("tip-translate-unavailable") || "PDF Translate plugin not detected or translation failed", type: "fail" })
              .show();
          }
          return;
        }
        node.setAttribute("translatedText", translatedText);
      }

      if (node.innerText === sourceText) {
        ztoolkit.log("-> translatedText");
        node.innerText = translatedText;
      } else if (node.innerText === translatedText) {
        node.innerText = sourceText;
        ztoolkit.log("-> sourceText");
      }
    }
  }

  public static buildContentNode(
    doc: Document,
    title: string,
    tags: TipTag[],
    descriptions: string[],
    content: string,
    isSelect: boolean,
    utils: Utils,
    win: Window,
    onClear: () => void
  ): HTMLDivElement {
    return ztoolkit.UI.createElement(
      doc,
      "div",
      {
        classList: [`${config.addonRef}-tip`],
        styles: {
          padding: "0px",
          width: "100%",
          display: isSelect ? "" : "none"
        },
        subElementOptions: [
          {
            tag: "span",
            classList: ["title"],
            styles: {
              display: "block",
              fontWeight: "600",
              marginBottom: "6px",
              fontSize: "1.1em",
              lineHeight: "1.45",
              color: Zotero.Prefs.get(`${config.addonRef}.tipUseNativeTheme`) !== false
                ? "var(--color-accent, light-dark(#245ac7, #7aa7ff))"
                : ((Zotero.Prefs.get(`${config.addonRef}.tipTitleColor`) as string) || "var(--fill-primary, #1e293b)")
            },
            directAttributes: {
              innerText: title
            },
            listeners: [
              {
                type: "click",
                listener: (e: any) => this.translateNode(e)
              }
            ]
          },
          ...(tags && tags.length > 0 ? [{
            tag: "div",
            id: "tags",
            styles: {
              width: "100%",
            },
            subElementOptions: ((tagList) => {
              if (!tagList) return [];
              return tagList.map(tag => ({
                tag: "span",
                directAttributes: {
                  innerText: tag.text,
                  ...(tag.tip ? { title: tag.tip } : {})
                },
                styles: {
                  backgroundColor: `color-mix(in srgb, ${tag.color} 15%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${tag.color} 38%, transparent)`,
                  borderRadius: "999px",
                  margin: "3px 6px 3px 0",
                  display: "inline-block",
                  padding: "1px 8px",
                  fontSize: "11.5px",
                  fontWeight: "500",
                  color: "var(--fill-primary, light-dark(#1f2328, #eeeeee))",
                  cursor: "pointer",
                  userSelect: "none"
                },
                listeners: [
                  {
                    type: "click",
                    listener: () => {
                      if (tag.url) {
                        Zotero.launchURL(tag.url);
                      } else if (tag.item) {
                        onClear();
                        (utils as any).selectItemInLibrary(tag.item, win);
                      } else {
                        utils.copyText(tag.text);
                      }
                    }
                  }
                ]
              }));
            })(tags) as any
          }] : []),
          ...(descriptions && descriptions.length > 0 ? [{
            tag: "div",
            id: "descriptions",
            styles: {
              marginBottom: "0.25em"
            },
            children: ((descList) => {
              if (!descList) return [];
              return descList.map(text => ({
                tag: "span",
                id: "content",
                styles: {
                  display: "block",
                  lineHeight: "1.5em",
                  opacity: "0.5",
                  cursor: "pointer",
                  userSelect: "none"
                },
                properties: {
                  innerText: text
                },
                listeners: [
                  {
                    type: "click",
                    listener: () => {
                      utils.copyText(text);
                    }
                  }
                ]
              }));
            })(descriptions) as any
          }] : []),
          {
            tag: "span",
            id: "content",
            properties: {
              innerText: content
            },
            styles: {
              display: "block",
              lineHeight: "1.5em",
              textAlign: "justify",
              opacity: "0.8",
              maxHeight: "300px",
              overflowY: "auto",
              marginTop: ".25em"
            },
            listeners: [
              {
                type: "click",
                listener: (e: any) => this.translateNode(e)
              }
            ]
          }
        ]
      }
    ) as HTMLDivElement;
  }

  public static buildOptionDot(
    doc: Document,
    index: number,
    isSelect: boolean,
    tags: TipTag[],
    according: string,
    option: TipOptionConfig,
    onClick: () => void
  ): HTMLDivElement {
    let optionNode: HTMLDivElement;
    optionNode = ztoolkit.UI.createElement(
      doc,
      "div",
      {
        id: `option-${index}`,
        styles: {
          width: `${option.size}px`,
          height: `${option.size}px`,
          borderRadius: "50%",
          backgroundColor: isSelect ? option.color.active : option.color.default,
          marginLeft: `${option.size * 0.5}px`,
          marginRight: `${option.size * 0.5}px`,
          cursor: "pointer",
          transition: "background-color 0.23s linear"
        },
        listeners: [
          {
            type: "click",
            listener: onClick
          },
          {
            type: "mouseenter",
            listener: (event: any) => {
              const tag = tags.find(t => t.source);
              const source = (
                (tag && tag.source && according && `${tag.source} view according to ${according}`) ||
                "reference view"
              );
              const target = (optionNode || event?.currentTarget || doc.getElementById(`option-${index}`)) as HTMLElement;
              if (target) target.title = source;
            }
          },
          {
            type: "mouseleave",
            listener: () => {}
          }
        ]
      }
    ) as HTMLDivElement;
    return optionNode;
  }

  public static insertOptionNode(optionContainer: HTMLElement, optionNode: HTMLElement, index: number) {
    const optionNodes = [...optionContainer.querySelectorAll("[id^=option]")] as HTMLElement[];
    if (optionNodes.length === 0) {
      optionContainer.appendChild(optionNode);
    } else {
      const getIndex = (node: HTMLElement) => Number(node.id.split("-")[1]);
      for (let i = 0; i < optionNodes.length; i++) {
        if (index > getIndex(optionNodes[i])) {
          if (i + 1 < optionNodes.length) {
            if (index < getIndex(optionNodes[i + 1])) {
              optionContainer.insertBefore(optionNode, optionNodes[i + 1]);
              break;
            }
          } else {
            optionContainer.appendChild(optionNode);
            break;
          }
        } else {
          optionContainer.insertBefore(optionNode, optionNodes[i]);
          break;
        }
      }
    }
  }
}

export default TipDOM;
