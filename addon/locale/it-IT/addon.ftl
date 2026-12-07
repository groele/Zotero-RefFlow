prefs-label = Zotero RefFlow
pane-title =
    .label = { $count ->
        [0] Zotero RefFlow Riferimenti
       *[other] Zotero RefFlow Riferimenti ({ $count })
    }
    .tooltiptext = Zotero RefFlow Riferimenti
tabpanel-reader-tab-label = Citazioni RefFlow
relatedbox-number-label = riferimenti:
relatedbox-refresh-label = Aggiorna
relatedbox-search-placeholder = Cerca
relatedbox-batch-import = ⚡ Importa in blocco
relatedbox-rollback = ↩️ Ripristina
relatedbox-copy-all-tooltip = Fai doppio clic sul titolo per copiare tutti i riferimenti
relatedbox-copy-success = Elenco dei riferimenti copiato negli appunti
relatedbox-retracted-badge = 🚨 Ritirato
relatedbox-retracted-reason = Questo articolo è stato ritirato dall'editore o dall'istituzione
relatedbox-no-importable = Nessun riferimento importabile rilevato
relatedbox-rollback-success = Ripristinati con successo { $count } elementi importati
relatedbox-no-rollback-batch = Nessun record di lotto di ripristino trovato
relatedbox-source-tooltip = Fonte corrente: { $source } (Fai clic per cambiare fonte, tieni premuto per forzare l'aggiornamento)

cards-cached-offline = Dati dalla cache offline

cards-partial = elenco parziale
cards-source-auto = Automatico (consigliato)
cards-source-web = Editore HTML / XML
cards-auto-empty = Nessun elenco; controllare PDF, DOI o connessione
cards-number-label = Numero nella lista di origine
cards-no-search-results = Nessun riferimento corrispondente. Premi Esc per cancellare la ricerca.

graph-pane-title =
    .label = Grafo delle citazioni
graph-pane-sidenav =
    .tooltiptext = Grafo delle citazioni

pane-sidenav =
    .tooltiptext = Riferimenti

cards-kept-results = Risultati precedenti conservati
cards-refresh-empty-kept = Nessun nuovo elenco; risultati precedenti conservati
cards-resolving-doi = Ricerca del DOI…
cards-context-changed = L'elemento o il documento è cambiato. Aggiorna per recuperare i suoi riferimenti.

cards-list-name = Elenco riferimenti
cards-rollback-retained = Conservati { $count } elementi riutilizzati o modificati.
cards-rollback-summary = Ripristino completato: { $count } elementi spostati nel cestino. Il contenuto riutilizzato o modificato viene conservato.
cards-rollback-failed = Ripristino non riuscito. Verifica i permessi della biblioteca e il registro del lotto, poi riprova.

cards-latest-attempt = Ultimo tentativo

graph-origins-changed = Origini modificate. Ricostruisci il grafico.
graph-origin-resolution-failed = Semantic Scholar non ha riconosciuto alcuna pubblicazione iniziale. Controlla gli elementi selezionati e riprova.
graph-auth-cancelled = Autenticazione di Connected Papers annullata.

cards-importing-doi = Ricerca DOI in Zotero…
cards-import-cancelled = Importazione annullata; gli elementi completati rimangono in Zotero
cards-import-failed = Importazione DOI non riuscita; riprova
cards-import-summary = Aggiunti: { $added }; già presenti: { $existing }; non riusciti: { $failed }
cards-import-complete = Importazione DOI completata
cards-import-downloading = Download dei PDF ad accesso aperto…
cards-import-download-summary = PDF scaricati: { $downloaded }; download non riusciti: { $failed }
cards-import-error-no-doi = DOI valido non disponibile; nessun elemento creato. Verifica il DOI e usa Aggiungi elemento tramite identificativo nella barra di Zotero.
cards-import-error-translator = Nessun traduttore DOI disponibile. Aggiorna i traduttori di Zotero e riprova.
cards-import-error-identity = Nessuna pubblicazione con il DOI richiesto; nessun elemento creato. Verifica il DOI e riprova.
cards-import-error-metadata = Titolo vuoto nella risposta DOI; nessun elemento creato. Riprova più tardi.
cards-import-error-timeout = Ricerca DOI scaduta; nessun elemento creato. Controlla la connessione e riprova.
cards-import-error-destination = Biblioteca, raccolta o elemento di origine non disponibile. Seleziona una destinazione valida e riprova.
cards-import-error-lookup = Ricerca DOI di Zotero non riuscita; nessun elemento creato. Controlla connessione e traduttori, poi riprova.

cards-batch-results = Risultati importazione
cards-batch-copy-doi = Copia DOI non riusciti
cards-batch-retry = Riprova riferimenti non riusciti
cards-batch-no-doi = DOI non disponibile
cards-batch-copied = DOI non riusciti copiati
cards-batch-retry-hint = Vengono riprovate solo le importazioni non riuscite. I riferimenti salvati restano; quelli non tentati dopo lo stop sono esclusi.
cards-batch-pdf-hint = Gli errori PDF sono separati. Questa azione non riprova i PDF dei riferimenti già salvati.
cards-batch-more = Mostra altri errori ({ $remaining } rimanenti)

cards-batch-storage-error = Impossibile migrare la cronologia delle importazioni
cards-batch-storage-preserved = Il contenuto originale di Extra è stato conservato. Verificare che la cartella dati di Zotero sia scrivibile e riprovare dopo il riavvio.

cards-journal-inspect = Controlla registro locale
cards-journal-committed = Gli elementi sono salvati, ma il registro locale deve essere finalizzato. Riprova il salvataggio del registro senza importare di nuovo.
cards-journal-unknown = Il registro richiede un controllo. Conserva il file e il backup; le prove del commit non bastano per il recupero automatico.
cards-journal-ready = Il registro locale è disponibile.
cards-journal-backup = È conservata una copia precedente del registro. Abbinala al backup della stessa libreria.
cards-journal-copy = Copia diagnostica anonima
cards-journal-retry = Completa salvataggio registro
cards-batch-attempt = Tentativo { $number }
cards-source-details = Fonti e completezza
cards-source-selected = Fonte selezionata: { $source }
cards-source-count = Voci restituite: { $count }
cards-source-count-expected = Voci restituite: { $count}; previste dalla fonte: { $expected }
cards-source-partial = Elenco parziale o incompleto
cards-source-complete = La fonte indica un elenco completo
cards-source-retained = Mantenuto un risultato precedente più completo
cards-source-attempts = Tentativi delle fonti
cards-source-unavailable = Fonte temporaneamente non disponibile
cards-source-empty = La fonte non ha restituito voci
cards-source-latest = Ultimo tentativo: { $source }
cards-source-latest-unavailable = Nessuna fonte disponibile
cards-source-latest-empty = La fonte non ha restituito voci
cards-source-latest-partial = Questo tentativo era incompleto
cards-source-latest-complete = La fonte ha indicato un risultato completo

cards-settings-no-context = Seleziona un elemento e carica i riferimenti nel pannello RefFlow.
cards-settings-done = Operazione completata.

cards-select-before-import = Seleziona i riferimenti nella lista prima di importarli.

cards-menu-copy = Copia
cards-menu-source = Fonte
cards-menu-sort = Ordina
cards-settings-no-selection = Seleziona un elemento Zotero o apri il suo PDF.
cards-settings-open-pane = Espandi il pannello RefFlow per questo elemento e riprova.
cards-settings-no-results = Impossibile caricare i riferimenti; controlla fonte, rete o PDF e riprova.
cards-menu-import = Importa
cards-menu-more = Altre opzioni

cards-settings-target-result = Elemento corrente: { $title }; { $result }
cards-settings-no-doi = I riferimenti selezionati non hanno DOI.
cards-settings-no-url = I riferimenti selezionati non hanno URL.
cards-settings-no-open = Nessun riferimento corrente può essere aperto in Zotero o nel browser.
cards-settings-opened = Apertura avviata per { $count } di { $total } elementi (massimo 20 alla volta).
relatedbox-download-oa = Scarica PDF Open Access
relatedbox-force-label = Recupera di nuovo
relatedbox-copy-label = Copia elenco
relatedbox-cancel-label = Annulla
relatedbox-cancelled = Recupero annullato
relatedbox-loading = Recupero dei riferimenti in corso…
relatedbox-pages-label = pagine
relatedbox-empty = Nessun riferimento trovato. Verifica il testo del PDF o prova un'altra fonte
relatedbox-timeout = Recupero scaduto. Riprova o seleziona un'altra fonte
relatedbox-scan-limited = Limite di scansione raggiunto. Verifica la completezza dell'elenco
relatedbox-fetch-label = Ottieni riferimenti
relatedbox-source-label = Fonte dei riferimenti
relatedbox-select-item = Seleziona prima un elemento di riferimento
relatedbox-fetch-error = Recupero non riuscito. Riprova.

pane-refresh =
    .tooltiptext = Recupera di nuovo tramite le API online
pane-type =
    .tooltiptext = Tipo di letteratura
pane-more =
    .tooltiptext = Altre azioni

cards-in-library = Nella libreria di Zotero
cards-cited = Citato
cards-show-library = Mostra in Zotero
cards-import = Aggiungi a Zotero tramite DOI
cards-copy-text = Copia testo di riferimento
cards-copy-doi = Copia DOI
cards-copy-url = Copia URL
cards-open = Apri in Zotero o nel browser
cards-import-selected = Aggiungi selezionati tramite DOI
cards-import-all = Aggiungi tutti tramite DOI
cards-source-pdf = Fonte: PDF
cards-source-online = Fonte: Online
cards-sort-original = Ordina: Ordine originale
cards-sort-recency = Ordina: Anno di pubblicazione
cards-sort-cited = Ordina: Numero di citazioni
cards-type-references = Riferimenti
cards-type-citations = Letteratura citante
cards-type-related = Letteratura correlata
cards-work-not-found = Impossibile identificare il DOI; aggiungi un DOI e riprova
cards-library-readonly = La libreria è in sola lettura, impossibile importare
graph-toggle-tooltip = Mostra / nascondi grafo delle citazioni
graph-add-origin = Aggiungi origine
graph-remove-origin = Rimuovi origine
graph-build-graph = Costruisci grafo
graph-prior-works = Lavori precedenti
graph-derivative-works = Lavori derivati
graph-select-origin-prompt = Seleziona prima un elemento Zotero e fai clic su Aggiungi origine, poi su Costruisci grafo.
graph-initializing = Inizializzazione…
graph-indexing = Indicizzazione
cards-menu-filter = Filtra
cards-filter-all = Filtra: Tutti i riferimenti
cards-filter-unimported = Filtra: Non in libreria
cards-filter-imported = Filtra: Già in libreria
cards-filter-oa = Filtra: Solo Open Access
cards-filter-retracted = Filtra: Solo ritirati
cards-locate-in-pdf = Individua nel PDF (p. { $page })
cards-mentions-badge = Citato { $count }× nel testo
pdf-done-title = [Completato] PDF
pdf-empty-title = [Nessun riferimento] PDF
pdf-extracted-count = { $count } riferimenti estratti
pdf-no-section = Nessuna sezione bibliografica trovata nel testo del PDF


toolbar-filter-all = Tutti
toolbar-filter-unimported = Mancanti
toolbar-filter-imported = In lib.
toolbar-filter-oa = OA
toolbar-filter-retracted = Ritirati
toolbar-sort-original = Ordine: Orig
toolbar-sort-recency = Ordine: Anno
toolbar-sort-cited = Ordine: Cit.
toolbar-sort-tooltip = Clicca per cambiare ordinamento
toolbar-import-unimported = Importa ({ $count })
toolbar-selected-count = { $count } selezionati
toolbar-select-all = Tutti
toolbar-import-selected = Importa
toolbar-copy-bibtex = BibTeX
toolbar-copy-md = MD
toolbar-clear-selection = Pulisci
cards-open-oa = Apri link Open Access (OA)
cards-oa-available = Open Access (OA) disponibile
cards-copy-bibtex = Copia come BibTeX
cards-copy-markdown = Copia come elenco Markdown
cards-export-bibtex = Esporta come BibTeX (.bib)…
cards-export-ris = Esporta come RIS (.ris)…
cards-export-csv = Esporta come CSV (.csv)…
cocite-title = Riferimenti condivisi ({ $papers } articoli · { $count } co-citati)
cocite-subtitle = Vista aggregata delle co-citazioni tra gli articoli selezionati (non un elenco di una singola fonte), ordinata per frequenza.
cocite-empty = Nessun riferimento condiviso trovato tra gli articoli selezionati.
cocite-copy-bibtex = Copia BibTeX selezionati
cocite-copy-md = Copia Markdown selezionati
cocite-import-selected = Importa selezionati in Zotero
multi-prefetch-title = Zotero RefFlow Precaricamento cache
multi-prefetch-done = Precaricamento completato: { $loaded } / { $total } caricati, { $failed } falliti
multi-cocite-title = Zotero RefFlow Riferimenti condivisi
multi-menu-prefetch = Precarica cache riferimenti in blocco
multi-menu-cocite = Trova riferimenti condivisi (Co-citazioni)

toolbar-sort-mentions = Ordine: Menzioni
toolbar-sort-unimported = Ordine: Mancanti
cards-sort-mentions = Ordina: Citazioni nel testo
cards-sort-unimported = Ordina: Non in libreria prima
cards-mentions-jump-tip = Clicca per passare alle pagine di citazione nel testo (p. { $pages })
tip-translate-unavailable = Plugin PDF Translate non rilevato o traduzione non riuscita
