prefs-label = Zotero RefFlow
pane-title =
    .label = { $count ->
        [0] Zotero RefFlow References
       *[other] Zotero RefFlow References ({ $count })
    }
    .tooltiptext = Zotero RefFlow References
relatedbox-download-oa = Download open-access PDFs
relatedbox-force-label = Fetch again
relatedbox-copy-label = Copy list
relatedbox-cancel-label = Cancel
relatedbox-cancelled = Fetch cancelled
relatedbox-loading = Fetching references…
relatedbox-pages-label = pages
relatedbox-empty = No references found. Check the PDF text layer or try another source
relatedbox-timeout = Fetch timed out. Retry or try another source
relatedbox-scan-limited = Scan limit reached. Check list completeness
relatedbox-fetch-label = Get references
relatedbox-source-label = Reference source
relatedbox-select-item = Select a reference item first
relatedbox-fetch-error = Fetch failed. Please try again.
tabpanel-reader-tab-label = RefFlow Citations
relatedbox-number-label = references:
relatedbox-refresh-label = Refresh
relatedbox-search-placeholder = Search
relatedbox-batch-import = ⚡ Batch Import
relatedbox-rollback = ↩️ Rollback
relatedbox-copy-all-tooltip = Double-click title to copy all references
relatedbox-copy-success = References list copied to clipboard
relatedbox-retracted-badge = 🚨 Retracted
relatedbox-retracted-reason = This paper has been retracted by publisher or institution
relatedbox-no-importable = No importable references detected
relatedbox-rollback-success = Successfully rolled back { $count } imported items
relatedbox-no-rollback-batch = No rollback batch record found
relatedbox-source-tooltip = Current source: { $source } (Click to toggle source, Long-press to force refresh)

pane-refresh =
    .tooltiptext = Fetch again via online APIs

pane-type =
    .tooltiptext = Literature type

pane-more =
    .tooltiptext = More actions

cards-in-library = In Zotero library

cards-cited = Cited

cards-show-library = Show in Zotero

cards-import = Add to Zotero by DOI

cards-copy-text = Copy reference text

cards-copy-doi = Copy DOI

cards-copy-url = Copy URL

cards-open = Open in Zotero or browser

cards-import-selected = Add selected literature by DOI

cards-import-all = Add all literature by DOI

cards-source-pdf = Source: PDF

cards-source-online = Source: Online

cards-sort-original = Sort: Original order

cards-sort-recency = Sort: Publication year

cards-sort-cited = Sort: Citation count

cards-type-references = References

cards-type-citations = Citing literature

cards-type-related = Related literature

cards-work-not-found = Could not identify the DOI; add a DOI and try again

cards-cached-offline = Offline cached snapshot

cards-partial = partial list
cards-source-auto = Automatic (recommended)
cards-source-web = Publisher HTML / XML
cards-auto-empty = No usable list; check PDF text, DOI or connection
cards-number-label = Source list number
cards-no-search-results = No matching references. Press Esc to clear the search.

graph-pane-title =
    .label = Citation graph
graph-pane-sidenav =
    .tooltiptext = Citation graph

pane-sidenav =
    .tooltiptext = References

cards-kept-results = Previous results retained
cards-refresh-empty-kept = No new list available; previous results retained
cards-resolving-doi = Resolving the paper DOI…
cards-context-changed = The item or document changed. Refresh to retrieve its references.

cards-list-name = Reference list
cards-rollback-retained = Kept { $count } imported items because they were reused or modified.
cards-rollback-summary = Batch rollback complete: { $count } items moved to Trash. Reused or modified content is kept.
cards-rollback-failed = Rollback failed. Check library permissions and the batch journal, then retry.

cards-latest-attempt = Latest attempt

graph-origins-changed = Origins changed. Build the graph to load current results.
graph-origin-resolution-failed = No origin could be resolved by Semantic Scholar. Check the selected items and try again.
graph-auth-cancelled = Connected Papers authentication was cancelled.

cards-importing-doi = Looking up DOI in Zotero…
cards-import-cancelled = Import cancelled; completed items remain in Zotero
cards-import-failed = DOI import failed; retry
cards-import-summary = Added: { $added }; existing: { $existing }; failed: { $failed }
cards-import-complete = DOI import complete
cards-import-downloading = Downloading open-access PDFs…
cards-import-download-summary = PDFs downloaded: { $downloaded }; download failures: { $failed }
cards-import-error-no-doi = No valid DOI is available; no item was created. Verify the DOI and use Add Item by Identifier in Zotero's toolbar.
cards-import-error-translator = No DOI translator is available. Update Zotero translators and retry.
cards-import-error-identity = No work with the requested DOI was returned; no item was created. Verify the DOI and retry.
cards-import-error-metadata = The DOI lookup returned an empty title; no item was created. Retry later.
cards-import-error-timeout = The DOI lookup timed out; no item was created. Check the connection and retry.
cards-import-error-destination = The target library, collection or origin item is unavailable. Select an available destination and retry.
cards-import-error-lookup = Zotero DOI lookup failed; no item was created. Check the connection and translators, then retry.

cards-batch-results = Import results
cards-batch-copy-doi = Copy failed DOIs
cards-batch-retry = Retry failed references
cards-batch-no-doi = No DOI available
cards-batch-copied = Failed DOIs copied
cards-batch-retry-hint = Only failed reference imports are retried. Saved references are kept; stopped, unattempted references are not included.
cards-batch-pdf-hint = PDF download failures are separate. This action does not retry PDFs for references already saved.
cards-batch-more = Show more failures ({ $remaining } remaining)

cards-batch-storage-error = Could not migrate import history
cards-batch-storage-preserved = Original Extra was preserved. Check that the Zotero data directory is writable and retry after restarting.

cards-journal-inspect = Inspect local batch journal
cards-journal-committed = Items were saved, but the local journal still needs finalization. Retry saving the journal rather than importing again.
cards-journal-unknown = The local journal needs inspection. Preserve it and its backup; there is insufficient commit evidence for automatic recovery.
cards-journal-ready = The local batch journal is ready.
cards-journal-backup = A previous journal snapshot is preserved. Pair it with a backup of the same library when recovering.
cards-journal-copy = Copy sanitized diagnostics
cards-journal-retry = Finish saving journal
cards-batch-attempt = Attempt { $number }
cards-source-details = Sources and completeness
cards-source-selected = Selected source: { $source }
cards-source-count = Entries returned: { $count }
cards-source-count-expected = Entries returned: { $count}; expected from source: { $expected }
cards-source-partial = Partial or incomplete list
cards-source-complete = Source reports a complete list
cards-source-retained = Kept a more complete earlier result
cards-source-attempts = Provider attempts
cards-source-unavailable = Source temporarily unavailable
cards-source-empty = Source returned no entries
cards-source-latest = Latest attempt: { $source }
cards-source-latest-unavailable = No source was available
cards-source-latest-empty = The source returned no entries
cards-source-latest-partial = This attempt was incomplete
cards-source-latest-complete = This source reported a complete result

cards-settings-no-context = Select one item and load its references in the RefFlow sidebar.
cards-settings-done = Action completed.

cards-select-before-import = Select references in the list before importing selected items.

cards-menu-copy = Copy
cards-menu-source = Source
cards-menu-sort = Sort
cards-settings-no-selection = Select one Zotero item or open its PDF first.
cards-settings-open-pane = Expand the RefFlow sidebar for this item and try again.
cards-settings-no-results = No references could be loaded; check the sidebar source, network or PDF and try again.
cards-menu-import = Import
cards-menu-more = More options

cards-settings-target-result = Current item: { $title }; { $result }
cards-settings-no-doi = The selected references have no DOI.
cards-settings-no-url = The selected references have no URL.
cards-settings-no-open = No current references can be opened in Zotero or a browser.
cards-settings-opened = Attempted to open { $count } of { $total } items (at most 20 at a time).
cards-library-readonly = Library is read-only
graph-toggle-tooltip = Show / hide citation graph
graph-add-origin = Add Origin
graph-remove-origin = Remove Origin
graph-build-graph = Build Graph
graph-prior-works = Prior Works
graph-derivative-works = Derivative Works
graph-select-origin-prompt = Please select a Zotero item and click Add Origin first, then click Build Graph.
graph-initializing = Initializing…
graph-indexing = Indexing
cards-menu-filter = Filter
cards-filter-all = Filter: All references
cards-filter-unimported = Filter: Not in library
cards-filter-imported = Filter: In library
cards-filter-oa = Filter: Open Access only
cards-filter-retracted = Filter: Retracted only
cards-locate-in-pdf = Locate in PDF (p. { $page })
cards-mentions-badge = Cited { $count }× in text
pdf-done-title = [Done] PDF
pdf-empty-title = [No references] PDF
pdf-extracted-count = { $count } references extracted
pdf-no-section = No reference section found in the PDF text layer


toolbar-filter-all = All
toolbar-filter-unimported = Missing
toolbar-filter-imported = In Lib
toolbar-filter-oa = OA
toolbar-filter-retracted = Retracted
toolbar-sort-original = Sort: Orig
toolbar-sort-recency = Sort: Year
toolbar-sort-cited = Sort: Cited
toolbar-sort-tooltip = Click to cycle sort order
toolbar-import-unimported = Import ({ $count })
toolbar-selected-count = { $count } selected
toolbar-select-all = All
toolbar-import-selected = Import
toolbar-copy-bibtex = BibTeX
toolbar-copy-md = MD
toolbar-clear-selection = Clear
cards-open-oa = Open Open-Access (OA) link
cards-oa-available = Open Access (OA) available
cards-copy-bibtex = Copy as BibTeX
cards-copy-markdown = Copy as Markdown checklist
cards-export-bibtex = Export as BibTeX (.bib)…
cards-export-ris = Export as RIS (.ris)…
cards-export-csv = Export as CSV (.csv)…
cocite-title = Shared References ({ $papers } selected papers · { $count } co-cited works)
cocite-subtitle = Aggregated co-citation intersection across selected papers (not a single provider list), ordered by frequency.
cocite-empty = No shared references were found across the selected papers.
cocite-copy-bibtex = Copy Selected BibTeX
cocite-copy-md = Copy Selected Markdown
cocite-import-selected = Import Selected to Zotero
multi-prefetch-title = Zotero RefFlow Batch Prefetch
multi-prefetch-done = Prefetch complete: { $loaded } / { $total } loaded, { $failed } failed
multi-cocite-title = Zotero RefFlow Shared References
multi-menu-title =
    .label = Zotero RefFlow
multi-menu-prefetch =
    .label = Batch Prefetch Reference Cache
multi-menu-cocite =
    .label = Find Shared References (Co-Citations)

toolbar-sort-mentions = Sort: Mentions
toolbar-sort-unimported = Sort: Missing
cards-sort-mentions = Sort: In-text mentions
cards-sort-unimported = Sort: Not in library first
cards-mentions-jump-tip = Click to cycle in-text mention pages (p. { $pages })
tip-translate-unavailable = PDF Translate plugin not detected or translation failed

reader-popup-heading = RefFlow Citation ({ $count })
reader-popup-locate = Locate in Sidebar
reader-popup-import = + Import
reader-popup-no-cache = References not extracted yet
reader-popup-extract = Extract References
multi-common-citing-title = Zotero RefFlow Common Citing Works
multi-menu-common-citing =
    .label = Find Common Citing Works (Frontier)
common-citing-title = Common Citing Works ({ $papers } selected papers · { $count } frontier works)
common-citing-subtitle = Frontier papers that cite at least two of the selected seed works, ordered by overlap and publication year.
common-citing-empty = No papers citing two or more of the selected works were found.
cocite-export-file = Export File…
insights-summary-title = Literature Insights
insights-core-mentions = Cited ≥2×
insights-high-cited = Cited ≥50
insights-year-dist = Publication Timeline
insights-top-venues = Top Venues
insights-top-authors = Frequent Authors
ready-empty-title = No entries returned yet
ready-empty-desc = Try querying online academic APIs or switch discovery mode above.
ready-unloaded-title = Ready to explore literature
ready-unloaded-desc = Extract references from your local PDF or fetch live citation metadata on demand.
ready-btn-fetch-citations = Fetch Citing Works
ready-btn-fetch-related = Fetch Related Works
ready-btn-smart-fetch = Extract References
ready-btn-pdf-only = Local PDF Only
ready-btn-online-api = Online API
modebar-enrich-btn = ✨ Enrich
modebar-enrich-tip = Backfill citation counts, Open Access links, and verified DOIs without altering PDF numbering
modebar-insights-btn = Insights
modebar-insights-tip = Show publication timeline, library coverage, and top venues or authors
enrich-running = Enriching metadata…
enrich-btn-busy = Enriching…
enrich-done-summary = Enriched { $enriched } entries · { $oa } new OA · { $doi } DOIs resolved
search-syntax-tip = Quick search predicates (mentions:, venue:, doi:, year:, cited:)
cards-enrich-metadata = Enrich online metrics (Citations / OA / DOI)
tip-citation-contexts = In-Text Citation Contexts
tip-load-abstract = Load Online Abstract
tip-loading-abstract = Loading abstract…
tip-no-abstract = No abstract available
cards-in-lib-badge = In Lib
cards-high-cited-badge = Cited { $count }
cards-batch-stat-added = New { $count }
cards-batch-stat-existing = In Lib { $count }
cards-batch-stat-failed = Failed { $count }
cards-batch-filter-unimported = Show unimported
cards-batch-dismiss = Dismiss
insights-retracted-warn = Retracted { $count }
insights-retracted-filter-tip = Filter retracted references (retracted:true)
cards-batch-rollback = ↩ Rollback this import
