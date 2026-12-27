# ChartHub · PR 1 — Fondazione

Interfaccia italiana per un futuro grafico BTC/USD e portafoglio personale.
L'app si apre in **modalità dimostrativa**. Prezzo, variazione e figura SVG sono esempi statici. Nessun dato di mercato, conto, ordine o salvataggio. Sono attivi i collegamenti tra le tre sezioni e il riepilogo richiudibile. Strumenti, intervalli, simulatore e preferenze sono anteprime.

## Avvio locale

Dalla radice del progetto con Node.js 24 e npm:

```sh
npm ci
npm run dev
```

Aprire l'indirizzo indicato da Vite. Con nvm si può selezionare la versione con `nvm use`. Nessuna chiave o servizio esterno richiesto.

## Verifiche locali

- `npm run verify` esegue in sequenza `npm run lint`, `npm run typecheck`, `npm test` (Vitest senza watch) e `npm run build` (output in dist).
- `npm run preview` serve la build locale. Arrestarlo prima degli smoke test.
- `npm run smoke` dopo la build avvia una preview sotto /ChartHub/ sulla porta 4173 e testa con Playwright navigazione, focus iniziale, reload, badge demo, larghezza documento e chiusura del riepilogo. Usa /usr/bin/chromium se presente, altrimenti installare Chromium con `npx playwright install chromium`.
- `SCREENSHOTS=1 npm run smoke` su shell POSIX rigenera le [catture Chromium](docs/screenshots/) a 390, 1024 e 1440 px. I viewport simulano le dimensioni, non il motore Safari.

## Struttura e verifica manuale

React e TypeScript strict con Vite. Shell e pannelli in src/main.tsx, token e layout in src/style.css, fixture e risoluzione degli hash in src/demo.ts. Percorsi relativi e hash consentono la ricarica in sottocartella. Manifest standalone e icone originali in public. Service worker e modalità offline sono rinviati alla PR 6.

Su iPhone e iPad, da un'origine HTTPS autorizzata, aprire Safari, ruotare il dispositivo, verificare gli spazi attorno al notch e la navigazione, poi usare Condividi → Aggiungi alla schermata Home e riaprire dall'icona. Controllare icona, avvio standalone e riepilogo richiudibile. Installazione su dispositivo ancora da verificare.

Icone [Lucide](https://lucide.dev/). [Licenze React, React DOM e Lucide](public/NOTICE.txt). Nessuna libreria grafica integrata in questa fase. Prima di introdurre Lightweight Charts verificare LICENSE, NOTICE e attribuzione TradingView secondo la [specifica](docs/ChartHub_Specifica_Tecnica.md).
