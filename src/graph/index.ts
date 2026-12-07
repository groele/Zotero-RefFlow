import { validateGraph, graphColor } from "../modules/graphModel";
import { formatGraphStatus } from "./graphStatus";

const ns = "http://www.w3.org/2000/svg";
const svg = document.querySelector<SVGSVGElement>("#graph")!;
const status = document.querySelector<HTMLElement>("#status")!;
const empty = document.querySelector<HTMLElement>("#empty")!;
const detail = document.querySelector<HTMLElement>("#detail")!;
const filterInput = document.querySelector<HTMLInputElement>("#filter");
const labelsBtn = document.querySelector<HTMLButtonElement>("#toggle-labels");
const lang = navigator.language.toLowerCase();
const zh = lang.startsWith("zh"), it = lang.startsWith("it");
const i18n = {
  title: zh ? "文献关系图" : it ? "Grafo della ricerca" : "Research graph",
  fitView: zh ? "适应视图" : it ? "Adatta vista" : "Fit view",
  labels: zh ? "标签" : it ? "Etichette" : "Labels",
  filterPlaceholder: zh ? "筛选标题/作者/年份…" : it ? "Filtra titolo/anno…" : "Filter title/author/year…",
  zoomIn: zh ? "放大" : it ? "Ingrandisci" : "Zoom in",
  zoomOut: zh ? "缩小" : it ? "Rimpicciolisci" : "Zoom out",
  ariaLabel: zh ? "研究相似性关系图" : it ? "Grafo di somiglianza della ricerca" : "Research similarity graph",
  legend: zh
    ? "滚轮缩放 · 拖拽平移 · 双击节点打开；连线表示研究相似性，深色/红色节点已在 Zotero 文库中。"
    : it
      ? "Rotellina per zoom · Doppio clic per aprire. I collegamenti indicano somiglianza; i nodi rossi sono in Zotero."
      : "Scroll to zoom · Drag to pan · Double-click node to open. Links indicate similarity; red nodes are in Zotero.",
  emptyPrompt: zh ? "先添加起始文献，再构建关系图。" : it ? "Aggiungi un elemento di origine, quindi crea il grafo." : "Add a paper as an origin, then build its graph.",
  notLoaded: zh ? "尚未加载关系图" : it ? "Nessun grafo caricato" : "No graph loaded",
};
document.documentElement.lang = zh ? "zh-CN" : it ? "it-IT" : "en-US";
document.querySelector("header strong span")!.textContent = i18n.title;
document.querySelector("#reset")!.textContent = i18n.fitView;
document.querySelector("#zoom-in")!.setAttribute("aria-label", i18n.zoomIn);
document.querySelector("#zoom-out")!.setAttribute("aria-label", i18n.zoomOut);
if (labelsBtn) labelsBtn.textContent = i18n.labels;
if (filterInput) {
  filterInput.placeholder = i18n.filterPlaceholder;
  filterInput.setAttribute("aria-label", i18n.filterPlaceholder);
}
document.querySelector("footer small")!.textContent = i18n.legend;
svg.setAttribute("aria-label", i18n.ariaLabel);

let data: any = { nodes: {}, edges: [] }, selected = "", hover = "", filterText = "", showLabels = true;
let scale = 1, panX = 0, panY = 0;
const layer = document.createElementNS(ns, "g");
svg.append(layer);
const circles = new Map<string, SVGCircleElement>();
const labels = new Map<string, SVGTextElement>();
const landmarkIds = new Set<string>();
const edgeEls: Array<{ aId: string; bId: string; line: SVGLineElement }> = [];
const adjacency = new Map<string, Set<string>>();

const emit = (type: string, paperId: string) =>
  window.dispatchEvent(new CustomEvent("refflow-graph-event", { detail: { version: 1, type, paperId } }));
const transform = () =>
  layer.setAttribute("transform", `translate(${panX},${panY}) translate(500,300) scale(${scale}) translate(-500,-300)`);
const reset = () => { scale = 1; panX = panY = 0; transform(); };

document.querySelector("#reset")!.addEventListener("click", reset);
document.querySelector("#zoom-in")!.addEventListener("click", () => { scale = Math.min(5, scale * 1.25); transform(); });
document.querySelector("#zoom-out")!.addEventListener("click", () => { scale = Math.max(0.25, scale / 1.25); transform(); });

labelsBtn?.addEventListener("click", () => {
  showLabels = !showLabels;
  labelsBtn.classList.toggle("active", showLabels);
  labelsBtn.setAttribute("aria-pressed", String(showLabels));
  syncHighlights();
});

filterInput?.addEventListener("input", () => { filterText = filterInput.value.trim().toLowerCase(); syncHighlights(); });
filterInput?.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && filterInput.value) { ev.preventDefault(); filterInput.value = ""; filterText = ""; syncHighlights(); }
});

svg.addEventListener("wheel", (event) => {
  event.preventDefault();
  const box = svg.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const vx = ((event.clientX - box.left) / box.width) * 1000;
  const vy = ((event.clientY - box.top) / box.height) * 600;
  const factor = event.deltaY < 0 ? 1.16 : 1 / 1.16;
  const nextScale = Math.max(0.25, Math.min(5, scale * factor));
  const ratio = nextScale / scale;
  panX = (vx - 500) * (1 - ratio) + panX * ratio;
  panY = (vy - 300) * (1 - ratio) + panY * ratio;
  scale = nextScale;
  transform();
}, { passive: false });

let drag: { x: number; y: number; px: number; py: number } | undefined;
svg.addEventListener("pointerdown", (event) => {
  if ((event.target as Element).closest("circle")) return;
  drag = { x: event.clientX, y: event.clientY, px: panX, py: panY };
  svg.setPointerCapture(event.pointerId);
});
svg.addEventListener("pointermove", (event) => {
  if (!drag) return;
  const box = svg.getBoundingClientRect();
  panX = drag.px + ((event.clientX - drag.x) * 1000) / Math.max(1, box.width);
  panY = drag.py + ((event.clientY - drag.y) * 600) / Math.max(1, box.height);
  transform();
});
svg.addEventListener("pointerup", () => { drag = undefined; });
svg.addEventListener("pointercancel", () => { drag = undefined; });

function shortLabel(node: any): string {
  const rawName = String(node.authors?.[0]?.name || "").trim();
  const surname = rawName ? rawName.split(/\s+/).pop() || rawName : String(node.title || "").slice(0, 14);
  return [surname, node.year].filter(Boolean).join(" ");
}

function matchesFilter(node: any): boolean {
  if (!filterText) return false;
  const hay = [node.title, node.year, node.venue, ...(node.authors || []).map((a: any) => a?.name)].join(" ").toLowerCase();
  return hay.includes(filterText);
}

function syncHighlights() {
  const focusId = hover || selected;
  const neighbors = focusId ? adjacency.get(focusId) || new Set<string>() : undefined;
  const matchedIds = new Set<string>();
  if (filterText) {
    for (const node of Object.values(data.nodes) as any[]) {
      if (matchesFilter(node)) matchedIds.add(node.paperId);
    }
  }

  for (const [id, circle] of circles) {
    const isSel = id === selected;
    const isHov = id === hover;
    const isNbr = Boolean(neighbors?.has(id));
    const isMatch = matchedIds.has(id);
    const dimByFocus = Boolean(focusId && !isSel && !isHov && !isNbr);
    const dimByFilter = Boolean(filterText && !isMatch && !isSel && !isHov);
    circle.classList.toggle("selected", isSel);
    circle.classList.toggle("hover", isHov);
    circle.classList.toggle("neighbor", isNbr && !isSel && !isHov);
    circle.classList.toggle("match", isMatch);
    circle.classList.toggle("dim", dimByFocus || dimByFilter);
    circle.setAttribute("aria-pressed", String(isSel));

    const lbl = labels.get(id);
    if (lbl) {
      const visible = showLabels && (isSel || isHov || isMatch || (!filterText && (landmarkIds.has(id) || isNbr)));
      lbl.style.display = visible ? "" : "none";
      lbl.classList.toggle("dim", (dimByFocus || dimByFilter) && !isSel && !isHov && !isMatch);
    }
  }

  for (const { aId, bId, line } of edgeEls) {
    const incident = Boolean(focusId && (aId === focusId || bId === focusId));
    line.classList.toggle("active", incident);
    line.classList.toggle("dim", Boolean(focusId && !incident));
  }
}

function setState(state: { selected?: string; hover?: string }) {
  if (state.selected !== undefined) selected = state.selected;
  if (state.hover !== undefined) hover = state.hover;
  syncHighlights();
  const node = Object.values(data.nodes).find((row: any) => row.paperId === (hover || selected)) as any;
  detail.textContent = node
    ? [
        node.title,
        node.year,
        (node.authors || []).slice(0, 3).map((a: any) => a.name).join(" / "),
        node.citationCount !== undefined ? `Cited ${node.citationCount}` : "",
      ].filter(Boolean).join(" · ")
    : "";
}

function clear(message = i18n.emptyPrompt) {
  data = { nodes: {}, edges: [] };
  layer.replaceChildren();
  circles.clear(); labels.clear(); landmarkIds.clear(); edgeEls.length = 0; adjacency.clear();
  selected = hover = "";
  empty.hidden = false; empty.textContent = message; detail.textContent = ""; status.textContent = i18n.notLoaded;
  reset();
}

function setGraph(raw: any, options: { origins?: string[]; retrievedAt?: string; partialOrigins?: number; source?: string } = {}) {
  const next = validateGraph(raw);
  data = next;
  layer.replaceChildren();
  circles.clear(); labels.clear(); landmarkIds.clear(); edgeEls.length = 0; adjacency.clear();
  reset();

  const entries = Object.entries(next.nodes), positions = new Map<string, [number, number]>();
  const keyToPaperId = new Map<string, string>();
  for (const [k, node] of entries as any) keyToPaperId.set(k, node.paperId);

  const ranked = [...(entries as any[])]
    .sort(([, a], [, b]) => (Number(b.citationCount) || 0) - (Number(a.citationCount) || 0))
    .slice(0, 9);
  for (const [, node] of ranked) landmarkIds.add(node.paperId);
  if (next.start_id && next.nodes[next.start_id]) landmarkIds.add(next.nodes[next.start_id].paperId);

  const provided = entries.every(([, node]: any) => Array.isArray(node.pos) && node.pos.length >= 2 && node.pos.slice(0, 2).every(Number.isFinite));
  const xs = entries.map(([, node]: any) => (provided ? node.pos[0] : 0)), ys = entries.map(([, node]: any) => (provided ? node.pos[1] : 0));
  const lowX = Math.min(...xs), lowY = Math.min(...ys), rangeX = Math.max(1, Math.max(...xs) - lowX), rangeY = Math.max(1, Math.max(...ys) - lowY);
  const factor = Math.min(840 / rangeX, 470 / rangeY), centerX = (Math.max(...xs) + lowX) / 2, centerY = (Math.max(...ys) + lowY) / 2;
  entries.forEach(([key, node]: any, index) => {
    const angle = index * 2.399963229728653, radius = 230 * Math.sqrt((index + 1) / Math.max(1, entries.length));
    positions.set(
      key,
      provided
        ? [500 + (node.pos[0] - centerX) * factor, 300 + (node.pos[1] - centerY) * factor]
        : [500 + radius * Math.cos(angle) * 1.7, 300 + radius * Math.sin(angle)],
    );
  });

  const edgeLayer = document.createElementNS(ns, "g");
  edgeLayer.classList.add("edges");
  layer.append(edgeLayer);
  for (const [a, b, weight] of next.edges) {
    const start = positions.get(a)!, end = positions.get(b)!, line = document.createElementNS(ns, "line");
    for (const [k, v] of Object.entries({ x1: start[0], y1: start[1], x2: end[0], y2: end[1], "stroke-opacity": Math.max(0.08, Math.min(0.5, weight * 2)) })) {
      line.setAttribute(k, String(v));
    }
    edgeLayer.append(line);
    const aId = keyToPaperId.get(a) || a, bId = keyToPaperId.get(b) || b;
    edgeEls.push({ aId, bId, line });
    if (!adjacency.has(aId)) adjacency.set(aId, new Set());
    if (!adjacency.has(bId)) adjacency.set(bId, new Set());
    adjacency.get(aId)!.add(bId);
    adjacency.get(bId)!.add(aId);
  }

  const nodesLayer = document.createElementNS(ns, "g");
  const labelsLayer = document.createElementNS(ns, "g");
  labelsLayer.classList.add("labels");
  layer.append(nodesLayer, labelsLayer);

  entries.forEach(([key, node]: any, index) => {
    const point = positions.get(key)!, circle = document.createElementNS(ns, "circle");
    const radius = 4 + Math.min(9, Math.log2(1 + Math.max(0, Number(node.citationCount) || 0)));
    circle.setAttribute("cx", String(point[0])); circle.setAttribute("cy", String(point[1]));
    circle.setAttribute("r", String(radius)); circle.setAttribute("fill", graphColor(node));
    circle.setAttribute("role", "button"); circle.setAttribute("tabindex", "0");
    circle.setAttribute("aria-label", `${node.title}${node.year ? `, ${node.year}` : ""}`);
    const title = document.createElementNS(ns, "title"); title.textContent = node.title; circle.append(title);
    circle.addEventListener("click", () => { setState({ selected: node.paperId }); emit("select", node.paperId); });
    circle.addEventListener("dblclick", () => { emit("open", node.paperId); });
    circle.addEventListener("mouseenter", () => { setState({ hover: node.paperId }); emit("hover", node.paperId); });
    circle.addEventListener("mouseleave", () => { setState({ hover: "" }); emit("hover", ""); });
    circle.addEventListener("focus", () => setState({ hover: node.paperId }));
    circle.addEventListener("blur", () => setState({ hover: "" }));
    circle.addEventListener("keydown", (event) => {
      if (["Enter", " "].includes(event.key)) { event.preventDefault(); circle.dispatchEvent(new MouseEvent("click")); }
      else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const step = ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1;
        const id = (entries[(index + step + entries.length) % entries.length][1] as any).paperId;
        circles.get(id)?.focus();
      }
    });
    nodesLayer.append(circle);
    circles.set(node.paperId, circle);

    const textEl = document.createElementNS(ns, "text");
    textEl.setAttribute("x", String(point[0]));
    textEl.setAttribute("y", String(point[1] - radius - 4));
    textEl.setAttribute("text-anchor", "middle");
    textEl.textContent = shortLabel(node);
    labelsLayer.append(textEl);
    labels.set(node.paperId, textEl);
  });

  empty.hidden = entries.length > 0;
  status.textContent = formatGraphStatus(entries.length, next.edges.length, { ...options, language: zh ? "zh-CN" : it ? "it-IT" : "en-US" });
  setState({ selected: "", hover: "" });
}

const bridge = { version: 1, setGraph, setState, clear, get graphdata() { return data; } };
(window as any).RefFlowGraph = bridge;
Object.defineProperty(window, "app", { value: { get graphdata() { return data; }, paper_to_color: graphColor } });
clear();
