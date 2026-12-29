# ChartHub su iPhone e iPad

Questi passaggi valgono dopo la pubblicazione autorizzata su Cloudflare Pages e la verifica dell’indirizzo HTTPS.

## Prima di iniziare

**Privacy e trasferimento.** Usa l’origine dedicata a ChartHub. Le anteprime, la vecchia origine e il sito di produzione hanno archivi separati. Prima di cambiare URL esporta i dati dalla vecchia installazione. Non rimuoverla finché non hai verificato il ripristino. [Guida alla pubblicazione](Rilascio-MVP.md#cloudflare-pages).

- Usa Safari aggiornato in una scheda normale. Verifica che ci sia spazio libero e che Safari possa conservare i dati dei siti.
- Usa l’indirizzo comunicato da chi pubblica ChartHub. Apri la radice HTTPS di produzione `https://<nome-progetto>.pages.dev/` sostituendo il nome assegnato da Cloudflare. Evita le anteprime e non aggiungere il nome del repository al percorso. La pagina del codice su github.com e il file HTML aperto da File non installano la PWA.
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

1. Prima di inserire nuove operazioni verifica se il portafoglio è già presente. Per trasferirlo, esporta prima eventuali dati della destinazione. Usa **Impostazioni → Dati e backup → Importa backup** nell’app installata. Seleziona un tuo JSON, verifica l’anteprima e scegli **Unisci** oppure **Sostituisci** solo se vuoi rimpiazzare l’intero archivio locale. Controlla strumenti, quantità e disegni dopo la riapertura. Per lo scambio automatico facoltativo segui la [guida Supabase](Supabase.md). Collega separatamente Safari e l’app Home se hanno archivi distinti.
2. In **Grafico** visita gli intervalli da conservare. Attendi per ciascuno prezzo e orario di ricezione. **Live** richiede aggiornamenti WebSocket. La disponibilità offline dell’app non garantisce il collegamento al mercato.
3. Per lo storico esteso usa il solo CSV giornaliero estratto da un [archivio Kraken autorizzato](https://support.kraken.com/articles/360047124832-downloadable-historical-ohlcvt-open-high-low-close-volume-trades-data). Lo ZIP completo può richiedere molto spazio. Puoi estrarre il CSV su computer e trasferirlo in File. Se usi File sul dispositivo, tocca lo ZIP per decomprimerlo e individua il file esatto. In **Impostazioni → Storico BTC/USD → Scegli CSV** seleziona `XBTUSD_1440.csv`, controlla l’anteprima e premi **Unisci storico**. Attendi il riepilogo. In **1D** o **1M** usa **Carica precedenti** per aggiungere periodi più vecchi e scorri verso il passato. I periodi mancanti non vengono inventati.
4. In modalità navigazione prova a trascinare con un dito e a ingrandire con due. Per trend, rettangoli, Fibonacci e misure trascina tra le due ancore. Esci dallo strumento prima del pinch. **Reset** ripristina la finestra recente.
5. Chiudi l’app, disattiva sia la rete cellulare sia il Wi-Fi, poi riapri dall’icona. Controlla **Offline**, l’ultimo dato salvato con orario oppure l’indicazione di dati assenti. Verifica i disegni, il portafoglio e l’eventuale storico locale. Riattiva la rete, torna in primo piano e controlla che l’orario riprenda ad avanzare senza duplicare la candela.

## Collaudo delle gesture e dei riferimenti ETP

Prove da completare su iPhone e iPad fisici, in Safari e nell’app avviata dalla Home, su una build di prova HTTPS. Usa un profilo di test e dati fittizi. Ripeti in verticale e in orizzontale, anche dopo aver mandato l’app in background.

1. Registra un acquisto ETP in euro con data passata. Verifica Kraken e BCE, data del cambio nel fine settimana, fuso Roma/UTC, tastiera decimale e campi modificabili. Inserisci il prezzo per quota. Confronta PMC effettivo, stima BTC e posizione del BUY. Svuota un riferimento e salva. Riapri, completa quello mancante e controlla che il valore manuale rimanga invariato. Ripeti offline con cache, con il CSV importato e con una data fuori copertura. Esporta e ripristina un backup nel profilo di prova.
2. Trascina un dito sull’asse prezzi in entrambe le direzioni, in scala lineare e logaritmica. Controlla che l’asse temporale resti fermo e che **Reset** ripristini l’autoscala. Prova pan e pinch nell’area delle candele.
3. Con zoom, pan e disegni attivi entra in **Schermo intero**. Verifica che le barre rispettino notch e indicatore Home, anche durante la rotazione e in Split View su iPad. Cambia orientamento e torna alla vista iniziale con il pulsante di uscita. Confronta intervallo visibile, scala, ancore e stato del riepilogo. Dove Safari non offre la modalità nativa verifica l’occupazione dell’area disponibile.
4. Per trend, rettangolo, Fibonacci e misura premi, trascina e rilascia. Verifica anteprima, stile scelto in Impostazioni, salvataggio singolo e annullamento col secondo dito. Posiziona un livello con un tocco. Solo la nota deve chiedere subito il testo. Prova **Seleziona**, chiusura dell’editor, spostamento delle maniglie e annulla/ripristina.
5. Senza strumenti attivi tieni premuto sulle candele. Controlla entrambe le linee del mirino, prezzo e data/ora durante il movimento, scomparsa al rilascio, assenza di menu di sistema e disegni aggiunti. Verifica di nuovo pan e pinch. Ripeti con interruzione del gesto durante sospensione e rotazione.

## Recuperare la password su iPhone e iPad

Se i link di Mail si aprono in Safari, avvia **Recupera password** da Safari e apri il link ricevuto nello stesso profilo. Safari e l’app Home possono usare archivi separati. Se manca la richiesta locale, richiedi un nuovo link dalla pagina aperta in Safari. Dopo la conferma torna nell’app Home e accedi con la nuova password. [Procedura e limiti del recupero PKCE](Supabase.md#recupero-con-link-standard).

## Aggiornamenti e problemi

- In **Impostazioni → App e uso offline** usa **Controlla aggiornamenti** con la rete attiva. Se l’aggiornamento è pronto, termina le modifiche, esporta un backup, chiudi le altre schede e scegli **Aggiorna e riapri**. In alternativa chiudi tutte le finestre e riapri dalla Home.
- Se si apre una scheda Safari, controlla l’opzione **Apri come app web** e il percorso HTTPS. Se compare un errore 404 verifica che la pubblicazione sia avvenuta e che l’URL sia quello stabile di produzione alla radice `/`.
- Se mancano le quotazioni ma l’app si apre, verifica la rete, usa **Riprova** e confronta stato e orario. L’archivio CSV non abilita **Live**. Se manca lo storico dopo l’installazione, importa di nuovo il CSV nella nuova istanza.
- Se lo spazio è insufficiente, salva il backup prima di liberare spazio. **Rimuovi storico** riguarda il CSV locale. Cancellare i dati del sito, rimuovere l’app o cambiare origine può far perdere l’intero archivio. Mantieni backup periodici esterni e conserva gli eseguiti originali.
