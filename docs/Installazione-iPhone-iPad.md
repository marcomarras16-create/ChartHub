# ChartHub su iPhone e iPad

La presenza del workflow nel repository non indica che il sito sia online. Questi passaggi valgono dopo l’autorizzazione, la pubblicazione e la verifica dell’indirizzo HTTPS.

## Prima di iniziare

**Privacy su GitHub Pages.** Le app sotto lo stesso dominio possono leggere o modificare i dati locali di ChartHub nello stesso profilo. L’icona Home e HTTPS non garantiscono isolamento. Finché non hai verificato l’affidabilità di tutta l’origine, usa solo dati di prova e non importare backup personali. [Verifiche per il rilascio](Rilascio-MVP.md#github-pages).

- Usa Safari aggiornato in una scheda normale. Verifica che ci sia spazio libero e che Safari possa conservare i dati dei siti.
- Usa l’indirizzo comunicato da chi pubblica ChartHub. Per le Pages del progetto è previsto `https://marcomarras16-create.github.io/ChartHub/`, con la C e la H maiuscole e la barra finale. La pagina del codice su github.com e il file HTML aperto da File non installano la PWA.
- Se usi già ChartHub, nell’istanza che contiene i dati apri **Impostazioni → Dati e backup → Esporta backup**. Salva il JSON in una cartella protetta di File e controlla che sia leggibile. Contiene dati personali in chiaro. Conserva separatamente anche il CSV Kraken. Ogni dispositivo, profilo, origine e installazione può avere un archivio distinto.

## iPhone

1. Con la rete attiva apri il sito in Safari. Controlla l’indirizzo prima di inserire dati. Interrompi se compare un avviso sul certificato.
2. Tocca **Impostazioni** in basso. Scorri fino a **App e uso offline** e attendi **App pronta per l’uso offline**. Torna a **Grafico**.
3. Apri **Condividi** (quadrato con freccia verso l’alto). A seconda della versione può trovarsi nel menu **…**. Scorri l’elenco delle azioni e scegli **Aggiungi alla schermata Home**. Se manca, controlla **Modifica azioni**.
4. Mantieni il nome ChartHub. Se disponibile, attiva **Apri come app web**. Tocca **Aggiungi**.
5. Torna alla Home e avvia ChartHub dall’icona mentre sei ancora online. Verifica l’apertura con la navigazione dell’app, senza la normale barra degli indirizzi. Ripeti il controllo dello stato offline in questa installazione.

## iPad

1. Apri l’indirizzo in Safari a schermo intero, con la rete attiva. In **Impostazioni → App e uso offline** attendi la conferma di disponibilità e torna a **Grafico**.
2. Nella barra degli strumenti in alto tocca **Condividi**. Se la finestra è stretta espandila o apri **…**. Scegli **Aggiungi alla schermata Home**. Se necessario scorri le azioni o modifica l’elenco.
3. Conferma il nome, abilita **Apri come app web** se presente e tocca **Aggiungi**. Apri l’icona dalla Home e attendi nuovamente **App pronta per l’uso offline**.
4. Ruota l’iPad nei due orientamenti. Controlla che il grafico si ridimensioni, che l’attribuzione resti visibile e che aprendo una nota si possa raggiungere **Salva** anche con la tastiera aperta.

## Dati e prova senza rete

1. Prima di inserire nuove operazioni verifica se il portafoglio è già presente. Per trasferirlo, esporta prima eventuali dati della destinazione. Usa **Impostazioni → Dati e backup → Importa backup** nell’app installata. Seleziona un tuo JSON, verifica l’anteprima e scegli **Unisci** oppure **Sostituisci** solo se vuoi rimpiazzare l’intero archivio locale. Controlla strumenti, quantità e disegni dopo la riapertura. Non c’è sincronizzazione tra dispositivi.
2. In **Grafico** visita gli intervalli da conservare. Attendi per ciascuno prezzo e orario di ricezione. **Live** richiede aggiornamenti WebSocket. La disponibilità offline dell’app non garantisce il collegamento al mercato.
3. Per lo storico esteso usa il solo CSV giornaliero estratto da un [archivio Kraken autorizzato](https://support.kraken.com/articles/360047124832-downloadable-historical-ohlcvt-open-high-low-close-volume-trades-data). Lo ZIP completo può richiedere molto spazio. Puoi estrarre il CSV su computer e trasferirlo in File. Se usi File sul dispositivo, tocca lo ZIP per decomprimerlo e individua il file esatto. In **Impostazioni → Storico BTC/USD → Scegli CSV** seleziona `XBTUSD_1440.csv`, controlla l’anteprima e premi **Unisci storico**. Attendi il riepilogo. In **1D** o **1M** usa **Carica precedenti** per aggiungere periodi più vecchi e scorri verso il passato. I periodi mancanti non vengono inventati.
4. In modalità navigazione prova a trascinare con un dito e a ingrandire con due. Con uno strumento di disegno attivo il tocco posiziona le ancore. Esci dallo strumento prima del pinch. **Reset** ripristina la finestra recente.
5. Chiudi l’app, disattiva sia la rete cellulare sia il Wi-Fi, poi riapri dall’icona. Controlla **Offline**, l’ultimo dato salvato con orario oppure l’indicazione di dati assenti. Verifica i disegni, il portafoglio e l’eventuale storico locale. Riattiva la rete, torna in primo piano e controlla che l’orario riprenda ad avanzare senza duplicare la candela.

## Aggiornamenti e problemi

- In **Impostazioni → App e uso offline** usa **Controlla aggiornamenti** con la rete attiva. Se l’aggiornamento è pronto, termina le modifiche, esporta un backup, chiudi tutte le finestre dell’app e le schede Safari di ChartHub, poi riapri dalla Home.
- Se si apre una scheda Safari, controlla l’opzione **Apri come app web** e il percorso HTTPS. Se compare un errore 404 verifica che la pubblicazione sia avvenuta e che l’URL termini con `/ChartHub/`.
- Se mancano le quotazioni ma l’app si apre, verifica la rete, usa **Riprova** e confronta stato e orario. L’archivio CSV non abilita **Live**. Se manca lo storico dopo l’installazione, importa di nuovo il CSV nella nuova istanza.
- Se lo spazio è insufficiente, salva il backup prima di liberare spazio. **Rimuovi storico** riguarda il CSV locale. Cancellare i dati del sito, rimuovere l’app o cambiare origine può far perdere l’intero archivio. Mantieni backup periodici esterni e conserva gli eseguiti originali.
