import { config } from "../../package.json";

export interface GraphViewerResult {
  graphContainer: HTMLDivElement;
  frame: HTMLIFrameElement;
  cleanup: () => void;
}

/** The bundled renderer installs its bridge before the frame's load event. */
export async function waitForGraphRenderer(frame: HTMLIFrameElement, signal: AbortSignal) {
  const win = frame.ownerDocument.defaultView;
  if (!win || signal.aborted || (frame.contentWindow as any)?.RefFlowGraph) return;
  await new Promise<void>(resolve => {
    const done = () => {
      win.clearTimeout(timer);
      frame.removeEventListener("load", done);
      frame.removeEventListener("error", done);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = win.setTimeout(done, 10000);
    frame.addEventListener("load", done, { once: true });
    frame.addEventListener("error", done, { once: true });
    signal.addEventListener("abort", done, { once: true });
  });
}

/**
 * Initializes the embedded graph viewer iframe container and vertical resize splitter.
 */
export function createGraphViewer(
  doc: Document,
  getBoxAfter: () => HTMLElement | undefined,
  mainNode: HTMLElement,
  suffix: string,
  signal: AbortSignal
): GraphViewerResult {

  const minHeight = 200;
  const parsedHeight = Number.parseInt(String(Zotero.Prefs.get(`${config.addonRef}.graphView.height`) || ""), 10);
  const initialHeight = `${Number.isFinite(parsedHeight) ? Math.min(1600, Math.max(minHeight, parsedHeight)) : 400}px`;

  const graphContainer = ztoolkit.UI.createElement(doc, "div", {
    id: "graph-view" + suffix,
    classList: ["refflow-graph-view"],
    styles: {
      width: "100%",
      minHeight: `${minHeight}px`,
      height: initialHeight,
      display: "none",
    }
  }) as HTMLDivElement;

  const frame = doc.createElementNS("http://www.w3.org/1999/xhtml", "iframe") as HTMLIFrameElement;
  frame.style.border = "none";
  frame.style.outline = "none";
  frame.style.width = "100%";
  frame.style.height = graphContainer.style.height;
  frame.style.overflow = "hidden";
  frame.style.backgroundColor = "transparent";
  mainNode.append(graphContainer);

  const resizer = ztoolkit.UI.createElement(doc, "div", {
    styles: {
      height: "1px",
      width: "100%",
      backgroundColor: "#cecece",
      cursor: "ns-resize",
    },
  });
  graphContainer.append(resizer);

  let y = 0;
  let h = 0;
  let drag: AbortController | undefined;

  const mouseMoveHandler = (e: MouseEvent) => {
    const dy = e.clientY - y;
    const hh = h - dy;
    const height = `${hh <= minHeight ? minHeight : hh}px`;
    graphContainer.style.height = height;
    frame.style.height = height;
    const boxAfter = getBoxAfter();
    if (boxAfter) boxAfter.style.height = height;
    Zotero.Prefs.set(`${config.addonRef}.graphView.height`, height);
  };

  const mouseUpHandler = () => {
    frame.style.display = "";
    drag?.abort();
    drag = undefined;
  };

  const mouseDownHandler = (e: MouseEvent) => {
    frame.style.display = "none";
    y = e.clientY;
    const rect = graphContainer.getBoundingClientRect();
    h = rect.height;
    drag?.abort();
    const controller: AbortController = new (doc.defaultView as any).AbortController();
    drag = controller;
    doc.addEventListener("mousemove", mouseMoveHandler, { signal: controller.signal });
    doc.addEventListener("mouseup", mouseUpHandler, { signal: controller.signal });
    doc.defaultView?.addEventListener("blur", mouseUpHandler, { signal: controller.signal });
  };

  resizer.addEventListener("mousedown", mouseDownHandler, { signal });

  const cleanup = () => {
    drag?.abort();
    drag = undefined;
    graphContainer.remove();
  };

  return { graphContainer, frame, cleanup };
}
