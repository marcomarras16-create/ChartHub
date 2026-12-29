# ChartHub · MVP per Cloudflare Pages Free

Grafico personale BTC/USD spot da Kraken. La build non contiene serie dimostrative. Le annotazioni e il portafoglio BTC/ETP restano locali per impostazione predefinita. Il simulatore permette di valutare un acquisto ipotetico senza registrare ordini o creare account.

**Rilascio su origine dedicata** · [Collegamento GitHub, configurazione e verifica](docs/Rilascio-MVP.md#cloudflare-pages) · [Installazione su iPhone e iPad](docs/Installazione-iPhone-iPad.md).

Cloudflare Pages serve solo `dist/` alla radice del progetto HTTPS. Usare `npm ci && npm run build:pages` con Node 24 e `SKIP_DEPENDENCY_INSTALL=1` su Pages. Nessun workflow GitHub Actions. **Save and Deploy** avvia la prima pubblicazione. Disabilitare i deploy automatici di produzione e anteprima come indicato nella guida.

Kraken rimane il provider per scelta consapevole del proprietario. **L’autorizzazione formale all’uso dei dati non è stata verificata.** La build non distribuisce archivi. Un cambio di origine richiede esportazione e importazione manuale del backup.

## Account e sincronizzazione facoltativa

[Configurazione manuale Supabase Free e Cloudflare Pages, quote, sicurezza e collaudo](docs/Supabase.md) · [Schermate simulate](docs/screenshots/sync/)

La build senza configurazione funziona in locale. Per collegare i dispositivi, esportare un backup da ciascuno, poi aprire **Impostazioni → Account e sincronizzazione**. Usare l’account personale creato dal proprietario, controllare l’anteprima e confermare il primo caricamento o l’unione. Prima della conferma il portafoglio rimane sul dispositivo. **Esci** sospende lo scambio. I dati restano disponibili offline, leggibili nel profilo e vincolati allo stesso account per le sincronizzazioni successive.

**Recupera password** usa il link standard di Supabase Free con [PKCE e pagina di ritorno dedicata](docs/Supabase.md#recupero-con-link-standard). Nessun template personalizzato o SMTP esterno. Aprire il link nello stesso profilo che ha avviato la richiesta. La pagina mantiene la sessione di recupero in memoria e lascia ferma la sincronizzazione.

La versione 3 di IndexedDB conserva i dati della PR 9, accorpa le scritture in una coda persistente e usa una revisione per proprietario in PostgreSQL. Il client confronta i singoli record con la base comune, segnala conflitti e possibili doppioni e convalida il registro prima di applicarlo. I valori derivati si ricalcolano in locale. Lo scambio avviene dopo le modifiche, alla riapertura, al ritorno della rete e ogni 20 secondi in primo piano. Le cancellazioni sono propagate. I backup JSON restano necessari. Una versione precedente che richiede IndexedDB v2 non può aprire il database v3.

## Avvio locale

Dalla radice del progetto con Node.js 24 (`nvm use` se disponibile) e npm:

```sh
npm ci
npm run dev
```

Aprire l'indirizzo indicato da Vite. Il grafico usa i due endpoint pubblici Kraken. Per gli ETP in euro l’app consulta anche i cambi BCE tramite DataHub e jsDelivr. Nessuna chiave. Il routing con hash e i percorsi relativi supportano la ricarica in sottocartella.

## Uso del grafico

- Selezionare 1m, 5m, 15m, 30m, 1h, 4h, 1D, 1W o 1M. Su schermi piccoli il selettore a destra apre l'elenco completo. In Impostazioni scegliere da uno a cinque intervalli rapidi e il fuso (Europa/Roma o UTC).
- Trascinare per scorrere, usare la rotella o due dita per lo zoom, passare il mouse o tenere premuto per ispezionare data e OHLC. A e C indicano apertura e chiusura. La variazione in alto è rispetto all'apertura della candela più recente nell'intervallo scelto.
- Volume (BTC), griglia e scala logaritmica sono indipendenti. Reset ripristina la finestra più recente e l'autoscala. Intervallo, stato del riepilogo e opzioni di visualizzazione sono salvati in IndexedDB insieme alle altre preferenze.

- Trascinare l’asse prezzi verso l’alto per dilatare e verso il basso per comprimere il grafico, con dito o mouse. Funziona in scala lineare e logaritmica. **Reset** ripristina autoscala e intervallo temporale iniziale.
- Nell’area delle candele trascinare per scorrere o allargare due dita per lo zoom orizzontale. A dito fermo una pressione prolungata mostra il mirino con prezzo, data e ora nel fuso scelto. Spostare il dito per leggerli, rilasciare per nascondere il mirino. Il mirino non salva disegni.
- **Schermo intero** nella barra sotto il grafico nasconde navigazione e riepilogo. Dove la Fullscreen API manca o viene rifiutata, la vista occupa l’area disponibile nel browser. Intervalli e disegni restano accessibili. Usare **Esci da schermo intero** per tornare alla vista precedente. La scelta vale per la sessione sul grafico.

## Impostazioni

- **Scuro**, **Chiaro** e **Sistema** si applicano anche all’area del grafico. Sistema segue le variazioni di tema del dispositivo. Per impostazione iniziale l’app usa Scuro.
- Scegliere scala, fuso e da uno a cinque intervalli rapidi. Griglia, volume, PMC attuale, simulazione, marcatori, riepilogo portafoglio e disegni hanno comandi indipendenti.
- In **Stile predefinito** scegliere lo strumento, modificare colore ed eventuali opzioni di tratto, opacità, livelli o etichetta e premere **Salva stile**. Il livello orizzontale può mostrare il prezzo sull’asse. **Ripristina stile** carica i valori di partenza nell’anteprima. Salvare per applicarli ai prossimi disegni. L’editor del singolo oggetto consente anche di salvarne lo stile come predefinito.

## Backup e ripristino

**Impostazioni → Dati e backup → Esporta backup** scarica un JSON in chiaro. Contiene dati personali. Conservarlo in un luogo sicuro fuori dal browser. Il file include strumenti, operazioni e saldi iniziali, quotazioni manuali, disegni, stili e preferenze. Restano esclusi le cache Kraken e BCE, il CSV storico, gli scenari temporanei, la cronologia annulla/ripristina e la copia preventiva. Su un dispositivo collegato, anche le modifiche di un ripristino si propagano agli altri dispositivi.

1. Scegliere **Importa backup** e selezionare un file locale attendibile. Sono accettati JSON UTF-8 fino a 10 MiB con `schemaVersion: 1` e data UTC. L’app convalida i tipi e le proprietà con Zod, verifica ID, collegamenti, stili e decimali, quindi ricalcola l’intero storico per intercettare anche vendite impossibili. Gli ID ripetuti nel file lo rendono invalido.
2. Confrontare le colonne **Ora**, **File** e **Dopo**. **Unisci** mantiene preferenze e stili predefiniti locali e importa le voci nuove. Identifica gli oggetti per ID e le quotazioni per strumento. Ignora duplicati già presenti e blocca conflitti tra dati diversi con lo stesso ID. Alle nuove operazioni assegna sequenze libere in ordine di origine. A parità di orario le voci locali precedono quelle importate. Operazioni con ID diversi restano distinte.
3. **Sostituisci** rimpiazza anche le preferenze ed elimina i dati assenti dal file. Con **Annulla** si esce senza scritture. Per procedere premere la conferma della modalità scelta. Dopo il successo l’app si ricarica. Ricaricare anche le altre schede.
4. **Recupera copia preventiva** riapre in anteprima lo stato locale precedente all’ultima importazione. Scegliere **Sostituisci** e confermare per ripristinarlo integralmente. È conservata una sola copia locale, aggiornata a ciascuna importazione riuscita. Cancellare i dati del sito elimina anche questa copia.

Una transazione IndexedDB confronta le tre revisioni lette in anteprima e salva insieme la copia preventiva, il portafoglio, le annotazioni e le preferenze. Un conflitto fra schede, un errore o spazio insufficiente annullano l’intera operazione. La validazione controlla struttura e coerenza contabile. Non autentica il mittente né rileva una modifica plausibile dei valori.

### Aggiornamento dalla PR 5

Alla prima apertura chiudere eventuali schede della vecchia versione. Dalla versione 2, `charthub-ledger` conserva il portafoglio e importa una volta il documento BTC/USD da `charthub-drawings` e le impostazioni da `charthub-chart-v1` in localStorage. La migrazione conserva gli originali, impedisce nuove scritture della versione 1 e non rilegge gli originali dopo una sostituzione. Evitare di alternare le versioni sulla stessa origine. Esportare un file appena possibile.

## Portafoglio e operazioni

- **BTC diretto** ha due registri separati, USD ed EUR. **Nuovo ETP** (il pulsante + su schermi stretti) crea un titolo in EUR o USD con nome e ISIN/ticker facoltativo. Selezionare lo strumento nell'elenco. La matita modifica il titolo. Valuta ed eliminazione sono bloccate finché esistono operazioni o una quotazione.
- Per una posizione preesistente usare **Saldo iniziale** con data, quantità e costo residuo totale già comprensivo di commissioni. È una voce distinta, unica e precedente agli altri movimenti dello strumento. Non genera un BUY.
- Con **Acquisto** o **Vendita** inserire l'eseguito nella valuta dello strumento. Convertire prima eventuali commissioni in un'altra valuta. Inserire quantità e prezzi con massimo 8 decimali, punto o virgola, senza separatori delle migliaia. Controllare lordo, commissioni e netto prima di confermare. Si possono registrare riferimenti BTC/USD, cambio storico USD per EUR e note.
- Nel riepilogo del **Grafico**, **Dal grafico** permette di toccare una candela all'altezza desiderata. L'apertura della barra dà l'istante iniziale. Per gli ETP il riferimento storico ha la precedenza. **Usa punto selezionato** consente di scegliere il prezzo indicativo toccato, da verificare per il PMC. La chiusura è mostrata a parte e il prezzo eseguito va sempre inserito. I pulsanti Acquisto e Vendita consentono anche la registrazione manuale a mercato irraggiungibile.
- I triangoli BUY e SELL seguono istante UTC e riferimento BTC/USD di ogni movimento, anche dopo zoom o cambio di intervallo. Per BTC in USD, in assenza di riferimento esplicito, vale il prezzo eseguito. Per gli altri strumenti, senza riferimento non appare il marcatore. Toccare il marcatore per modificare l’operazione associata. Le voci fuori campo restano in cronologia. In caso di affollamento si dà priorità alle frecce e si omettono le etichette senza spazio.
- **Operazioni** mostra la cronologia dello strumento selezionato. Filtrare per lato, toccare **Data** per invertire l'ordine o aprire una riga per modificare o eliminare con conferma. La data segue Roma o UTC secondo le impostazioni. Per un'ora ambigua al ritorno all'ora solare usare UTC.
- La valutazione BTC in USD usa l'ultimo dato Kraken con stato e orario. Per ETP e BTC in EUR salvare una **Quotazione manuale** con data e ora. Si conserva l'ultimo prezzo inserito, aggiornabile o eliminabile. In mancanza di prezzo, valore e P/L non realizzato restano indisponibili.

### Riferimenti automatici ETP

- Imposta la data e l’ora nel fuso dell’app. L’editor propone BTC/USD e, per titoli in euro, USD per EUR. Controlla la fonte e l’approssimazione ≈. Puoi correggere o svuotare ciascun campo, anche mentre la richiesta è in corso. Cambiando data si aggiornano i riferimenti automatici. Il prezzo eseguito per quota e la quotazione corrente del titolo restano manuali.
- Per completare una voce già salvata aprila in **Operazioni**, premi **Completa riferimenti mancanti** e controlla i campi prima di **Conferma modifiche**. I riferimenti presenti vengono conservati. **Annulla** scarta la bozza. In assenza di dati puoi salvare la voce incompleta. Il PMC equivalente si aggiorna con i riferimenti degli acquisti e dell’eventuale saldo iniziale. I marcatori seguono il prezzo BTC e l’ora di BUY e SELL.
- **BTC/USD.** Il browser cerca la barra contenente l’istante, da 1m a 1W, nel feed, negli snapshot e nel CSV giornaliero anche fuori dalle pagine caricate. Se serve, richiede a Kraken un solo snapshot REST aggiuntivo, alla risoluzione più fine compatibile con le 720 barre. In assenza di copertura mantiene il campo vuoto. Sceglie fra apertura e chiusura definitiva più vicine, indicando in UTC il primo o l’ultimo secondo dell’intervallo come orario approssimativo. Una barra aperta offre solo l’apertura. Una stima settimanale può distare giorni dall’eseguito. Per maggior precisione importa lo storico giornaliero o inserisci un valore verificato.
- **Cambio.** La data di riferimento segue il calendario BCE di Francoforte. Si usa il tasso giornaliero di quella data oppure l’ultimo precedente disponibile entro sette giorni, indicato come tale. La fonte pubblica la data senza un orario di negoziazione. Festività, ritardi della fonte e cache possono incidere sul risultato. Il cambio ha finalità informative. Nessun ripiego sul tasso odierno per un’operazione passata.
- **Fonte e licenza.** Source: ECB statistics. [Tassi di riferimento BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) dalla [raccolta DataHub Euro Exchange Rates](https://github.com/datasets/euro-exchange-rates#source-and-licence) sotto [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Le [condizioni dichiarate dal distributore](https://github.com/datasets/euro-exchange-rates/blob/main/datapackage.json) consentono il riuso gratuito con indicazione della fonte e dati invariati. ChartHub estrae solo data e USD e conserva le cifre pubblicate. [jsDelivr](https://github.com/jsdelivr/jsdelivr) serve il [CSV pubblico](https://cdn.jsdelivr.net/gh/datasets/euro-exchange-rates@main/data/daily.csv) senza chiave. Il download è comune a tutte le date. I fornitori vedono le richieste pubbliche con IP e origine. Quantità, date delle operazioni, note e identificativi restano locali.
- **Offline e backup.** La cache BCE separata in IndexedDB (`charthub-fx`) si può riutilizzare offline. Per giorni successivi alla copertura, il refresh è richiesto dopo sei ore, quando si riapre o modifica la bozza con rete disponibile. Il backup v1 include i valori confermati e la loro provenienza. Questa versione legge anche i backup precedenti. Le vecchie versioni con validazione stretta possono rifiutare i nuovi campi.

### Calcoli e salvataggio

Il costo medio ponderato mobile è contabile, senza finalità fiscali. Ogni acquisto aumenta il costo di quantità × prezzo più commissioni. Ogni vendita scarica il costo medio precedente per le unità cedute. Il ricavo al netto delle commissioni meno il costo scaricato incrementa il P/L realizzato. La chiusura azzera esattamente il capitale residuo. Il rendimento residuo rapporta il P/L non realizzato al capitale residuo. Per BTC in EUR il PMC storico in USD richiede i cambi degli acquisti e dell'eventuale saldo ancora in carico.

I valori immessi restano stringhe decimali. Il replay con decimal.js (80 cifre significative) ordina per istante UTC e sequenza stabile e arrotonda a fini di visualizzazione. Anche una correzione retroattiva viene rifiutata se causerebbe una vendita allo scoperto in qualsiasi momento. Nessuna somma fra strumenti o valute differenti.

IndexedDB `charthub-ledger`, versione 3, memorizza strumenti, operazioni e quotazioni con controllo di revisione. Se un'altra scheda ha scritto nel frattempo, ricaricare prima di ripetere la modifica. I dati restano nel browser su questa origine, inclusa la porta. Eliminare i dati del sito o disinstallare l'app può cancellarli. Conservare separatamente gli eseguiti.

## Simula acquisto

In **Portafoglio** selezionare lo strumento. Per un ETP il **PMC effettivo** è il costo medio della singola quota nella valuta del titolo. Il **PMC BTC equivalente** è una stima in USD che serve a confrontare il costo della posizione con il grafico BTC. Le unità sintetiche non rappresentano BTC posseduti. La stima non determina il prezzo dell'ETP, il suo rendimento o il futuro costo per quota.

- Per ogni acquisto ETP si aggiungono a S il costo comprensivo di commissioni convertito in USD al cambio storico e a U lo stesso costo diviso per il riferimento BTC/USD di quell'acquisto. Per un saldo iniziale si usa il costo attribuito. La vendita di q quote su Q moltiplica entrambi per `(Q − q) / Q`. Il PMC equivalente vale `S / U`. Una chiusura totale azzera anche eventuali lacune precedenti.
- Se il risultato è **Incompleto**, aprire la voce in **Operazioni** per integrare i dati. Un prezzo selezionato sul grafico richiede verifica esplicita o inserimento manuale. Se mancano soltanto cambi ETP, si può scegliere un unico cambio simulato per tutta la posizione e per l'acquisto. In tale ipotesi il cambio si semplifica nel rapporto. Il riepilogo storico resta incompleto.
- Per BTC diretto si usano costo storico in USD e quantità residua effettiva. Per il registro BTC in EUR sono indispensabili i cambi storici.
- Inserire importo e commissione separatamente nella valuta dello strumento e il prezzo obiettivo in USD. Per una posizione in EUR con storico completo, lasciare vuoto il cambio per mantenere il tasso medio di carico (costo USD residuo diviso per costo EUR residuo), oppure inserire USD per EUR per il solo acquisto futuro. Indicando con A l'importo più la commissione in USD e B il prezzo obiettivo, il nuovo PMC vale `(S + A) / (U + A / B)`. La variazione è `(nuovo PMC / PMC attuale − 1) × 100`. A posizione vuota un primo acquisto positivo mostra B senza percentuale.
- **Mostra sul grafico** attiva la linea turchese tratteggiata dello scenario. La linea arancione tratteggiata indica il PMC corrente dello strumento selezionato. In **Impostazioni** si controllano separatamente PMC attuale, simulazione e marcatori BUY/SELL. Con scala manuale usare **Reset** per tornare all'autoscala.
- **Azzera** cancella campi e linea ipotetica. Lo scenario rimane in memoria tra le sezioni, si perde al cambio di strumento o al ricaricamento e non scrive nel portafoglio. Le preferenze di visibilità restano locali.

## Disegni sul grafico BTC/USD

La modalità iniziale lascia al grafico lo scorrimento, il pinch e il crosshair. Scegliere uno strumento attiva il disegno. Premere nell’area delle candele, trascinare il dito o il mouse controllando l’anteprima e rilasciare per salvare con lo stile predefinito. Livello e Nota richiedono un solo tocco. Solo la nota apre subito l’editor. Usare **Annulla** o **Esc** per uscire prima del salvataggio. Un secondo dito durante il gesto annulla quel gesto. Per tornare allo zoom, uscire dallo strumento.

| Strumento | Come si usa |
|---|---|
| Livello | Un tocco per il prezzo, modificabile in USD. Preset verde e rosso, colore libero, spessore 1/2/3 px e linea continua, tratteggiata o puntinata. Di serie si vede il prezzo sull’asse, senza etichetta sul grafico. |
| Trend | Trascinare da A a B. Le due ancore sono indipendenti. Il segmento si può estendere oltre B. |
| Nota | Toccare un punto e scrivere testo semplice. Le note lunghe si leggono per intero in **Elenco**. |
| Altro → Rettangolo | Trascinare tra due angoli opposti con orari e prezzi diversi. Impostare bordo, colore e opacità del riempimento da 0 a 100%. |
| Altro → Fibonacci | Trascinare da A a B. Ogni livello si misura da B verso A con `B + (A − B) × percentuale / 100`. Selezionare fra 0, 23,6, 38,2, 50, 61,8, 78,6 e 100%. **Inverti A e B** inverte la direzione. In scala logaritmica ciascun prezzo viene proiettato separatamente. Se lo spazio è ridotto, le etichette ravvicinate vengono omesse. L’editor elenca i prezzi di tutti i livelli. |
| Misura | Trascinare da A a B. Il riquadro mostra B − A in USD, la variazione percentuale rispetto ad A e il tempo effettivo trascorso fra i due istanti. |

- **Seleziona** e un tocco su un oggetto sbloccato aprono le impostazioni. Chiudere con la X per vedere le maniglie, bloccare o eliminare. Trascinare il corpo per spostarlo o una maniglia per riposizionare una singola ancora. Lo spostamento viene salvato al rilascio. **Fine** riattiva la navigazione.
- **Elenco** permette di modificare anche gli oggetti fuori campo o con mercato indisponibile, nasconderli singolarmente o tutti insieme e sbloccarli. Lo stile predefinito è facoltativo e vale solo per i nuovi oggetti dello stesso tipo.
- Le due frecce annullano e ripristinano l'ultima modifica, anche una cancellazione. Da tastiera usare Ctrl/Cmd+Z e Ctrl/Cmd+Shift+Z. La cronologia resta in memoria durante la sessione. Riaprendo l’app si recupera l’ultimo stato salvato.
- Il tocco iniziale viene allineato al tempo della barra più vicina sulla scala. L’editor accetta orari UTC e mostra anche l’ora di Roma se selezionata. I prezzi si immettono senza separatori delle migliaia, con punto o virgola decimale. Le percentuali usano aritmetica decimale e la durata usa gli istanti UTC, indipendentemente da ora legale e lacune nel mercato.

### Persistenza e coordinate

Lo store `annotations` di `charthub-ledger` è separato dalla cache Kraken. La transazione verifica la revisione dei dati per evitare di sovrascrivere modifiche fatte in un'altra scheda. In caso di conflitto ricaricare la scheda prima di riprovare. Le annotazioni sono legate al browser, profilo e origine, inclusa la porta. Eliminare i dati del sito può cancellarle definitivamente.

Le ancore memorizzano prezzi USD decimali e istanti UTC ISO, senza pixel o indici di candela. La primitiva di Lightweight Charts aggiorna proiezione SVG e prezzi sull'asse dopo cambi di viewport, scala e intervallo. Gli istanti fra le barre sono proiettati fra gli indici corrispondenti. I dati fuori finestra restano salvati e non vengono spostati sull'ultima candela disponibile.

## Estendere BTC/USD in 1D e 1M

1. Consulta le [condizioni Kraken](https://www.kraken.com/legal) e la [pagina ufficiale degli archivi OHLCVT](https://support.kraken.com/articles/360047124832-downloadable-historical-ohlcvt-open-high-low-close-volume-trades-data). Usa solo dati di cui hai verificato origine e diritti di utilizzo. Estrai dallo ZIP il membro giornaliero spot USD `XBTUSD_1440.csv` o `BTCUSD_1440.csv`. Il browser non scarica lo ZIP completo.
2. In **Impostazioni → Storico BTC/USD → Scegli CSV** seleziona il file estratto. Verifica estremi UTC, conteggi, duplicati e lacune. **Unisci storico** aggiorna le date comuni e conserva le altre. Importa prima il file completo, poi eventuali aggiornamenti trimestrali in ordine. Un CSV privo di firma non autentica la coppia. Non rinominare file di altri mercati.
3. In **Grafico** scegli **1D** o **1M**. Il grafico legge i tre anni di archivio più recenti disponibili. **Carica precedenti** aggiunge fino a tre anni per volta. Trascina verso destra per vedere il passato. La didascalia indica la copertura caricata e i giorni mancanti tra gli estremi. In 1M mostra le date di apertura dei mesi aggregati. L’asse comprime gli intervalli privi di dati. **Reset** torna alla parte più recente.
4. **Rimuovi storico** con conferma svuota solo il CSV locale. Conserva gli originali fuori dal browser. Le altre schede già aperte devono essere ricaricate. La cache recente, le annotazioni, il ledger e i backup restano indipendenti.

La distribuzione contiene **zero quotazioni**. La prova locale su una copia pubblica attribuita a Kraken ha letto **4.731 giorni** dal 06/10/2013 al 30/09/2026, con **12 giorni mancanti** e **150 mesi completi**. La copertura effettiva dipende dai file importati e dal feed disponibile. Senza CSV valgono i limiti REST. Gli altri intervalli, compreso 1W, usano le barre native Kraken. [Dettagli della prova e limiti](docs/Rilascio-MVP.md) · [Schermate con dati simulati](docs/screenshots/history/).

## Provenienza e limiti

[OHLC REST](https://docs.kraken.com/api/docs/rest-api/get-ohlc-data/) per XBTUSD e [WebSocket v2 OHLC](https://docs.kraken.com/api/docs/websocket-v2/ohlc/) per BTC/USD. Il prezzo è l'ultima chiusura disponibile, aggiornata sugli scambi. L'ora di ricezione è quella del dispositivo. L'orario sulla candela indica invece l'inizio dell'intervallo. I dati sono ordinati e deduplicati per secondo UTC di apertura. Gli aggiornamenti sostituiscono il volume cumulativo della barra aperta.

ChartHub conserva le ultime **720 barre** per intervallo, inclusa quella in formazione. Kraken può restituire un numero diverso di righe. Nella verifica reale ne sono arrivate 721 per il giornaliero e 691 per il settimanale. A 1m sono al massimo circa 12 ore, a 1D circa due anni. Non è possibile recuperare arbitrariamente il passato tramite paginazione. La didascalia riporta conteggio, prima data disponibile e possibili lacune. Nessuna interpolazione. Per 1M si aggregano i giorni UTC di ogni mese di calendario. Un mese storico troncato o con giorni mancanti viene escluso. Il mese corrente è parziale e richiede tutti i giorni dal primo a quello di ricezione, inclusa la giornata aperta.

La cache recente IndexedDB `charthub-market` conserva uno snapshot per intervallo, massimo 720 barre ciascuno, con orari ISO UTC. 1M condivide i giorni di 1D. La cache è separata dai dati utente e può essere cancellata dal browser. Senza rete l’app mostra il dato salvato con orario, stato Offline e avviso di mancato aggiornamento, oppure segnala l’assenza di dati per l’intervallo.

Solo un aggiornamento WebSocket dell'intervallo corrente abilita **Live**. In riconnessione si usa REST ogni 30 secondi, con attese crescenti dopo errori (10–120 s). Il socket ritenta dopo 5–60 s. La pagina nascosta sospende l'attività. Ritorno in primo piano e ripristino della rete avviano una nuova sincronizzazione. Se la cache è inaccessibile, l'app può continuare in memoria.

L’archivio CSV usa `charthub-kraken-archive`, distinto dagli snapshot recenti. Grafico e ricerca dei riferimenti ETP consultano entrambe le fonti. Per le date sovrapposte prevale lo snapshot Kraken, salvo una barra salvata ancora aperta e già chiusa nel CSV. Una quotazione importata da sola non imposta il prezzo in testata, lo stato Live o il valore del portafoglio.

## Installazione e uso offline

La build di produzione usa un service worker su HTTPS o localhost. Per provarlo eseguire `npm run build` e `npm run preview`. La modalità di sviluppo lo esclude. Aprire l’app online e attendere **App pronta per l’uso offline** in Impostazioni. Visitare gli intervalli da conservare. Su iPhone/iPad in Safari scegliere **Condividi → Aggiungi alla schermata Home**. Nei browser che lo consentono usare **Installa app**. Aprire anche la versione installata online e verificare la disponibilità dei dati sul dispositivo prima di scollegarsi.

La cache della versione contiene solo i file statici della build, inclusa la sezione Impostazioni. App, quotazioni e dati personali hanno archivi separati. Un avviso segnala una nuova versione. Salvare le modifiche, chiudere le altre schede e scegliere **Aggiorna e riapri**, oppure chiudere tutte le finestre e riaprire. L’attivazione rimuove solo le vecchie cache dell’app nello stesso percorso. Browser, profili e installazioni possono usare spazi di archiviazione separati. Usare il backup per trasferire dati tra origini o dispositivi.

## Controlli locali

```sh
npm run build:pages
node --test scripts/*.test.mjs
npm run smoke
```

- `SYNC_SCREENSHOTS=1 npm run smoke -- sync.spec.ts recovery.spec.ts` rigenera le schermate della sincronizzazione. I test usano due browser isolati e API simulate. `node --test scripts/rls.test.mjs` applica la migrazione SQL a PostgreSQL effimero con PGlite e verifica le policy con due identità e il ruolo anonimo. Rimane il collaudo end-to-end con Auth e Data API reali.
- `GESTURE_SCREENSHOTS=1 npm run smoke -- chartGestures.spec references.spec` rigenera le [prove di schermo intero, mirino e riferimenti ETP](docs/screenshots/gestures/) in Chromium su desktop, smartphone e tablet emulati. [Prove da eseguire su dispositivi Apple](docs/Installazione-iPhone-iPad.md#collaudo-delle-gesture-e-dei-riferimenti-etp).
- `HISTORY_SCREENSHOTS=1 npm run smoke -- history.spec` rigenera le quattro schermate della PR 7 su shell POSIX.
- `verify` esegue lint, TypeScript strict, Vitest senza rete e build. Gli script singoli sono `lint`, `typecheck`, `test`, `build`.
- `smoke` usa la build in dist e avvia la preview alla radice `/` (porta 4173 libera). Usa /usr/bin/chromium se disponibile, altrimenti installare con `npx playwright install chromium`. Playwright intercetta REST, cambi BCE e WebSocket con fixture locali. Copre navigazione e reload, otto viewport, zoom, pan, crosshair, reset, preferenze, cambio intervallo, riconnessione ed errori.
- `SCREENSHOTS=1 npm run smoke` su shell POSIX rigenera le [catture dei test](docs/screenshots/market/) a 390, 1024 e 1440 px, contrassegnate come simulate. [La prova di connessione](docs/screenshots/market/390-Connessione.png) è separata e usa gli endpoint reali.
- Per una verifica indipendente avviare `npm run preview` dopo la build, senza Playwright, e aprire la scheda Rete. Verificare che il browser possa leggere la risposta di `https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=1440`, che `wss://ws.kraken.com/v2` accetti la sottoscrizione OHLC e che un aggiornamento coincida con prezzo e orario a video. Cambiare intervallo, togliere la rete e ripristinarla, verificando che la candela corrente non si duplichi. Ripetere su Safari iPhone e iPad in entrambi gli orientamenti, anche dopo sospensione.

[Verifica reale Kraken del 28/12/2026](docs/Rilascio-MVP.md#prova-reale-kraken) · In Chromium da HTTPS locale, REST e CORS hanno funzionato e il WebSocket v2 ha aggiornato il prezzo BTC/USD. Verificati anche il ritorno online e la riconnessione dopo la chiusura del solo socket. Le variazioni stimate di banda e latenza non fanno più ripartire il feed. Ripetere la verifica da Safari e dall’origine pubblica dopo l’autorizzazione al rilascio. Restano da confermare le condizioni d’uso dei dati Kraken per la destinazione prevista.

### Verifica manuale Drawing

1. Creare un livello verde a 65000 e uno rosso a 80000. Verificare che non ci siano testi automatici. Se un livello non rientra nella scala, controllarlo in Elenco e adattare la scala del prezzo.
2. Creare un trend, muovere solo B e provare entrambe le frecce. Inserire una nota e una misura da 60000 a 66000 a distanza di 14 giorni UTC. Attesi +6000 USD, +10% e 14g.
3. Provare pan, zoom, rotazione, scala logaritmica, cambio intervallo e ricarica. Confrontare in Elenco gli stessi prezzi e orari. Su iPhone/iPad provare il pinch in navigazione e la selezione con un dito.

[Catture di grafico ed editor](docs/screenshots/drawing/) con dati simulati in Chromium. Per rigenerare solo queste immagini dopo la build usare `SCREENSHOTS=1 npm run smoke -- drawing`. Restano da verificare Safari e dispositivi Apple fisici, oltre alla connettività Kraken indicata sopra.

### Verifica Ledger

Eseguire `npm run verify` e poi `npm run smoke` per l'intera suite. Per rigenerare solo le [catture del Ledger](docs/screenshots/ledger/) con dati simulati usare `SCREENSHOTS=1 npm run smoke -- ledger` dopo la build.

1. Creare un ETP in EUR e acquistare 10 quote a 6 e 10 a 7. Vendere 5 a 8. Applicare €1 di commissione a ogni movimento. Attesi 15 quote, €99 di capitale residuo, PMC €6,60 e +€6 realizzati. Inserire una quotazione di €8 e verificare valore €120 e +€21 (+21,21%) non realizzati.
2. Provare una vendita di 16 quote, poi modificare una vendita portandola a 15 quote e provare a eliminare il primo acquisto. Il rifiuto deve conservare l'archivio. Ricaricare e verificare anche la separazione fra BTC ed ETP.
3. Da Grafico scegliere un punto, confrontare riferimento e chiusura, salvare e controllare il marcatore. Modificare la riga, poi eliminarla e verificare il grafico.
4. Su Safari iPhone scorrere fino ai pulsanti in Grafico e Portafoglio e verificare la distanza dalla navigazione. Su iPad aprire il modulo, dare il focus alla nota e scorrere con tastiera aperta. Cambiare più volte Acquisto/Vendita e verificare conferma e annullamento anche dopo rotazione. Playwright usa Chromium con touch e riduzione dell'altezza disponibile. Safari, la tastiera iOS e le aree sicure su dispositivi fisici restano da verificare.

## Attribuzioni

[TradingView Lightweight Charts™ Copyright (с) 2025 TradingView, Inc.](https://www.tradingview.com/) · [NOTICE v5.4.0](public/lightweight-charts-NOTICE.txt) · [Apache 2.0](public/lightweight-charts-LICENSE.txt). Logo e link di attribuzione restano visibili nel grafico. [Licenze React, React DOM, Scheduler, Lucide, decimal.js, idb, Zod e fancy-canvas](public/NOTICE.txt). [Specifica e roadmap](docs/ChartHub_Specifica_Tecnica.md).

### Verifica di Simula

Dopo `npm run verify`, eseguire `npm run smoke` per tutte le regressioni o `SIM_SCREENSHOTS=1 npm run smoke -- simulation` per rigenerare le [schermate del simulatore e del grafico](docs/screenshots/simulation/) con fixture locali in Chromium. I test touch coprono otto dimensioni dello schermo. Safari, tastiera e aree sicure su iPhone e iPad fisici restano da verificare.

1. In un archivio di prova creare un ETP in EUR e inserire un saldo di 1.000 quote, costo totale 9.400 €, riferimento BTC/USD 68.100 e cambio 1,12. Verificare PMC effettivo 9,40 € e stima 68.100 USD.
2. Inserire 3.000 € a 45.000 USD, lasciare invariato il cambio e non aggiungere commissioni. Il calcolo `(9400 + 3000) / (9400 / 68100 + 3000 / 45000)` restituisce **60.576,76 USD** (−11,05%). Con cambio futuro 1,20 e commissione 10 € si ottengono 60.205,35 USD.
3. Controllare le due linee e le preferenze indipendenti. Azzerare lo scenario e verificare che rimangano soltanto il PMC corrente e le operazioni reali. Il test confronta anche il contenuto di IndexedDB prima e dopo la simulazione.

### Verifica della rifinitura locale

Dopo la build, `LOCAL_SCREENSHOTS=1 npm run smoke -- backup.spec local.spec pwa.spec` rigenera le [catture della PR 6](docs/screenshots/local/) con dati di prova. Per l’intera suite usare `npm run verify` e poi `npm run smoke`.

- In un profilo di prova esportare dati con decimali, note, disegni e quotazioni. Riaprire il file, annullare, unire due volte, sostituire e recuperare la copia preventiva. Confrontare i record dopo la ricarica. I test simulano anche un errore di scrittura a metà transazione e un conflitto fra schede.
- Dopo il primo caricamento chiudere la scheda, disattivare la rete e riaprire. Controllare candele salvate, intervallo senza cache, annotazioni e backup. Il test di aggiornamento serve due revisioni in locale e controlla la conservazione dei dati e delle cache estranee.
- Verificare su Safari fisico l’installazione dalla schermata Home, gli aggiornamenti, la rotazione, le aree sicure, lo zoom e la tastiera. I test automatici si svolgono in Chromium con touch emulato e provider simulato.
