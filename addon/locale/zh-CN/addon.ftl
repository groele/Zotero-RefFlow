prefs-label = Zotero RefFlow
pane-title =
    .label = { $count ->
        [0] Zotero RefFlow 参考文献
       *[other] Zotero RefFlow 参考文献（{ $count }）
    }
    .tooltiptext = Zotero RefFlow 参考文献
relatedbox-download-oa = 下载开放获取 PDF
relatedbox-force-label = 重新获取
relatedbox-copy-label = 复制列表
relatedbox-cancel-label = 取消
relatedbox-cancelled = 已取消获取
relatedbox-loading = 正在获取参考文献…
relatedbox-pages-label = 页
relatedbox-empty = 未找到参考文献，请检查文本层或换用另一来源
relatedbox-timeout = 获取超时，请重试或换用另一来源
relatedbox-scan-limited = 已达到扫描上限，请核对列表完整性
relatedbox-fetch-label = 获取参考文献
relatedbox-source-label = 参考文献来源
relatedbox-select-item = 请先选择一篇文献
relatedbox-fetch-error = 获取失败，请重试
tabpanel-reader-tab-label = RefFlow 引文
relatedbox-number-label = 条参考文献：
relatedbox-refresh-label = 刷新
relatedbox-search-placeholder = 搜索
relatedbox-batch-import = ⚡ 批量导入
relatedbox-rollback = ↩️ 撤回
relatedbox-copy-all-tooltip = 双击标题复制全部参考文献列表
relatedbox-copy-success = 已成功复制参考文献列表至剪贴板
relatedbox-retracted-badge = 🚨 已撤稿
relatedbox-retracted-reason = 该论文已被学术期刊或机构撤回
relatedbox-no-importable = 未检测到可导入的参考文献
relatedbox-rollback-success = 已成功撤回 { $count } 篇导入文献
relatedbox-no-rollback-batch = 未找到可撤回的批次记录
relatedbox-source-tooltip = 当前来源: { $source } (点击切换模式，长按强制更新)

pane-refresh =
    .tooltiptext = 通过在线 API 重新获取

pane-type =
    .tooltiptext = 文献类型

pane-more =
    .tooltiptext = 更多操作

cards-in-library = 已在 Zotero 文库中

cards-cited = 被引

cards-show-library = 在 Zotero 中显示

cards-import = 通过 DOI 添加到 Zotero

cards-copy-text = 复制参考文献文本

cards-copy-doi = 复制 DOI

cards-copy-url = 复制 URL

cards-open = 在 Zotero 或浏览器中打开

cards-import-selected = 通过 DOI 添加选中的文献

cards-import-all = 通过 DOI 添加全部文献

cards-source-pdf = 来源：PDF

cards-source-online = 来源：在线数据

cards-sort-original = 排序：原始顺序

cards-sort-recency = 排序：发表时间

cards-sort-cited = 排序：被引次数

cards-type-references = 参考文献

cards-type-citations = 施引文献

cards-type-related = 相关文献

cards-work-not-found = 无法识别这篇文献的 DOI，请补充 DOI 后重试

cards-cached-offline = 网络不可用，显示缓存

cards-partial = 部分列表
cards-source-auto = 自动获取（推荐）
cards-source-web = 出版社网页 / XML
cards-auto-empty = 未找到可用列表；请检查 PDF 文本层、DOI 或网络
cards-number-label = 来源列表编号
cards-no-search-results = 没有匹配的参考文献，按 Esc 清除搜索

graph-pane-title =
    .label = 文献关系图
graph-pane-sidenav =
    .tooltiptext = 文献关系图

pane-sidenav =
    .tooltiptext = 参考文献

cards-kept-results = 保留上次结果
cards-refresh-empty-kept = 未获取新列表，保留上次结果
cards-resolving-doi = 正在识别文献 DOI…
cards-context-changed = 文献或文档已改变，请刷新

cards-list-name = 参考文献列表
cards-rollback-retained = 已保留 { $count } 个被复用或修改的导入条目。
cards-rollback-summary = 已完成批次撤回，{ $count } 个条目移至回收站；复用或修改过的内容予以保留。
cards-rollback-failed = 撤回失败，请检查文库权限和批次记录后重试。

cards-latest-attempt = 本次获取

graph-origins-changed = 起始文献已改变，请重新构建关系图。
graph-origin-resolution-failed = Semantic Scholar 未能识别任何起始文献。请检查所选条目后重试。
graph-auth-cancelled = 已取消 Connected Papers 身份验证。

cards-importing-doi = 正在通过 DOI 添加到 Zotero…
cards-import-cancelled = 已取消导入；已完成的文献仍保留在 Zotero
cards-import-failed = DOI 导入失败，请重试
cards-import-summary = 已添加：{ $added }；已存在：{ $existing }；失败：{ $failed }
cards-import-complete = DOI 导入完成
cards-import-downloading = 正在下载开放获取 PDF…
cards-import-download-summary = PDF 已下载：{ $downloaded }；下载失败：{ $failed }
cards-import-error-no-doi = 这篇文献缺少有效 DOI，未创建条目。请核对 DOI 后在 Zotero 顶部“通过标识符添加条目”中导入。
cards-import-error-translator = 没有可用的 DOI 翻译器，请更新 Zotero 翻译器后重试。
cards-import-error-identity = DOI 查询未返回相同 DOI 的文献，未创建条目。请核对 DOI 后重试。
cards-import-error-metadata = DOI 返回的题名为空，未创建条目。请稍后重试。
cards-import-error-timeout = DOI 查询超时，未创建条目。请检查网络后重试。
cards-import-error-destination = 目标文库、分类或起始文献已不可用，请重新选择后重试。
cards-import-error-lookup = Zotero DOI 查询失败，未创建条目。请检查网络及翻译器后重试。

cards-batch-results = 导入结果
cards-batch-copy-doi = 复制失败 DOI
cards-batch-retry = 仅重试失败文献
cards-batch-no-doi = 无可用 DOI
cards-batch-copied = 已复制失败 DOI
cards-batch-retry-hint = 仅重试文献导入失败项；已保存文献保留，停止后未尝试的文献不在本次重试范围内。
cards-batch-pdf-hint = PDF 下载失败单独统计；本操作不会重试已保存文献的 PDF 下载。
cards-batch-more = 显示更多失败项（剩余 { $remaining } 项）

cards-batch-storage-error = 无法迁移导入记录
cards-batch-storage-preserved = 原有“其他”内容已保留。请检查 Zotero 数据目录是否可写，并在重启后重试。

cards-journal-inspect = 检查本地批次记录
cards-journal-committed = 文献已保存，但本地日志尚未完成保存。请重试保存日志，不要重复导入。
cards-journal-unknown = 本地日志需要检查。请保留日志及备份；当前没有足够的提交证据，无法自动恢复。
cards-journal-ready = 本地批次记录可用。
cards-journal-backup = 已保留上一次日志快照；恢复时应与同一文库备份配对。
cards-journal-copy = 复制脱敏诊断
cards-journal-retry = 重试完成日志保存
cards-batch-attempt = 第 { $number } 次尝试
cards-source-details = 来源与完整性
cards-source-selected = 采用来源：{ $source }
cards-source-count = 实际条目：{ $count }
cards-source-count-expected = 实际条目：{ $count}；来源预期：{ $expected }
cards-source-partial = 部分列表或结果不完整
cards-source-complete = 来源报告完整
cards-source-retained = 保留了更完整的先前结果
cards-source-attempts = 来源尝试
cards-source-unavailable = 来源暂不可用
cards-source-empty = 来源未返回条目
cards-source-latest = 最近尝试：{ $source }
cards-source-latest-unavailable = 暂无可用来源
cards-source-latest-empty = 来源没有返回条目
cards-source-latest-partial = 本次结果不完整
cards-source-latest-complete = 本次来源报告完整

cards-settings-no-context = 请先选择一篇文献并在 RefFlow 侧栏加载参考文献。
cards-settings-done = 操作已完成。

cards-select-before-import = 请先在参考文献列表中选择要导入的文献。

cards-menu-copy = 复制
cards-menu-source = 获取来源
cards-menu-sort = 排序
cards-settings-no-selection = 请先在 Zotero 文库中选择一篇文献，或打开其 PDF。
cards-settings-open-pane = 请展开该文献的 RefFlow 侧栏后重试。
cards-settings-no-results = 未能获取参考文献；请检查侧栏中的来源、网络或 PDF 后重试。
cards-menu-import = 导入
cards-menu-more = 更多选项

cards-settings-target-result = 当前文献：{ $title }；{ $result }
cards-settings-no-doi = 选中的参考文献没有 DOI。
cards-settings-no-url = 选中的参考文献没有网址。
cards-settings-no-open = 当前结果中没有可在 Zotero 或浏览器打开的文献。
cards-settings-opened = 已尝试打开 { $count } 项（共 { $total } 项，每次最多打开 20 项）。
cards-library-readonly = 文献库为只读，无法导入
graph-toggle-tooltip = 显示 / 隐藏文献关系图
graph-add-origin = 添加起始文献
graph-remove-origin = 移除起始文献
graph-build-graph = 构建关系图
graph-prior-works = 先导文献
graph-derivative-works = 衍生文献
graph-select-origin-prompt = 请先选择一个 Zotero 条目并点击“添加起始文献”，然后再点击“构建关系图”。
graph-initializing = 正在初始化…
graph-indexing = 正在构建索引
cards-menu-filter = 筛选
cards-filter-all = 筛选：全部文献
cards-filter-unimported = 筛选：仅看未入库
cards-filter-imported = 筛选：仅看已入库
cards-filter-oa = 筛选：仅看开放获取 (OA)
cards-filter-retracted = 筛选：仅看撤稿预警
cards-locate-in-pdf = 在 PDF 中定位（第 { $page } 页）
cards-mentions-badge = 正文提及 { $count } 次
pdf-done-title = [完成] PDF
pdf-empty-title = [无参考文献] PDF
pdf-extracted-count = 已提取 { $count } 条参考文献
pdf-no-section = PDF 文本层中未检测到参考文献章节


toolbar-filter-all = 全部
toolbar-filter-unimported = 未入库
toolbar-filter-imported = 已入库
toolbar-filter-oa = OA
toolbar-filter-retracted = 已撤稿
toolbar-sort-original = 排序:原始
toolbar-sort-recency = 排序:年份
toolbar-sort-cited = 排序:被引
toolbar-sort-tooltip = 点击循环切换排序方式
toolbar-import-unimported = 导入未入库({ $count })
toolbar-selected-count = 已选 { $count } 项
toolbar-select-all = 全选
toolbar-import-selected = 导入选中
toolbar-copy-bibtex = 复制 BibTeX
toolbar-copy-md = 复制 MD
toolbar-clear-selection = 取消
cards-open-oa = 打开开放获取 (OA) 全文链接
cards-oa-available = 开放获取 (OA) 可用
cards-copy-bibtex = 复制为 BibTeX
cards-copy-markdown = 复制为 Markdown 清单
cards-export-bibtex = 导出为 BibTeX (.bib)…
cards-export-ris = 导出为 RIS (.ris)…
cards-export-csv = 导出为 CSV (.csv)…
cocite-title = 共同参考文献（{ $papers } 篇选中论文 · 共发现 { $count } 篇共引文献）
cocite-subtitle = 基于所选论文参考文献聚合统计的共引交集视图（非单一数据来源列表），按共引频次降序排列。
cocite-empty = 所选论文之间未检测到共同引用的参考文献。
cocite-copy-bibtex = 复制选中 BibTeX
cocite-copy-md = 复制选中 Markdown
cocite-import-selected = 导入选中到 Zotero
multi-prefetch-title = Zotero RefFlow 批量预取参考文献
multi-prefetch-done = 已完成预取：{ $loaded } / { $total } 篇成功，{ $failed } 篇失败
multi-cocite-title = Zotero RefFlow 分析共同参考文献
multi-menu-title =
    .label = Zotero RefFlow
multi-menu-prefetch =
    .label = 批量预取参考文献缓存
multi-menu-cocite =
    .label = 发现共同参考文献（共引交集）

toolbar-sort-mentions = 排序:文中频次
toolbar-sort-unimported = 排序:未入库
cards-sort-mentions = 排序：文中引用频次
cards-sort-unimported = 排序：未入库优先
cards-mentions-jump-tip = 点击循环跳转至正文引用页（第 { $pages } 页）
tip-translate-unavailable = 未检测到已安装的翻译插件 (PDF Translate) 或翻译失败

reader-popup-heading = RefFlow 引文速览（{ $count }）
reader-popup-locate = 定位侧栏
reader-popup-import = + 导入文库
reader-popup-no-cache = 尚未提取参考文献列表
reader-popup-extract = 一键提取参考文献
multi-common-citing-title = Zotero RefFlow 发现共同施引文献
multi-menu-common-citing =
    .label = 发现共同施引文献（前沿追踪）
common-citing-title = 共同施引文献（{ $papers } 篇种子论文 · 共发现 { $count } 篇前沿文献）
common-citing-subtitle = 追踪同时引用至少 2 篇所选论文的最新学术研究，按覆盖篇数与发表年份降序排列。
common-citing-empty = 未检测到同时引用 2 篇及以上所选论文的施引文献。
cocite-export-file = 导出文件…
insights-summary-title = 文献全景洞察
insights-core-mentions = 高频提及 ≥2
insights-high-cited = 高被引 ≥50
insights-year-dist = 发表年代分布（点击柱条筛选）
insights-top-venues = 核心期刊 / 会议
insights-top-authors = 高频作者
ready-empty-title = 当前尚未获取到文献条目
ready-empty-desc = 可尝试通过在线学术接口重新检索，或切换上方模式查看施引与相关文献。
ready-unloaded-title = 准备探索文献关系
ready-unloaded-desc = 按需从本地 PDF 提取参考文献，或联网获取施引文献与相关研究。
ready-btn-fetch-citations = 获取施引文献
ready-btn-fetch-related = 获取相关文献
ready-btn-smart-fetch = ⚡ 智能获取参考文献
ready-btn-pdf-only = 仅解析本地 PDF
ready-btn-online-api = 在线学术 API
modebar-enrich-btn = ✨ 补全
modebar-enrich-tip = 在保持 PDF 原始编号与顺序不变的前提下，批量补全被引次数、OA 全文链接与缺失 DOI
modebar-insights-btn = 洞察
modebar-insights-tip = 展开文献全景洞察（入库占比、年代分布、核心期刊与高频作者一键过滤）
enrich-running = 正在补全在线指标…
enrich-btn-busy = 补全中…
enrich-done-summary = 已补全 { $enriched } 条 · 新增 { $oa } 项 OA · 解析 { $doi } 个 DOI
search-syntax-tip = 快捷学术检索语法（mentions:、venue:、doi:、year:、cited:）
cards-enrich-metadata = 补全在线指标（被引次数 / OA / DOI）
tip-citation-contexts = 正文引用语境（点击页码定位）
tip-load-abstract = 加载在线摘要
tip-loading-abstract = 正在获取摘要…
tip-no-abstract = 暂无可用在线摘要
cards-in-lib-badge = 已在库
cards-high-cited-badge = 被引 { $count }
cards-batch-stat-added = 新导入 { $count }
cards-batch-stat-existing = 已在库 { $count }
cards-batch-stat-failed = 失败 { $count }
cards-batch-filter-unimported = 筛选未入库
cards-batch-dismiss = 关闭
insights-retracted-warn = 撤稿警告 { $count }
insights-retracted-filter-tip = 点击筛选撤稿文献 (retracted:true)
cards-batch-rollback = ↩ 撤销本次导入
