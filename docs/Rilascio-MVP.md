# ChartHub · Rilascio manuale MVP

[Cloudflare Pages Free e collegamento GitHub](#cloudflare-pages) · [Installazione iPhone e iPad](Installazione-iPhone-iPad.md)

Le misure storiche e le prove del feed riportate sotto risalgono alla PR 7. La preparazione del rilascio parte dal suo merge in `main` (`99d76eb`).

## Quali quotazioni sono disponibili

| Fonte | Copertura | Verifica |
|---|---|---|
| REST spot XBTUSD | ChartHub mantiene al massimo 720 barre per intervallo, compresa la barra aperta. Per 1m fino a circa 12 ore, per 1D circa due anni | Risposte reali HTTP 200 e JSON leggibile in Chromium via CORS |
| WS v2 BTC/USD | Aggiornamenti OHLC della barra sugli scambi | Upgrade HTTP 101, sottoscrizioni accettate e aggiornamento Live verificato con dati reali |
| CSV giornaliero Kraken | Solo dopo importazione di un file autorizzato sul dispositivo, per 1D e 1M | Prova di compatibilità con un file esterno descritto sotto. Nessun dataset nel repository o in `dist` |
| Altri timeframe | 1m, 5m, 15m, 30m, 1h, 4h e 1W restano nativi | Nessuna estrapolazione di dati intraday dalle giornate |

### Misura della copertura, separata dai test sintetici

È stata provata offline in Chromium una copia esterna di `XBTUSD_1440.csv` attribuita all’archivio Kraken, reperita in [Meridian, manifest del membro CSV](https://github.com/Achi1984/meridian/blob/2b72f8e38c78a329eba94829c8b652cb51d9f50a/research/acquisitions/kraken-usd-daily-20261018/raw/full/XBTUSD_1440.csv.chunks.json). Verificati dimensione di 312.737 byte e SHA-256 `27fd91e9528d421c606ff7cd37bf3b8a4eed3b39631beb09ac8aec36a9b69266` dopo la ricomposizione in ordine. Il riscontro con il manifest verifica l’integrità della copia. Restano da verificare l’autenticità con l’originale Kraken e i diritti d’uso. L’app non contatta Meridian.

- **4.731 giornate distinte** su 4.743 tra il 6 ottobre 2013 e il 30 settembre 2026 inclusi, orari di apertura UTC. Zero date duplicate. **12 giornate mancanti**. Nel 2013 mancano l’11 e il 28 ottobre. Nel 2014 mancano il 19 maggio, il 6 e il 26 agosto, il 3, 5, 12, 26 e 27 settembre, il 19 ottobre e il 25 dicembre.
- **150 mesi completi** su 156, con 6 esclusi. Le prime e ultime barre mensili accettate aprono il 1° novembre 2013 e il 1° settembre 2026. Verifica indipendente delle date con calendario gregoriano e confronto con la didascalia dell’app dopo quattro richieste di pagine precedenti.
- La prova del CSV non verifica la continuità con il feed dopo il 30 settembre 2026. La connessione corrente è stata collaudata a parte. Il file di prova non è incluso nell’app. Un’installazione nuova parte senza storico locale. I dati successivi dipendono da REST e da eventuali nuovi file.
- Per ripetere la misura usare il proprio file originale, un profilo di prova senza snapshot e la build locale. Aprire `/#impostazioni`, attendere lo stato offline pronto, disattivare la rete, [importare il CSV](../README.md#estendere-btcusd-in-1d-e-1m) e caricare tutte le pagine in ciascuno dei due intervalli. Confrontare con date distinte, estremi e giorni del calendario nel proprio file. Non usare dati contabili reali durante il collaudo.

### Formato e trattamento

Accettati i soli file giornalieri indicati nel README, UTF-8 senza intestazione, sette colonne separate da virgola. Ordine dei campi `timestamp,open,high,low,close,volume,trades`. Secondi Unix a mezzanotte UTC dal 2013, giorni già chiusi, OHLC positivi e coerenti, volume positivo anche in notazione scientifica e numero intero positivo di scambi. Il CSV non include il simbolo nelle righe. Verificare sempre la provenienza prima di selezionarlo.

Il limite locale è 2 MiB e 20.000 righe per file. La lettura in memoria è limitata dalla dimensione, la validazione restituisce il controllo al browser ogni 500 righe. Righe invalide o barre discordanti per la stessa apertura bloccano l’intero import. Le repliche con OHLCV identici si riducono a una sola barra. Dopo conferma ogni file aggiorna le date comuni in una singola transazione IndexedDB. I giorni sono ordinati, archiviati per anno in ISO UTC e riconvalidati alla lettura. La deduplicazione per data nei blocchi annuali impedisce l’accumulo di snapshot duplicati. L’utente può rimuovere l’archivio separatamente.

Sul grafico lo snapshot recente e l’archivio si uniscono per apertura UTC. La cache recente mantiene il limite di 720 e il feed resta separato dal CSV. Nessuna somma dei volumi tra fonti. Le assenze fra gli estremi sono contate anche al confine fra sorgenti, senza attribuirne la causa a inattività o a errori. I mesi sono calcolati sui giorni disponibili con apertura iniziale, massimo, minimo, ultima chiusura e volume sommato in decimali. I mesi presenti ma incompleti vengono scartati. Un mese interamente assente rientra nel conteggio dei giorni mancanti. La sola eccezione è il mese in formazione con tutti i giorni fino alla barra aperta dello snapshot.

Per contenere il lavoro su mobile, la vista richiede al massimo tre anni di CSV per pagina. L’aggiunta a sinistra conserva il tratto visibile. Crosshair e selezione delle operazioni cercano il timestamp per bisezione. I tick della stessa giornata riusano le barre chiuse e i mesi definitivi. L’istogramma viene popolato solo con volume attivo. Le misure su Chromium Linux con touch emulato non certificano la fluidità o il consumo di memoria su iOS.

## Disponibilità, licenze e limiti

- Riscontri sull’SDK ufficiale Kraken [REST](https://github.com/krakenfx/kraken-api-sdk/blob/49e66504e512a670589588edb24018e6cd9d4174/rust/src/api/market/rest.rs), [intervalli e canali pubblici](https://github.com/krakenfx/kraken-api-sdk/blob/49e66504e512a670589588edb24018e6cd9d4174/rust/docs/features.md) e [limitazioni](https://github.com/krakenfx/kraken-api-sdk/blob/49e66504e512a670589588edb24018e6cd9d4174/rust/docs/guides/rate-limits.md). Non si usano credenziali, ordini o API private. Nessun nuovo traffico API per lo storico. Il parametro `since` non permette di recuperare anni oltre la finestra. Il ripiego REST usa 30 s, attese crescenti di 10–120 s in errore e pausa a pagina nascosta. Riconnessione WS con attese di 5–60 s. Questi sono intervalli dell’app. Le soglie applicate dal provider a IP, area geografica e connessioni vanno riconfermate.
- [Archivio ufficiale](https://support.kraken.com/articles/360047124832-downloadable-historical-ohlcvt-open-high-low-close-volume-trades-data), [guida storica](https://docs.kraken.com/exchange/guides/general/historical-data) e [termini Kraken](https://www.kraken.com/legal) non raggiungibili dalla Cloud. Il proxy ha rifiutato il tunnel HTTP CONNECT con 403. Prima della distribuzione confermare accesso gratuito, aggiornamento, formato, limiti correnti, visualizzazione, cache e uso consentito nella giurisdizione prevista. Non assumere diritti di redistribuzione dalle licenze degli SDK. Nessun mirror automatico. Il file scelto dal dispositivo utilizza File API e IndexedDB e non richiede CORS.
- Lightweight Charts 5.4.0, licenza Apache 2.0 confrontata con il pacchetto installato. Mantenuti logo, avviso e collegamento visibili. [Avvisi del runtime](../public/NOTICE.txt) aggiornati per Zod MIT. Scheduler condivide la licenza MIT di React. Licenze e avvisi sono inclusi nella cache statica. Nessuna dipendenza aggiunta.

## Prova reale Kraken

Il 28 dicembre 2026, dopo l’abilitazione di `api.kraken.com` e `ws.kraken.com`, è stata provata la build di produzione in Chromium 156 da HTTPS locale su `/ChartHub/`. Nessuna sostituzione delle risposte, nessun prezzo preimpostato. Il primo profilo del browser non riconosceva il certificato del proxy Cloud. Per la ripetizione è stata registrata la CA dell’ambiente nel solo profilo temporaneo di test. La verifica TLS verso Kraken è rimasta attiva.

- **REST e CORS.** Il browser ha letto direttamente `https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=1440` e le altre granularità. HTTP 200, `error: []`, serie `XXBTZUSD`, aperture ordinate e uniche, OHLC coerenti e volumi non negativi. L’intestazione `Access-Control-Allow-Origin` riportava l’origine HTTPS locale. Una richiesta HTTP separata con `Origin: https://marcomarras16-create.github.io` ha ricevuto la stessa origine nell’intestazione di risposta. Quest’ultima è una verifica degli header, il sito non è stato pubblicato.
- **WebSocket.** Upgrade 101 su `wss://ws.kraken.com/v2`, stato online, conferma `success: true` per il canale `ohlc` e aggiornamenti `BTC/USD`. L’app legge `interval_begin`, come raccomandato nell’avviso di deprecazione del campo `timestamp`. In 1m si è osservato anche il passaggio a una nuova candela senza duplicazioni.
- **Confronto con il grafico dopo la correzione.** Provati 1m, 5m, 15m, 30m, 1h, 4h, 1D, 1W e 1M. Per ogni selezione si è osservata una sola richiesta REST, una sola apertura WS, una conferma e almeno un aggiornamento il cui prezzo coincideva con testata e chiusura a video. REST ha inviato 721 righe per gli intervalli da 1m a 1D, delle quali ChartHub conserva le ultime 720. Per 1W sono arrivate 691 barre, tutte visualizzate. Per 1M sono risultate 23 barre aggregate dai giorni UTC, compreso il mese in corso. Sono conteggi di questa sessione.
- **Riconnessione.** Inizialmente Chromium poteva notificare `connection.change` per una nuova stima di latenza o velocità, causando una seconda apertura del socket e richieste REST ravvicinate. Ora l’evento riavvia il feed solo quando cambia il tipo di connessione disponibile. Restano attivi gli eventi online/offline, il controllo dei messaggi e il recupero a pagina visibile.
- **Ripetizione dopo la correzione, orari UTC.** Disattivata la rete del browser alle 17:21:02, l’app ha conservato il prezzo con stato Offline. Riattivata alle 17:21:05, un solo nuovo socket, snapshot REST e ritorno Live alle 17:21:07. Chiudendo il solo socket, disconnessione osservata alle 17:21:10, nuovo tentativo dopo circa 5 s, risottoscrizione e REST alle 17:21:16, Live alle 17:21:17. Sempre 720 barre in 1m. Due test deterministici separati coprono gli eventi di rete duplicati e il cambio di trasporto.

## Cloudflare Pages

Il primo MVP è una PWA React + Vite interamente statica. Usare **Cloudflare Pages Free** con un progetto riservato a ChartHub. Nessun workflow GitHub Actions, Worker Cloudflare, Function, database remoto o servizio di sincronizzazione. Il service worker è codice del browser. Il sito è pubblico. Il portafoglio resta sul dispositivo.

### Prima della pubblicazione

- **Kraken rimane il provider per scelta esplicita del proprietario, consapevole che l’autorizzazione formale non è stata verificata.** L’accesso alle API pubbliche e la risposta CORS dimostrano solo compatibilità tecnica. I [termini Kraken](https://www.kraken.com/legal) restano da verificare per giurisdizione, uso della PWA, visualizzazione, cache offline, aggregazione, limiti, attribuzioni e import personale di CSV. Non si presume alcun diritto di redistribuzione. La build non contiene dati di mercato. Il browser invia a Kraken le richieste pubbliche, con IP e origine, senza inviare il ledger.
- **Origine dedicata.** Riservare l’intero host di produzione a ChartHub. Altre app su host diversi non condividono IndexedDB, localStorage, cache o service worker. Uno script eseguito sullo stesso host può invece accedere ai dati. Proteggere gli account GitHub e Cloudflare, limitare i permessi di pubblicazione ed evitare script esterni. HTTPS protegge il trasporto. Il contenuto locale e il JSON esportato non sono cifrati dall’app.
- **Cambio di origine.** Prima di abbandonare una vecchia installazione esportare il backup da Impostazioni e custodire separatamente il CSV autorizzato. Ogni anteprima, dominio personalizzato, profilo o installazione può avere un archivio distinto. Importare il backup solo sull’URL di produzione verificato, controllare quantità e annotazioni dopo la riapertura, quindi reimportare il CSV se serve. Nessuna migrazione automatica.
- **Controlli locali.** Da un checkout pulito su Linux con Node 24, eseguire `npm ci`, `npm run build:pages`, `node --test scripts/check-pages.test.mjs`, poi `npm run smoke`. Il comando di build esegue lint, TypeScript, unit test, Vite in produzione e confronto con `scripts/pages.sha256`. I 15 file comprendono HTML, quattro bundle JS/CSS, worker, manifest, quattro icone, tre avvisi/licenze e `_headers` interpretato da Pages. Nessun portafoglio precaricato, backup, credenziale, dato personale dell’utente o archivio storico rilevato. Le impronte verificano l’identità dei file, non il loro significato. Se cambiano, riesaminare sorgenti e output inclusi file nascosti, link e contenuti incorporati. Solo dopo tale verifica aggiornare con `node scripts/check-pages.mjs --print > scripts/pages.sha256` in una PR. Non rigenerare le impronte durante il deploy.

### Collegare GitHub

**Save and Deploy avvia la prima pubblicazione.** Finché la PR è in revisione fermarsi prima di questo pulsante. Usare il ramo di produzione solo quando la modifica sarà stata approvata, integrata in `main` e la pubblicazione autorizzata. Evitare push durante la configurazione iniziale.

1. Accedere alla [dashboard Cloudflare](https://dash.cloudflare.com/). Usare il piano Free. Controllare i [limiti Pages](https://developers.cloudflare.com/pages/platform/limits/) (500 build mensili sul piano Free alla verifica). Non occorrono un dominio acquistato, modifiche DNS o un upgrade.
2. Aprire **Workers & Pages → Create application**. In fondo alla pagina scegliere **Get started** o **Continue to Pages** per Cloudflare Pages, poi **Import an existing Git repository → GitHub**. Se appare un comando di deploy Workers come `wrangler deploy`, tornare alla scelta Pages.
3. Autorizzare l’app GitHub di Cloudflare sull’account proprietario. Selezionare **Only select repositories** e solo **marcomarras16-create/ChartHub** per la nuova autorizzazione. Se esiste già un’installazione, preservare gli accessi degli altri progetti. Tornare a Cloudflare, selezionare **ChartHub → Begin setup**.
4. In **Set up builds and deployments** impostare i valori seguenti. Il preset può precompilare campi da correggere.

| Campo | Valore |
|---|---|
| Project name | `charthub` se libero, altrimenti un nome univoco e stabile |
| Production branch | `main` |
| Framework preset | `React (Vite)` se presente, altrimenti `None` con i campi manuali |
| Root directory | Lasciare vuoto per usare la radice del repository |
| Build command | `npm ci && npm run build:pages` |
| Build output directory | `dist` |
| Variabili di build per Production | `SKIP_DEPENDENCY_INSTALL=1` per evitare la doppia installazione. Node 24 da `.nvmrc` |
| Secrets, bindings, Functions | Nessuno. Nessuna chiave Kraken o variabile privata `VITE_*` |

5. Git integration abilita di norma i deploy automatici. Se disponibili già in configurazione, disattivare **Enable automatic production branch deployments** e selezionare **Preview branches → None**. Altrimenti, dopo **Save and Deploy**, aprire subito il progetto in **Settings → Build → Branch control**, applicare entrambe le impostazioni e salvare prima di altri push. Controllare nuovamente che produzione e anteprime automatiche siano disabilitate. Non creare hook.
6. In **Deployments** verificare ramo, commit, esito di `npm ci`, build e controllo SHA-256. Copiare l’indirizzo stabile **Production** del progetto, ad esempio `https://charthub.pages.dev/` solo se assegnato. Non installare dall’alias di un branch o dal link di un singolo deploy.
7. Per aggiornamenti manuali successivi, verificare il commit approvato su `main` in una copia pulita, rifare tutti i controlli locali e, solo dopo autorizzazione, usare [Wrangler su progetto Git collegato](https://developers.cloudflare.com/pages/configuration/git-integration/#disable-automatic-deployments) con `npx wrangler login` e `npx wrangler pages deploy dist --project-name NOME_PROGETTO --branch main`. Sostituire il nome effettivo. Questo comando pubblica la cartella locale senza rieseguire la build remota. Non salvare token nel repository. In caso di regressione, dopo backup e verifica di compatibilità con IndexedDB, in **Deployments** scegliere una precedente produzione valida e **Rollback to this deployment**. Il primo rilascio non ha versioni precedenti.

Fonti Cloudflare consultate · [Integrazione Git](https://developers.cloudflare.com/pages/get-started/git-integration/) · [Controllo dei rami](https://developers.cloudflare.com/pages/configuration/branch-build-controls/) · [Ambiente di build](https://developers.cloudflare.com/pages/configuration/build-image/) · [Percorsi e redirect](https://developers.cloudflare.com/pages/configuration/serving-pages/) · [Header](https://developers.cloudflare.com/pages/configuration/headers/).

### Verifica e installazione

1. **Prova effettuata localmente.** Chromium in profilo temporaneo con CA del proxy Cloud e certificato locale riconosciuto tramite chiave pubblica. Build alla radice HTTPS con redirect da `/index.html` a `/`. REST Kraken HTTP 200 con CORS, 720 barre 1D, conferma WS v2 e aggiornamento OHLC reale, stato Live. Ricaricate offline le tre sezioni. La richiesta separata con intestazione Origin di esempio `https://charthub.pages.dev` ha ottenuto lo stesso valore in Access-Control-Allow-Origin. Questa prova non conferma la disponibilità del nome. [Schermate locali senza feed](screenshots/pages/) a 390, 1024 e 1440 px.
2. **Dopo la pubblicazione.** Verificare redirect da HTTP, certificato, assenza di contenuti misti, MIME di JS/CSS e manifest, risposte 200, icone, logo e link TradingView. Controllare in Rete che `/`, `/sw.js` e `/manifest.webmanifest` richiedano riconvalida come in `public/_headers`. Il manifest standalone risolve `id`, `start_url` e `scope` a `/`. Il worker salva direttamente la pagina canonica evitando di memorizzare risposte reindirizzate. La cache statica non include Kraken. Ripetere REST, CORS e WS dall’host assegnato.
3. **Persistenza.** In un profilo di prova salvare un disegno e una preferenza. Ricaricare `/#grafico`, `/#portafoglio` e `/#impostazioni`. Dopo la conferma offline chiudere, disattivare la rete e riaprire. Controllare i dati salvati, lo stato Offline e l’orario dell’ultimo dato. Riattivare la rete e verificare la ripresa del feed.
4. **Installazione.** In Chrome o Edge scegliere **Installa app** in Impostazioni quando disponibile oppure usare il menu del browser. Aprire dall’icona online prima della prova offline. Per gli aggiornamenti salvare un backup, controllare gli aggiornamenti in Impostazioni e chiudere tutte le finestre prima della riapertura. Per Safari seguire la [guida iPhone e iPad](Installazione-iPhone-iPad.md). Restano da verificare il dominio effettivo e i dispositivi Apple reali.

## Collaudo locale riproducibile della PR 7

Esito della verifica sulla revisione applicativa `4654b74` con Node 24.22.3 e Chromium 156 su Linux. Installazione pulita con `npm ci`, lint, TypeScript strict e build riusciti, 52 test Vitest su 52 e 68 test Playwright su 68 superati. `npm audit` ha riportato zero vulnerabilità note al momento del controllo. La suite finale è stata eseguita in una copia pulita con due worker e porta 4175, con gli stessi sorgenti, test, configurazione Vite e lockfile. La configurazione predefinita usa un worker e porta 4173.

Nel primo giro la ricarica poteva precedere il salvataggio delle preferenze. La scrittura ora avvia il commit appena possibile e il test attende il valore persistito prima del reload. Una chiusura forzata mentre la scrittura è ancora in corso può comunque interromperla. Il server locale del test di aggiornamento ora serve anche i file di licenza TXT richiesti dall’installazione del service worker.

Con Node 24, npm e Chromium installato, eseguire dalla radice del progetto. Su sistemi privi di `/usr/bin/chromium` installare il browser Playwright come indicato nel README.

```sh
npm ci
npm audit
npm run verify
npm run smoke
HISTORY_SCREENSHOTS=1 npm run smoke -- history.spec
npm run preview -- --host 127.0.0.1 --strictPort
```

La preview è locale. Aprire `http://127.0.0.1:4173/` solo dopo la conclusione dei test. Il loopback consente il service worker. Per ripetere la prova TLS, servire la stessa cartella `dist` con un server HTTPS locale alla radice `/`, usando un certificato di sviluppo attendibile per il solo host di prova. Il test eseguito ha usato un server Node HTTPS temporaneo, certificato locale riconosciuto tramite la sua chiave pubblica nel profilo Chromium di test e nessuna esclusione TLS per Kraken. Controllati contesto sicuro, manifest standalone, scope, avvio senza rete da hash e importazione completa del CSV offline. Non installare il certificato di prova su dispositivi personali.

| Area | Verifiche |
|---|---|
| PR 1 | Navigazione, focus, ricarica delle tre sezioni, overflow, attribuzione, layout 390×844, 430×932, 844×390, 768×1024, 1024×768, 1180×820, 820×1180 e 1440×900 |
| PR 2 | Feed simulato, cambio intervallo durante fetch, riconnessione, cache, ripresa, pan, zoom, reset, crosshair, griglia, log e volume |
| PR 3 | Livelli, testo, misura, trascinamento, multitouch, ancore UTC, editor, cronologia e persistenza |
| PR 4 | Strumenti, decimali, saldi, acquisti e vendite, commissioni, replay, errori, quotazioni manuali e riferimenti sul grafico |
| PR 5 | Proxy, cambi, scenari incompleti, visibilità delle linee, azzeramento e isolamento dal ledger |
| PR 6 | Migrazione, temi, stili, rettangoli, Fibonacci, backup, conflitti tra schede, ripristino, app offline e aggiornamento fra revisioni |
| PR 7 | Rifiuto dei file errati, deduplicazione, rollback, copertura, anno bisestile, mesi troncati, pagine e stabilità del pan, uso offline e separazione dal prezzo corrente |

Le [quattro catture](screenshots/history/) usano dati simulati contrassegnati. La pagina a 390 px mostra l’anteprima e il grafico con volume, quella a 1024 px il pan con altre pagine disponibili, quella a 1440 px le aggregazioni mensili. Il confronto con i quattro mockup riguarda disposizione, leggibilità, palette, priorità del grafico e controlli. I prezzi dei mockup non sono stati usati per il mercato.

### Verifiche da completare con rete e dispositivi reali

1. Prima della pubblicazione ripetere in Safari la prova della preview senza intercettazioni Playwright. In Rete controllare la lettura del JSON REST con `error: []`, una serie XBT/USD ordinata e la barra corrente. Verificare che il browser possa leggere la risposta con CORS. Nessuna chiave privata.
2. Verificare l’upgrade WS, l’accettazione della sottoscrizione OHLC v2 per BTC/USD e la corrispondenza tra `interval_begin`, chiusura, volume e UI. Cambiare timeframe rapidamente e verificare la chiusura del canale precedente. Simulare assenza di rete, sospensione e ritorno in primo piano. Verificare nuova sincronizzazione, backoff e ultima candela unica.
3. Confrontare il CSV ufficiale con il tratto REST sovrapposto, le lacune e il mese a cavallo delle due fonti. Controllare scorrimento, pinch, selezione, rotazione, tastiera, safe area e consumi a storico completo su iPhone e iPad. Seguire la [guida Safari](Installazione-iPhone-iPad.md) per installazione, offline e aggiornamenti.
4. Ripetere i controlli dall’origine pubblica solo dopo autorizzazione. Un fallimento CORS va diagnosticato sull’origine effettiva. Se confermato, valutare separatamente un gateway autorizzato con origini ristrette, cache e limiti di richiesta. Non aggirare blocchi del provider.
