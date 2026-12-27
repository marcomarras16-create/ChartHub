# ChartHub — istruzioni permanenti per Codex

- Leggi `docs/ChartHub_Specifica_Tecnica.md` integralmente e consulta le quattro immagini approvate in `docs/mockups/`. Le immagini sono riferimenti visivi con dati dimostrativi; la specifica è fonte delle regole. Non copiare UI proprietarie, preserva l'attribuzione open source.
- Lavora soltanto su ChartHub e sulla PR richiesta. Prima del codice verifica repo, branch, istruzioni specifiche e scope; non toccare FinHub o WorkHub.
- Local-first, privacy, niente trading reale, niente prezzi inventati. Mantieni separati ledger, proxy BTC, simulazioni e prezzi effettivi dell'ETP.
- Minuti GitHub Actions: **fino a nuova autorizzazione di Marco non creare o attivare workflow automatici, cron, deployment o job costosi.** Prima di push controlla eventuali workflow già presenti. Esegui i controlli nel tuo ambiente locale quando possibile e documenta quelli non eseguibili. Non alterare billing, visibilità repo, token o provider senza consenso.
- Usa TypeScript strict; test deterministici, niente rete nei test unitari. Convalida input, non usare float monetari senza gestione decimale. Proteggi i dati locali e non committare segreti o dati di investimento reali.
- Non committare build, cache o backup utente; aggiorna README e test. Ogni PR deve includere verifica, screenshot o descrizione del test UI, limitazioni e istruzioni riproducibili.
- Segui PR in ordine. Non implementare automaticamente PR successive, non unire/pushare/pubblicare se non richiesto, e non dichiarare funzionalità testate se non verificate.
