# ChartHub — specifica tecnica e piano di implementazione

**Versione 1.0 · 26 dicembre 2026 · Mockup approvati da Marco**

## 1. Obiettivo e perimetro

Web app personale per l'analisi di Bitcoin BTC/USD, alternativa alle funzionalità grafiche a pagamento non necessarie di TradingView. Interfaccia italiana originale, impiego soprattutto su iPad/iPhone e anche desktop. Priorità assoluta a grafico ampio, fluidità, disegni persistenti, registrazione manuale del portafoglio BTC ed ETP, simulatore PMC. Non è un terminale di negoziazione: non esegue ordini e non si collega al broker nella V1.

**Vincoli:** nessun abbonamento obbligatorio per l'MVP; nessuna chiamata a modelli AI in esecuzione; nessuna chiave API privata nel frontend; nessun costo o attivazione di servizio a pagamento senza consenso. Disponibilità, licenze e limiti dei servizi devono essere verificati prima di integrarli. UI distinta da TradingView, senza alterare l'attribuzione richiesta dalla libreria utilizzata.

### Priorità
- P0: BTC/USD, candele reali, zoom/pan, timeframe, livelli orizzontali, trend line, note di prezzo, misure percentuali e temporali, cronologia e backup, portafoglio manuale BTC/ETP, PMC e simulatore, impostazioni, PWA.
- P1: rettangoli, Fibonacci, volume, scala logaritmica, storico esteso, sincronizzazione protetta tra dispositivi. Le attività P1 sono previste nel progetto ma possono essere completate dopo il primo MVP.
- P2: eventuali alert persistenti, dati di mercato ETP automatici o importazione broker, integrazione FinHub, altri asset. Richiedono valutazione separata. In particolare gli alert quando l'app è chiusa richiedono un servizio affidabile: non prometterli con il solo browser.

## 2. Interfaccia approvata

I quattro mockup in `docs/mockups/` sono riferimenti di layout e stile, **non dati reali**, né specifiche matematiche. In caso di discordanza prevalgono le formule e le regole del presente documento. Il prezzo, i rendimenti, le date e i movimenti fittizi non devono essere precaricati nella modalità reale. L'attribuzione della libreria va aggiunta nella UI finale.

| Riferimento | Risultato atteso |
|---|---|
| 01-grafico-approvato.png | Grafico dominante; toolbar compatta inferiore, header, portafoglio richiudibile. Linee orizzontali senza scritte di default. |
| 02-portafoglio-approvato.png | Riepilogo, filtri per operazioni, simulatore affiancato su iPad e impilato su iPhone. |
| 03-operazioni-approvato.png | Pannello laterale su schermi larghi e bottom sheet su mobile; anteprima marcatore, inserimento manuale. |
| 04-impostazioni-approvate.png | Tema, scala, griglia, volume, marcatori, PMC e backup; editor linea con colore e prezzo. |

Stile: fondo scuro blu/carbone, superfici sobrie, turchese/verde per azioni e guadagni, rosso per vendite/resistenze, arancione per la linea PMC, blu per misure. Tema chiaro/sistema selezionabile. Evitare copie dell'interfaccia TradingView. Font di sistema, icone coerenti, focus da tastiera, contrasto leggibile, controlli touch da almeno 44 px ove possibile. Usare safe area iOS; niente overflow orizzontale involontario. Il grafico deve funzionare sia verticale sia orizzontale. Preferire controlli contestuali e icone con nome accessibile, non affollare la vista.

### 2.1 Navigazione
Tre sezioni: Grafico, Portafoglio, Impostazioni. Su iPhone navigazione compatta e pannelli a scomparsa; su iPad/PC header e drawer. Apertura predefinita Grafico, timeframe e stato del pannello ripristinati. Da Portafoglio si torna al grafico con eventuale simulazione visibile. Nessun popup di autenticazione per il funzionamento locale.

## 3. Grafico e dati di mercato

### 3.1 Motore e sorgenti
- React + TypeScript strict + Vite; Lightweight Charts della TradingView come libreria grafica open source (verificare versione corrente, LICENSE e NOTICE, mantenere attribuzione visibile e collegamento richiesto). Non incorporare iframe o interfacce proprietarie TradingView.
- Provider BTC/USD iniziale Kraken spot. Identificativo REST XBTUSD e simbolo WS BTC/USD secondo versione API scelta; normalizzare la risposta senza presumere il nome delle chiavi. Rispettare licenza, limiti e cors.
- REST per snapshot OHLCV; WebSocket pubblico per aggiornamenti della candela e prezzo corrente. Se WS non disponibile, polling moderato con backoff e pagina invisibile in pausa. Nessun segreto. Verificare realmente accesso REST/WS dal browser, anche da origine di pubblicazione; se CORS blocca, proporre gateway minimale con cache, dominio consentito e rate limit, senza segreti lato utente e senza introdurre costi in automatico. Non bypassare restrizioni del provider.
- Stato connessione: live, riconnessione, offline/ultimo dato, errore. Mostrare timestamp ultimo dato e sorgente. Non presentare fixture come prezzi effettivi. Riconnettere e risincronizzare dopo sospensione iOS, cambio rete e ritorno in foreground. Dedup per timestamp; non aggiungere candele duplicate; aggiornare quella aperta. Annullare fetch/subscription precedenti quando cambia timeframe.
- Timeframe obiettivo: 1m, 5m, 15m, 30m, 1h, 4h, 1D, 1W, 1M (M = mese calendario). Scelte rapide personalizzabili. Per 1M aggregare dati giornalieri completi in UTC per mese calendario (non 30 giorni fissi); mantenere candela corrente marcata come parziale.
- Kraken OHLC REST espone solo la finestra più recente di circa 720 candele per intervallo, non è uno storico paginabile indefinitamente. Per esempio, circa 12 ore a 1m e 2 anni a 1D. Lo storico oltre tale limite richiede archivi OHLCVT autorizzati, cache e/o provider specifico. P1: importare, validare e unire archivi Kraken, indicare eventuali buchi, non inventare dati né promettere un numero di anni non verificato. Testare la copertura di BTC/USD e le licenze prima della distribuzione dell'archivio. Evitare asset pesanti nel bundle.
- Timestamp in UTC (secondi interi per grafico, ISO UTC persistito); formattazione in fuso impostato, default Europa/Roma. Coerenza tra candela, click, annotazioni e date DST. Candela open/high/low/close coerente; zoom/pan, crosshair, prezzo live, reset vista, griglia, scala lineare/log, volume opzionale. Non invertire asse prezzo o interpretare log come variazione lineare.

### 3.2 Strumenti di analisi
Tutti gli elementi sono ancorati a prezzo USD e/o istante UTC, **mai a coordinate pixel persistite**. Rendering e hit test tramite primitive/plugin o overlay compatibile con le API documentate della versione del motore; ricalcolare posizione a pan/zoom/timeframe/resize/scala. Tenere separati dati, rendering e interazione. Modalità selezione distinta da disegno; su touch evitare che gli eventi di disegno competano col pinch/scroll; azioni annulla, conferma, selezione, spostamento, cancellazione e undo/redo. Blocco opzionale, nascondi/mostra annotazioni, nessun limite applicativo arbitrario.

| Strumento | Comportamento |
|---|---|
| Linea orizzontale | Unico strumento per supporti/resistenze; prezzo esatto editabile, colore libero (preset verde e rosso), spessore 1/2/3 px e stile continuo/tratteggiato/puntinato. Prezzo sull'asse facoltativo acceso di default, testo/etichetta spento di default. |
| Trend line | Due ancore con data/ora e prezzo; handle di modifica; colore, spessore, stile; conserva ancore al cambio timeframe; estensione opzionale. |
| Nota sul prezzo | Testo associato a punto tempo/prezzo; spostabile, modificabile e cancellabile. Non eseguire HTML/JS inserito dall'utente. |
| Misura % | Seleziona A/B: delta $ = prezzoB - prezzoA; % = (prezzoB/prezzoA - 1) × 100; prezzoA > 0. Mostrare segno e delta. |
| Misura temporale | Durata effettiva tra istanti; giorni/ore/minuti e facoltativamente numero barre (distinguere da durata). Supporto a misura congiunta % e tempo. |
| Rettangolo (P1) | Due ancore, bordo, colore, opacità, utile per zone di prezzo. |
| Fibonacci (P1) | Due ancore; livelli configurabili, direzione chiara, calcolo prezzi deterministico, colori opzionali. |

Possibilità di impostare lo stile di default. Modificare un oggetto non cambia gli altri. Linee PMC e simulazione sono overlay derivati, non annotazioni manuali: PMC arancione tratteggiato, simulazione distinta (turchese tratteggiato), prezzo visibile; BUY/SELL marcano operazioni, non sono consigli finanziari. Opzioni indipendenti per nascondere PMC, simulazione, disegni, volume e operazioni.

## 4. Portafoglio BTC ed ETP

### 4.1 Modalità e registrazione
Strumenti distinti, ad es. BTC diretto e uno o più ETP identificati con nome, ISIN/ticker facoltativo, valuta e unità (BTC o quote). Non fondere PMC di strumenti diversi. Se l'utente non ha scelto un ETP effettivo, nessun prezzo predefinito reale: crea uno strumento manuale, non assumere un ISIN. Posizione iniziale vuota.

Inserimento da Portafoglio o da Grafico: selezione sul grafico precompila timestamp e prezzo del punto **come riferimento**; se il prezzo non coincide con una quotazione storica affidabile, segnalarlo e permettere input manuale. Su grafico distinguere prezzo selezionato vs close della candela. La data/ora reale del trade è modificabile; non derivare prezzo ETP dalla sola quotazione BTC. Se BTC storico non disponibile, lasciare vuoto e dichiarare marcatore/PMC equivalente non disponibile fino a inserimento.

Campi: strumento, tipo BUY/SELL, timestamp, quantità (>0; decimali BTC), prezzo unitario (>0 nella valuta del titolo), commissione (>=0, nella stessa valuta; se altra valuta richiedere conversione esplicita), BTC/USD di riferimento opzionale, cambio USD per EUR opzionale per valutazioni EUR/USD, nota. Per operazioni in EUR non occorre FX per il PMC reale. Mostrare totale lordo, commissioni e totale netto secondo segno; anteprima marker; conferma esplicita. Modifica/cancellazione con ricalcolo cronologico e conferma; bloccare saldi negativi e vendita oltre disponibilità. Filtri tutte/acquisti/vendite, ordinamento data e ora. Verifica input, tipizzazione, cancellazione reversibile o confermata. Non creare duplicati se si preme salva più volte.

### 4.2 Calcoli contabili: media ponderata (non determinazione fiscale)
Policy proposta per V1: costo medio mobile. Usare aritmetica decimale (es. decimal.js), conservare precisione interna e arrotondare soltanto in display. Ordinare per istante e identificatore/ordine stabile, rigiocare l'intero ledger in caso di edit/delete; rifiutare mutazioni che rendono negativo un saldo in un punto storico. Per ciascuno strumento:

- Stato Q = unità residue, C = costo di carico complessivo residuo in valuta strumento, R = P/L realizzato cumulato.
- BUY q unità a p e fee f: costo = q × p + f; Q' = Q + q; C' = C + costo; R invariato.
- SELL q unità a p e fee f: costo scaricato = (C/Q) × q; ricavo netto = q × p − f; Q' = Q − q; C' = C − costo scaricato; R' = R + ricavo netto − costo scaricato. Se Q' = 0, C' = 0 esatto. Non ammettere q > Q né fee > ricavo senza decisione esplicita. PMC invariato in una vendita parziale salvo approssimazione di display.
- PMC = C/Q quando Q > 0, altrimenti non disponibile. Valore corrente = Q × ultimo prezzo unitario affidabile. P/L non realizzato = valore corrente − C; rendimento non realizzato % = P/L / C × 100 se C > 0. Rendimento total return non equivale a P/L% residuo; evitare percentuali aggregate ingannevoli.
- BTC diretto: se ledger in USD, PMC USD esatto; se in EUR, PMC EUR esatto e PMC USD storico separato solo con FX all'operazione (USD per EUR); nessuna conversione retroattiva con cambio odierno presentata come storico.
- ETP: PMC reale per quota, di norma EUR. Prezzo ETP corrente deve provenire da una sorgente effettiva autorizzata o da un input manuale con timestamp e dicitura "Quotazione manuale". Senza prezzo non mostrare rendimento/valore inventati. Un prezzo BTC aggiornato non equivale a un prezzo ETP aggiornato. Calcolo totalizzato in EUR soltanto dopo conversione coerente e dichiarata; in alternativa separare valute. Non calcolare imposte automatiche o dichiarazioni fiscali.

### 4.3 PMC BTC equivalente: proxy analitico esplicito
Per ETP è una stima per sovrapporre un riferimento al grafico BTC, non costo medio effettivo di quote, non dato fiscale e non tracking perfetto. Proposta coerente con simulatore approvato:

- Per ogni BUY ETP, convertire il costo (incluse fee) in USD usando il cambio all'operazione se disponibile; B = BTC/USD di riferimento (>0). Costruire esposizione sintetica U = costoUSD / B; S = costoUSD. Per SELL ETP, ridurre U e S dello stesso rapporto q / Q esistente prima della vendita (non usare il prezzo di vendita per determinare il PMC residuo). PMC equivalente = S / U. Per acquisti con dati mancanti non mescolare silenziosamente stime parziali: etichettare incompleto; l'utente può completare FX/prezzo BTC o optare esplicitamente per un cambio costante simulato. Questa stima non implica che l'ETP possieda la quantità sintetica di BTC.
- Il PMC BTC equivalente in legacy/posizione iniziale non va inventato: l'inserimento storico richiede quantità/costo/prezzo di riferimento e FX oppure uno stato iniziale chiaramente marcato come stimato con costo e PMC di riferimento. Se necessario, supportare una voce dedicata "Saldo iniziale" con quantità residua e costo attribuito, data, optional proxy BTC e FX; nessun finto BUY.
- Con ETP in valute diverse o più strumenti, calcolare proxy per ciascuno; aggregazione opzionale solo su dati completi/omogenei. Non usare dati dimostrativi nella contabilità reale.

### 4.4 Simulatore
- Input importo futuro in EUR (o valuta del ledger), BTC target USD, FX ipotizzato (default esplicito: cambio costante) e commissione opzionale. Per BTC o proxy ETP, A_USD = nuovo costo complessivo in USD; aggiungere Unew = A_USD / B_target e Snew = A_USD; PMC ipotetico = (S + Snew)/(U + Unew). L'importo del mockup è un esempio, non una posizione reale.
- Con cambio costante, esempio PMC 68.100 USD con costo EUR 9.400, acquisto ipotetico EUR 3.000 a BTC 45.000 USD: (9400+3000)/(9400/68100+3000/45000) = circa 60.577 USD (−11,0%). Non hardcodare l'approssimazione del disegno grafico.
- PMC effettivo ETP futuro calcolabile soltanto se inserito anche il prezzo futuro per quota oppure una stima esplicitamente dichiarata e derivata da ipotesi ragionevoli (tracking/cambio costante); non promettere rapporto perfetto BTC/ETP.
- Variazione PMC, linea ipotetica e confronto con attuale; nessun effetto su ledger, backup reale o quantità. Azzera rimuove la linea e i campi; non altera posizione. Se Q=0, simulatore mostra PMC di primo acquisto senza percentuale di variazione rispetto a PMC inesistente. Validare input finiti, prezzi positivi, importo >=0.

## 5. Persistenza, PWA e privacy

### Modello dati (minimo; estendibile)
- Candle: provider, symbol, timeframe, tUTC, O/H/L/C, volume, closed, fetchAt.
- Annotation: ID UUID, symbol, type, anchors [{timeUtc, priceUsd}], style {color,width,dash,showPrice,labelVisible}, text, hidden, locked, createdAt, updatedAt.
- Instrument: ID, kind BTC/ETP, displayName, ISIN/ticker facoltativo, currency, quantityPrecision, pricePrecision.
- Transaction: ID UUID, instrumentId, type, occurredAtUtc, stableSequence, quantityDecimal, unitPriceDecimal, feeDecimal, fxUsdPerEurDecimal?, referenceBtcUsdDecimal?, referenceType?, note, createdAt, updatedAt.
- QuoteSnapshot: instrumentId, priceDecimal, currency, asOfUtc, sourceType manual/provider.
- Preferences: tema, timeframe, scala, griglia, volume, fuso, visibilità overlay, stile default.
- Backup: schemaVersion, exportedAt, annotations, instruments, ledger, quoteSnapshots, preferences, eventuale stato iniziale. Cache mercato esclusa dal backup per default. Simulazioni temporanee non mutano ledger.

Persistenza client IndexedDB con migrations versionate, transazioni atomiche, repository adapter indipendente da React. Separare dati utente da cache OHLC, limitare cache (LRU o retention). Locale first: persiste al reload/riavvio, ma eliminazione dati Safari/disinstallazione o cambio origine può far perdere il contenuto. Informare e incentivare backup. Export JSON e import con anteprima, validazione schema e dimensione, backup prima di sostituire; conferma merge/replace, dedup ID, transactional rollback su errore, niente import da URL sconosciuti. Dati personali mai in git, fixture o console analytics; conversazioni, account e chiavi non richiesti.

PWA: manifest icone (originali), modalità standalone, app shell cache e aggiornamento versionato, offline per consultare cache e annotazioni, avviso dati mercato non aggiornati. Non presentare un prezzo offline come live. Routing compatibile con hosting statico in sottocartella e reload (hash router o strategia equivalente). Test iOS Safari e installazione Home, iPad landscape/portrait, desktop; se ambiente non consente device test reali dichiararlo e fornire passi di verifica.

Sincronizzazione P1: proporre provider con piano gratuito e autenticazione individuale; scegliere solo dopo verifica quotazioni, limiti e policy. Isolamento dei record per proprietario lato server (RLS o equivalente), nessuna policy pubblica, cifratura TLS, tombstone cancellazioni, conflitti documentati e risolti senza cancellare dati dell'utente; opt-in e backup. Non inviare posizioni o note a provider senza consenso. MVP non richiede account.

## 6. Architettura e qualità

Struttura indicativa, non imporre framework pesanti:
```
src/
  app/          # app shell, router, tema, layout
  features/
    chart/       # adapter engine, drawing primitives, tool interactions
    market/      # provider REST/WS, aggregazione, cache, quote status
    portfolio/   # ledger UI, entry drawer, summary, simulator
    settings/    # preferences, style editor, backup
  domain/        # money/decimal, portfolio algorithms, anchors, types
  storage/       # persistence adapters, schema validation/migrations
  components/    # UI riutilizzabile
  test/          # fixture deterministiche
public/          # PWA static assets, attribution
docs/            # specifica, mockup, decisioni
```
Proposta: React, TypeScript strict, Vite, lightweight-charts, IndexedDB (wrapper leggero se utile), Zod o equivalente per convalida, decimal.js, Vitest; Playwright smoke selettivi. Preferire dipendenze minime e lockfile. Versioni verificabili e compatibili con runtime Node LTS al momento dello sviluppo; documentare con .nvmrc e/o engines. App code e dati protetti separati. Test unitari non devono chiamare rete. Separare fixture da modalità reale e mostrare badge demo soltanto in modalità demo. Nessun login o password finto. Errori di rete non devono bloccare editing locale.

## 7. Roadmap Codex — PR incrementali

| PR | Scope | Criteri di completamento |
|---|---|---|
| 1 — Fondazione | Repo, stack, design system, shell responsive, tre schermate base, fixture esplicite, PWA base, test tooling. | build/typecheck/lint locali; layout confrontabile con mockup, no overflow iPhone/iPad; README e attribuzione; nessun workflow automatico. |
| 2 — Market reale | Provider BTC/USD REST+WS, cache, timeframe, candele, crosshair, zoom, griglia, log/volume, stato connessione. | dati reali se connessione disponibile; fixture dichiarate solo nei test/demo; ordinamento/dedup; reset e riconnessione; limiti storico visibili; prova CORS effettiva. 1M aggregato UTC. |
| 3 — Drawing | Linea orizzontale, trend line, note, misure %/tempo, selezione/edit/delete, undo, rendering per coordinate dominio, persistenza. | disegni invariati dopo timeframe/pan/zoom/reload; colori green/red, prezzo preciso, zero label default; test formule e touch. |
| 4 — Ledger | Strumenti BTC/ETP, registrazione buy/sell, edit/cancel, quote manuali, portafoglio, PMC/PL. | replay deterministico, fee, vendite parziali/totali, prezzi mancanti; nessun valore finto; marcatore associato alla transazione; nessun ordine broker. |
| 5 — Simula | PMC equivalente, simulazione FX/target BTC, confronto, overlay arancione/teal, filtri markers. | simulazione non cambia ledger, fixture con verifica numerica, dati incompleti segnalati; distinzione PMC reale/proxy. |
| 6 — Rifinitura locale | Editor stile, tutti i toggle, backup/import, PWA offline, mobile gestures, rettangoli/Fibonacci se inclusi nel rilascio, accessibilità. | round-trip backup, invalid import lascia dati intatti, smoke iOS/desktop, labels facoltative, shell offline. |
| 7 — Storico esteso + rilascio MVP | Archivi OHLCVT o provider alternativo verificabile, host statico, validazione finale e documentazione. | copertura dichiarata senza buchi nascosti, nessun costo automatico; test locali, release manuale autorizzata. Se sorgente storica non pronta, dichiarare limite e pubblicare MVP solo dopo consenso. |
| 8 — Sync opzionale | Auth, storage remoto privato, conflitti, opt-in. | review sicurezza, utenti isolati, cancellazioni propagabili, offline/retry, quota verificata e piano zero costo. Solo dopo approvazione di provider e hosting. |

Ogni PR include uno scopo unico, test deterministici, screenshot su almeno iPad/desktop e iPhone (o emulazione dichiarata), aggiornamento decisioni/README, elenco file e limitazioni. Non aprire PR successive senza review/merge quando si lavora con Marco. Nessuna modifica a FinHub o WorkHub; progetto indipendente.

## 8. Strategia GitHub Actions e costo

**Durante l'esaurimento della quota:** è possibile scrivere codice, creare commit/branch e verificare localmente senza avviare GitHub Actions, se l'ambiente Codex permette l'esecuzione di test locali. Non creare né abilitare workflow automatici, non inviarli a GitHub e non attivare deploy o job pianificati finché Marco non lo autorizza. Git operations non sono di per sé un workflow Actions; tuttavia un push può attivare workflow esistenti, quindi verificare i trigger prima del push. Nessuna modifica alle impostazioni di altri repository.

**Dopo ripristino/autorizzazione:**
- Scegliere visibilità con Marco. I runner standard GitHub-hosted sono gratuiti per repo pubblici secondo documentazione corrente; i repo privati usano quote incluse secondo piano. Non cambiare visibilità di repo esistenti. Se si sceglie Pages gratuito, verificare disponibilità per il repo e ricordare che il sito pubblico non deve contenere posizioni/dati privati. Il codice statico contiene solo codice e fixture, non dati utente.
- Un solo workflow di verifica con runner Linux standard, un solo job, `npm ci`, lint, typecheck, unit test, build. Cache npm tramite setup-node; niente matrice multi-OS, macOS runner, browser multipli per commit o job duplicati su push + PR. Workflow inizialmente manuale (`workflow_dispatch`); eventuale trigger PR su apertura/sincronizzazione solo quando utile. Concurrency per branch/PR e annullamento dei run obsoleti; timeout, percorsi rilevanti e nessun workflow su sole modifiche documentali se non necessario (attenzione a required checks lasciati pending).
- Test E2E e browser reali su richiesta o release, non ad ogni commit; nessun cron per alimentare prezzi. Frontend legge dati di mercato direttamente o tramite adapter autorizzato. Distribuzione separata manuale, senza rebuild multipli. Evitare artifact voluminosi, retention breve per report di test. Non attivare billing extra; impostare budget/limite solo con consenso, verificare consumo effettivo dopo primi run (non promettere minuti esatti).
- Eseguire localmente ove possibile: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` (non watch), `npm run build`, smoke E2E concordato. Nomi script in README. Un comando `npm run verify` può aggregare i controlli locali.
- Hosting: GitHub Pages è una possibilità per sito statico e repository pubblico gratuito, ma verificare uso, base path, privacy, eventuale deployment Actions; non pubblicare automaticamente. Se repo deve restare privato, valutare hosting statico gratuito alternativo previa autorizzazione. PWA installabile da Safari dopo pubblicazione HTTPS. Non pubblicare dati utente o mockup recanti veri dati personali.

## 9. Test essenziali di accettazione

1. **Dati:** errore rete → ultimo dato con timestamp o stato vuoto, no live inventato; cambio timeframe durante fetch non sovrascrive nuova vista; WS reconnect non duplica barre; aggregazione mese UTC e anno bisestile; prova storico oltre limite senza ricostruzioni fittizie.
2. **Linee:** verde 65.000 e rossa 80.000, prezzo asse ma nessuna scritta Supporto/Resistenza; cambio stile di una sola; reload/timeframe/zoom/log mantiene ancore; touch seleziona ed edita; toggle nascondi/mostra.
3. **Misure:** A 60.000, B 66.000 → +10%, +6.000 USD; inversa → −9,0909%; 14 giorni UTC → 14 giorni; passaggio ora legale con durata reale, nessuna divisione per zero. Gestione delle lacune temporali (durata vs conteggio barre).
4. **Ledger** fixture: BUY 10 quote × €6,00 + €1 fee → Q=10, C=61, PMC=6,10; BUY 10 × €7,00 + €1 → Q=20, C=132, PMC=6,60; SELL 5 × €8,00 − €1 → ricavo 39, costo scaricato 33, P/L realizzato +6, Q=15, C=99, PMC=6,60. Valore a €8=120, P/L non realizzato +21 (21,2121%). Vendita totale Q=0 → PMC non disponibile. Rifiutare vendita 16 quando Q=15. Replay edit/delete con validazione storica; fee e precisione BTC. Se quote mancanti non mostrare valore.
5. **Proxy:** due acquisti con cambio diverso → usare cambio storico, test incompleto se missing; vendita riduce S/U proporzionalmente; cambio e commissioni espliciti; input invalidi rifiutati.
6. **Simula:** 9.400/68.100 + 3.000/45.000 a cambio costante, risultato ~60.577 USD; mostra linea temporanea, azzera; nessun mutamento ledger. Se posizione vuota correttamente mostra primo PMC. ETP stimato distinto dal prezzo ETP effettivo.
7. **Storage:** round-trip backup con decimali e note; schema non supportato e JSON dannoso respinti senza perdita; merge senza duplicati; ricarica app preserva dati; cancellazione dati browser possibile e segnalata.
8. **UI/PWA:** larghezze 390/430, iPad 768/1024/1180, desktop 1440; portrait/landscape; keyboard/focus; niente label tag sovrapposti; installazione e offline; controlli importanti leggibili. Verificare screenshot reale finale rispetto ai mockup, non pretendere pixel-identical.
9. **Sicurezza:** fixture non contengono dati reali, note renderizzate come testo, nessuna credenziale in bundle, nessuna chiamata ordini, nessuna esposizione portafoglio su host pubblico. Sync P1 prova accessi tra utenti, logout e conflitti.
10. **CI:** inizialmente nessun automatic run; workflow successivo manuale unico, budget sotto controllo e configurazione documentata.

## 10. Decisioni ancora da confermare, senza bloccare PR 1

- Repository pubblico (GitHub Pages gratuito se idoneo) o privato: scelta esplicita prima di creazione/pubblicazione, senza modificare progetti esistenti.
- Fonte ETP corrente: V1 manuale; automatizzazione solo dopo aver verificato strumento, API e costi/permessi.
- Metodo PMC effettivo proposto: media ponderata mobile contabile; se l'utente richiede FIFO o regole del broker, progettare separatamente. Nessuna simulazione è una raccomandazione.
- Provider sincronizzazione/hosting e disponibilità storico remoto: verificare e chiedere consenso prima di attivare.
- Eventuali incentivi a release più rapida rispetto a P1: non sacrificare i test di integrità ledger/disegni.

## 11. Riferimenti ufficiali (consultati 26/12/2026)

- Lightweight Charts, distribuzione e licenza/attribution: https://github.com/tradingview/lightweight-charts ; https://github.com/tradingview/lightweight-charts/blob/master/LICENSE ; https://tradingview.github.io/lightweight-charts/
- Kraken, profondità e storico OHLC/archivi: https://docs.kraken.com/exchange/guides/general/historical-data
- Kraken, candele pubbliche WS: https://docs.kraken.com/exchange/api-reference/spot-websocket-v1/ohlc
- GitHub Actions, billing: https://docs.github.com/en/actions/concepts/billing-and-usage
- GitHub Actions, syntax e concurrency: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
- GitHub Pages, pubblicazione e disponibilità: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

Questa specifica descrive il progetto da realizzare, non costituisce una conferma che il codice o servizi esterni siano già operativi.
