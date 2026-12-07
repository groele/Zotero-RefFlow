> **v17.3.1 现已发布**：放大侧栏与标题栏图标画布占比，配合可折叠文献全景洞察、PDF 阅读器划词引文速览、正文引用语境摘要、无损批量指标补全与共同施引前沿追踪，打造一站式文献发现与精读闭环。[查看更新说明](docs/releases/v17.3.1.md)

# Zotero RefFlow

**Zotero Flow Series · 文献发现与引文探索引擎**

*让研究的每一步衔接起来。 / Connect each step of research.*

[简体中文](README.md) · [English](README.en.md)

[![当前版本](https://img.shields.io/badge/version-17.3.1-245ac7?style=flat-square)](https://github.com/groele/Zotero-RefFlow/releases/tag/v17.3.1) · [![Zotero](https://img.shields.io/badge/Zotero-10.0--12.*-245ac7?style=flat-square)](https://www.zotero.org/) · [![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-475569?style=flat-square)](LICENSE) · [下载 XPI](https://github.com/groele/Zotero-RefFlow/releases/download/v17.3.1/zotero-refflow.xpi) · [问题反馈](https://github.com/groele/Zotero-RefFlow/issues)

[核心能力](#features) · [安装与上手](#installation) · [高阶检索语法](#search) · [设置与数据源](#settings) · [兼容性与验证](#compatibility) · [开发指南](#development) · [Zotero Flow 系列](#series) · [许可与致谢](#license)

---

<a id="features"></a>

## 核心能力全景

Zotero RefFlow 面向深度文献调研与论文精读场景，为 **Zotero 10 ~ 12** 提供方向明确、来源可追溯的参考文献、施引文献、相关研究与多文献前沿发现工作流。

| 能力模块 | 核心功能与体验亮点 |
|---|---|
| **侧栏全景工作台** | 顶部三段式切换栏（**参考文献 / 施引文献 / 相关文献**），未缓存条目提供一键引导卡片；默认开启实时计数筛选胶囊（全部 / 未入库 / 已入库 / OA / 已撤稿）、5 维排序（原始 / 年份 / 被引 / 文中频次 / 未入库优先）与多选批量操作栏。 |
| **可折叠文献全景洞察** | 零网络延迟聚合展示**已入库占比、OA 数、DOI 覆盖率、正文高频提及（或高被引）**、交互式发表年代分布柱状条及核心期刊 / 高频作者一键过滤胶囊；默认单行紧凑收起，点击即展开。 |
| **PDF 阅读器双向闭环** | 解析本地 PDF 时自动提取数字编号与 `Author-Year` 引文的**正文引用语境句子（`mentionContexts`）**并支持点击页码跳转原文段落；在 PDF 阅读器中划选 `[12]` 或 `(Vaswani et al., 2017)` 时即时弹出引文速览卡，支持一键定位侧栏或导入文库。 |
| **无损批量元数据补全** | 针对本地 PDF 提取的参考文献列表，提供一键 `✨ 补全`（及可选自动开关），在 100% 保留 PDF 原始编号、顺序与页码坐标的前提下，通过 OpenAlex 单请求批量水合被引次数、OA 全文链接、撤稿预警与缺失 DOI。 |
| **多文献协同发现工作台** | 在条目列表多选 2～8 篇论文右键即可**批量预取缓存**、**发现共同参考文献（回顾基石）**或**发现共同施引文献（前沿追踪）**；弹窗支持 `P1/P2` 种子归属胶囊、在库检测与直达定位，以及 BibTeX / RIS / CSV / Markdown 多格式导出。 |
| **交互式引证关系图谱** | 独立 SVG 关系图支持**光标锚点滚轮缩放**、核心节点短标签及显隐开关、一跳邻域拓扑高亮、图内实时关键词筛选，以及双击节点直达 Zotero 条目或 DOI 原文；支持侧栏与独立图谱双向联动。 |
| **高精准导入与事务撤回** | 严格遵循 DOI 归一化查重与 Zotero 原生翻译器创建条目，支持可选自动子分类、批次清单笔记、OA 全文下载、自动标签，以及持久化本地批次日志与安全事务撤回。 |

---

<a id="installation"></a>

## 安装与快速上手

### 安装插件
1. 下载 [zotero-refflow.xpi](https://github.com/groele/Zotero-RefFlow/releases/download/v17.3.1/zotero-refflow.xpi)（版本 **17.3.1**，请勿下载源码压缩包）。
2. 在 Zotero 打开 **工具 → 附加组件**，点击右上角齿轮图标选择 **从文件安装附加组件**。
3. 选中下载的 `.xpi` 文件完成安装并按提示重启 Zotero。

> 更新清单：[update.json](https://github.com/groele/Zotero-RefFlow/blob/main/update.json) · 插件 ID：`refflow@groele.github.io`

### 三步上手
1. 在 Zotero 选中任意常规文献条目，展开右侧栏 **Zotero RefFlow 参考文献**。
2. 点击引导卡片中的 **⚡ 智能获取参考文献**（或直接切换顶部 **施引文献 / 相关文献**）。
3. 使用筛选胶囊、全景洞察或检索语法锁定目标文献，点击 `+` 单条导入或通过多选操作栏批量入库 / 导出 BibTeX。

---

<a id="search"></a>

## 高阶学术检索语法

侧栏搜索框支持自由文本、双引号精确短语以及组合学术谓词（可点击搜索框右侧 `?` 一键填入常用条件）：

| 语法示例 | 作用说明 |
|---|---|
| `year:2023` / `year:2020-2024` / `year:>=2022` | 按发表年份、年份区间或起止阈值筛选 |
| `cited:>=100` / `cited:50-500` | 按被引次数阈值筛选 |
| `mentions:>=2` / `m:>0` | 按论文正文提及频次筛选精读核心文献 |
| `venue:"Nature Methods"` / `v:CVPR` | 按期刊或会议名称筛选 |
| `author:vaswani` / `au:"kaiming he"` | 按作者姓名筛选 |
| `doi:true` / `doi:false` / `doi:10.1038` | 按是否含 DOI 或 DOI 前缀筛选 |
| `oa:true` / `inlib:false` / `retracted:true` | 按开放获取、未入库或撤稿预警状态筛选 |

---

<a id="settings"></a>

## 设置与多数据源边界

在 **Zotero → 设置 → Zotero RefFlow** 中可配置 6 个功能标签页：总览开关、检索与解析策略、侧栏卡片与阅读器交互、批量导入与快捷操作、在线 API 凭据与连通性探针、分项缓存配额与维护。

- **多源独立分工与真实边界**：
  - **本地 PDF**：基于 Zotero 原生结构化文本（SDT）提取，保留原始编号、页码坐标与正文引用语境；扫描版 PDF 需先进行 OCR。
  - **在线学术数据源**：集成 **Crossref**、**OpenAlex**、**Semantic Scholar**（官方 Academic Graph API）、**Unpaywall**（OA 全文发现）与 **CNKI**，各来源覆盖度、排序与限流策略相互独立。
  - **缓存与隐私**：按论文独立 JSON 存储并受容量与过期策略管理；所有网络请求支持即时中止，API Key 等凭据在诊断日志中自动脱敏。

---

<a id="compatibility"></a>

## 兼容性与验证范围

| 项目 | 说明 |
|---|---|
| 当前插件版本 | 17.3.1 |
| 声明兼容的 Zotero 版本 | `10.0` 至 `12.*` |
| 工程与质量验证 | 439 项单元测试、10 项架构合规守卫及 Zotero 10.0.10 隔离原生宿主验收全部通过；全仓 108 个源码模块严格 $\le 360$ 行（零历史行数债务）。 |

---

<a id="development"></a>

## 开发与本地构建

```powershell
npm ci
npm run tsc
npm run guard
npm test
# 评估构建（不改写根目录正式发布包与 update.json）
$env:REFFLOW_NO_PROMOTE = "1"
npm run build-prod
```

- [数据源与接口规范](docs/DATAFLOW-AND-API-SPEC.md) · [最新版本说明 (v17.3.1)](docs/releases/v17.3.1.md) · [v17.3.0 功能详述](docs/releases/v17.3.0.md) · [产品档案](docs/brand/PRODUCT.md) · [发布标签规范](docs/release-tag-policy.md)

---

<a id="series"></a>

## Zotero Flow 系列插件

| 产品 | 定位 |
|---|---|
| [Zotero RefFlow](https://github.com/groele/Zotero-RefFlow) | **文献发现** · 参考文献提取、施引与前沿追踪、全景洞察与批量入库 |
| [Zotero MetaFlow](https://github.com/groele/Zotero-MetaFlow) | **元数据治理** · 40+ 维度元数据体检、补全与期刊分区标注 |
| [Zotero ViewFlow](https://github.com/groele/Zotero-ViewFlow) | **引文预览** · 侧栏实时 CSL 引用预览与一键复制 |
| [Zotero MindFlow](https://github.com/groele/Zotero-MindFlow) | **知识图谱** · 双向链接网状笔记与力导向概念导图 |
| [Zotero TaskFlow](https://github.com/groele/Zotero-TaskFlow) | **阅读推进** · 四象限排期、敏捷看板与科研番茄钟 |
| [Zotero CiteFlow](https://github.com/groele/Zotero-CiteFlow) | **学术写作** · Word 引用状态追踪与拖拽即插引文 |
| [Zotero PaperFlow](https://github.com/groele/Zotero-PaperFlow) | **投稿审稿** · 投稿时间线、审稿周期统计与修回管理 |

各插件独立安装与更新，均非 Zotero 官方产品。

---

<a id="license"></a>

## 项目来源、许可与致谢

- **二次开发声明**：Zotero RefFlow 基于 MuiseDestiny（Polygon）的开源项目 [zotero-reference / Ethereal Reference](https://github.com/MuiseDestiny/zotero-reference) 进行深度架构重构与独立维护，延续遵循 [AGPL-3.0-or-later](LICENSE) 开源许可。
- **第三方声明与致谢**：完整的上游作者署名、第三方依赖许可证及版权核查请参见 [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md) 与 [THIRD_PARTY.md](THIRD_PARTY.md)。
