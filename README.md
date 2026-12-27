# ChartHub · PR 2 — Market reale

Grafico personale BTC/USD spot da Kraken. La build non contiene serie dimostrative. Portafoglio resta una schermata vuota. Nessun ordine, simulazione, disegno o account.

## Avvio locale

Dalla radice del progetto con Node.js 24 (`nvm use` se disponibile) e npm:

```sh
npm ci
npm run dev
```

Aprire l'indirizzo indicato da Vite. Servono soltanto i due endpoint pubblici Kraken per le quotazioni. Nessuna chiave. Il routing con hash e i percorsi relativi supportano la ricarica in sottocartella.

## Uso del grafico

- Selezionare 1m, 5m, 15m, 30m, 1h, 4h, 1D, 1W o 1M. Su schermi piccoli il selettore a destra apre l'elenco completo. In Impostazioni scegliere da uno a cinque intervalli rapidi e il fuso (Europa/Roma o UTC).
- Trascinare per scorrere, usare la rotella o due dita per lo zoom, passare il mouse o tenere premuto per ispezionare data e OHLC. A e C indicano apertura e chiusura. La variazione in alto è rispetto all'apertura della candela più recente nell'intervallo scelto.
- Volume (BTC), griglia e scala logaritmica sono indipendenti. Reset ripristina la finestra più recente e l'autoscala. Intervallo, stato del riepilogo e opzioni di visualizzazione restano nel localStorage dell'origine, se disponibile.

## Provenienza e limiti

[OHLC REST](https://docs.kraken.com/api/docs/rest-api/get-ohlc-data/) per XBTUSD e [WebSocket v2 OHLC](https://docs.kraken.com/api/docs/websocket-v2/ohlc/) per BTC/USD. Il prezzo è l'ultima chiusura disponibile, aggiornata sugli scambi. L'ora di ricezione è quella del dispositivo. L'orario sulla candela indica invece l'inizio dell'intervallo. I dati sono ordinati e deduplicati per secondo UTC di apertura. Gli aggiornamenti sostituiscono il volume cumulativo della barra aperta.

Kraken limita la risposta alle ultime **720 barre** circa, inclusa quella in formazione. A 1m sono al massimo circa 12 ore, a 1D circa due anni. Non è possibile recuperare arbitrariamente il passato tramite paginazione. La didascalia riporta conteggio, prima data disponibile e possibili lacune. Nessuna interpolazione. Per 1M si aggregano i giorni UTC di ogni mese di calendario. Un mese storico troncato o con giorni mancanti viene escluso. Il mese corrente è parziale e richiede tutti i giorni dal primo a quello di ricezione, inclusa la giornata aperta.

La cache IndexedDB `charthub-market` conserva uno snapshot per intervallo, massimo 720 barre ciascuno, con orari ISO UTC. 1M condivide i giorni di 1D. La cache è separata dai dati utente e può essere cancellata dal browser. Senza rete l'app già caricata mostra l'ultimo dato disponibile o lo stato vuoto. Il manifest PWA è presente, il caricamento della shell offline a freddo resta fuori ambito.

Solo un aggiornamento WebSocket dell'intervallo corrente abilita **Live**. In riconnessione si usa REST ogni 30 secondi, con attese crescenti dopo errori (10–120 s). Il socket ritenta dopo 5–60 s. La pagina nascosta sospende l'attività. Ritorno in primo piano e ripristino della rete avviano una nuova sincronizzazione. Se la cache è inaccessibile, l'app può continuare in memoria.

## Controlli locali

```sh
npm run verify
npm run smoke
```

- `verify` esegue lint, TypeScript strict, Vitest senza rete e build. Gli script singoli sono `lint`, `typecheck`, `test`, `build`.
- `smoke` usa la build in dist e avvia la preview sotto /ChartHub/ (porta 4173 libera). Usa /usr/bin/chromium se disponibile, altrimenti installare con `npx playwright install chromium`. Playwright intercetta REST e WebSocket con fixture locali. Copre navigazione e reload, otto viewport, zoom, pan, crosshair, reset, preferenze, cambio intervallo, riconnessione ed errori.
- `SCREENSHOTS=1 npm run smoke` su shell POSIX rigenera le [catture dei test](docs/screenshots/market/) a 390, 1024 e 1440 px, contrassegnate come simulate. [La prova di connessione](docs/screenshots/market/390-Connessione.png) è separata e usa gli endpoint reali.
- Per una verifica indipendente avviare `npm run preview` dopo la build, senza Playwright, e aprire la scheda Rete. Verificare che il browser possa leggere la risposta di `https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=1440`, che `wss://ws.kraken.com/v2` accetti la sottoscrizione OHLC e che un aggiornamento coincida con prezzo e orario a video. Cambiare intervallo, togliere la rete e ripristinarla, verificando che la candela corrente non si duplichi. Ripetere su Safari iPhone e iPad in entrambi gli orientamenti, anche dopo sospensione.

Nella prova Chromium dalla preview locale il proxy cloud ha rifiutato il tunnel verso entrambi gli host prima della risposta del provider. Verificati lo stato di errore e l'assenza di prezzi fittizi. CORS, flusso live e accesso da un'eventuale origine di pubblicazione restano da confermare. Se l'origine fosse bloccata da CORS, valutare con autorizzazione un gateway ristretto agli endpoint pubblici, con cache, origini consentite e limiti di frequenza. Nessun gateway o deployment incluso. Prima di eventuale distribuzione verificare le condizioni di utilizzo dei dati Kraken per la destinazione prevista.

## Attribuzioni

[TradingView Lightweight Charts™ Copyright (с) 2025 TradingView, Inc.](https://www.tradingview.com/) · [NOTICE v5.4.0](public/lightweight-charts-NOTICE.txt) · [Apache 2.0](public/lightweight-charts-LICENSE.txt). Logo e link di attribuzione restano visibili nel grafico. [Licenze React, React DOM, Lucide, decimal.js, idb e fancy-canvas](public/NOTICE.txt). [Specifica e roadmap](docs/ChartHub_Specifica_Tecnica.md).
