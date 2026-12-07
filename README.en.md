> **v17.3.1 Released**: Maximizes RefFlow icon optical fill inside `20×20` and `16×16` frames and delivers collapsible Literature Insights, PDF Reader selection citation popups, sentence-level citation contexts, non-destructive PDF metadata enrichment, and Common Citing Works frontier discovery. [Release notes](docs/releases/v17.3.1.md)

# Zotero RefFlow

**Zotero Flow Series · Literature Discovery & Citation Exploration**

*Connect each step of research. / 让研究的每一步衔接起来。*

[简体中文](README.md) · [English](README.en.md)

[![Release](https://img.shields.io/badge/version-17.3.1-245ac7?style=flat-square)](https://github.com/groele/Zotero-RefFlow/releases/tag/v17.3.1) · [![Zotero](https://img.shields.io/badge/Zotero-10.0--12.*-245ac7?style=flat-square)](https://www.zotero.org/) · [![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-475569?style=flat-square)](LICENSE) · [Download XPI](https://github.com/groele/Zotero-RefFlow/releases/download/v17.3.1/zotero-refflow.xpi) · [Report an issue](https://github.com/groele/Zotero-RefFlow/issues)

[Key Features](#features) · [Installation & Quick Start](#installation) · [Search Predicates](#search) · [Settings & Sources](#settings) · [Compatibility & Validation](#compatibility) · [Development](#development) · [Zotero Flow Series](#series) · [License & Attribution](#license)

---

<a id="features"></a>

## Key Features

Built for **Zotero 10 – 12**, Zotero RefFlow provides provenance-preserving discovery across references, citing works, related papers, and multi-paper research frontiers.

| Capability | What It Delivers |
|---|---|
| **Segmented Sidebar Workbench** | Top segmented mode bar (**References / Citations / Related**), interactive ready-state extraction cards for uncached items, default-on filter chips with live counts (All / Missing / In Lib / OA / Retracted), 5 sort modes, and multi-select batch actions. |
| **Collapsible Literature Insights** | Zero-latency macro analytics inside a native `<details>` card: **library coverage, OA count, DOI availability, high-frequency mentions (or high-cited count)**, interactive publication timeline bars, and clickable top venue/author facet pills. |
| **Two-Way PDF Reader Sync** | Extracts sentence-level **in-text citation contexts (`mentionContexts`)** for numbered and Author-Year citations with one-click page/coordinate jumps; selecting `[12]` or `(Vaswani et al., 2017)` in Zotero’s PDF Reader displays an inline citation preview card with sidebar locate and one-click import. |
| **Non-Destructive PDF Enrichment** | One-click `✨ Enrich` (and optional auto-enrich) hydrates citation counts, OA PDF links, retraction flags, and missing DOIs via batched OpenAlex requests (with Semantic Scholar fallback) while preserving exact PDF numbering, order, and coordinates. |
| **Multi-Paper Frontier Discovery** | Right-click 2–8 selected library items to **batch prefetch caches**, **find shared references (co-citations)**, or **find common citing works (frontier tracking)**; dialog includes `P1/P2` seed badges, library locate buttons, and BibTeX/RIS/CSV/Markdown export. |
| **Interactive Citation Graph** | Standalone SVG graph with **pointer-centered wheel zoom**, toggleable landmark labels, 1-hop neighborhood highlighting, real-time keyword filtering, and double-click navigation to library items or DOIs. |
| **Safe DOI-First Batch Import** | Normalizes DOIs, deduplicates against Zotero’s native translators, supports optional subcollections, manifest notes, OA PDF downloads, auto-tags, and transactional local batch rollback. |

---

<a id="installation"></a>

## Installation & Quick Start

1. Download [zotero-refflow.xpi](https://github.com/groele/Zotero-RefFlow/releases/download/v17.3.1/zotero-refflow.xpi) (add-on version **17.3.1**; do not install the Source code ZIP).
2. In Zotero, open **Tools → Add-ons**, click the gear menu, and choose **Install Add-on From File**.
3. Select the `.xpi` file and restart Zotero when prompted.

> Update feed: [update.json](https://github.com/groele/Zotero-RefFlow/blob/main/update.json) · Add-on ID: `refflow@groele.github.io`

---

<a id="search"></a>

## Structured Search Predicates

The sidebar search box supports free text, quoted phrases, and composable academic predicates (click `?` inside the search bar for quick-insert chips):

| Example | Filter Behavior |
|---|---|
| `year:2023` / `year:2020-2024` / `year:>=2022` | Publication year, range, or threshold |
| `cited:>=100` / `cited:50-500` | Citation count threshold or range |
| `mentions:>=2` / `m:>0` | In-text citation mention frequency |
| `venue:"Nature Methods"` / `v:CVPR` | Journal or conference venue substring |
| `author:vaswani` / `au:"kaiming he"` | Author name substring |
| `doi:true` / `doi:false` / `doi:10.1038` | DOI presence or prefix |
| `oa:true` / `inlib:false` / `retracted:true` | Open Access, unimported, or retraction status |

---

<a id="settings"></a>

## Settings & Data Sources

Configure six preference tabs under **Zotero → Settings → Zotero RefFlow**: Overview, Retrieval & Parsing, Display & Reader Interaction, Import & Quick Actions, Online Services & Health Probes, and Cache & Maintenance.

- **Distinct Provider Roles**: Local PDF extraction uses Zotero’s native Structured Document Text (SDT) service; online providers include **Crossref**, **OpenAlex**, **Semantic Scholar** (Academic Graph API), **Unpaywall**, and **CNKI**.
- **Privacy & Cancellation**: Every network operation respects `AbortSignal` cancellation and rate limits; credentials are stripped from diagnostic logs.

---

<a id="compatibility"></a>

## Compatibility & Validation

| Item | Scope |
|---|---|
| Current add-on version | 17.3.1 |
| Declared Zotero range | `10.0` through `12.*` |
| Verification boundary | All 439 unit tests, 10 architecture checks, and isolated Zotero 10.0.10 native checks passed. The 360-line limit holds for all 108 source modules (`debtCleared: true`). |

---

<a id="development"></a>

## Development

```powershell
npm ci
npm run tsc
npm run guard
npm test
# Evaluation build (does not promote root installer or update.json)
$env:REFFLOW_NO_PROMOTE = "1"
npm run build-prod
```

- [Dataflow and API Spec](docs/DATAFLOW-AND-API-SPEC.md) · [Release Notes (v17.3.1)](docs/releases/v17.3.1.md) · [v17.3.0 Overview](docs/releases/v17.3.0.md) · [Product Profile](docs/brand/PRODUCT.md) · [Release Tag Policy](docs/release-tag-policy.md)

---

<a id="series"></a>

## The Zotero Flow Series

| Product | Role |
|---|---|
| [Zotero RefFlow](https://github.com/groele/Zotero-RefFlow) | **Discovery** · Reference extraction, citing/frontier discovery, insights, and batch import |
| [Zotero MetaFlow](https://github.com/groele/Zotero-MetaFlow) | **Metadata** · 40+ dimension metadata health checks, repair, and journal rankings |
| [Zotero ViewFlow](https://github.com/groele/Zotero-ViewFlow) | **Preview** · Live CSL bibliography preview and one-click copy |
| [Zotero MindFlow](https://github.com/groele/Zotero-MindFlow) | **Knowledge** · Bidirectional linked notes and force-directed concept graphs |
| [Zotero TaskFlow](https://github.com/groele/Zotero-TaskFlow) | **Tasks** · Reading Kanban, Eisenhower matrix, and Pomodoro timer |
| [Zotero CiteFlow](https://github.com/groele/Zotero-CiteFlow) | **Citation** · Word citation tracking and drag-and-drop insertion |
| [Zotero PaperFlow](https://github.com/groele/Zotero-PaperFlow) | **Submission** · Submission timelines, review cycle analytics, and rebuttal tracking |

Each add-on installs and updates independently and is not an official Zotero product.

---

<a id="license"></a>

## Origin, License & Attribution

- **Derivative Notice**: Independently maintained derivative of MuiseDestiny (Polygon)’s open-source [zotero-reference / Ethereal Reference](https://github.com/MuiseDestiny/zotero-reference), licensed under [AGPL-3.0-or-later](LICENSE).
- **Third-Party Rights & Credits**: See [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md) and [THIRD_PARTY.md](THIRD_PARTY.md).
