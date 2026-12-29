# Account personale e sincronizzazione facoltativa

ChartHub funziona senza account. Questa guida riguarda la configurazione manuale del proprietario, dopo la revisione. La PR non crea progetti, non modifica Cloudflare e non attiva la sincronizzazione sui dispositivi esistenti.

## Prima di collegare i dispositivi

1. Da ogni installazione e profilo, anche Safari e Home sullo stesso dispositivo, esportare separatamente il JSON da **Impostazioni → Dati e backup**. Conservarlo al sicuro. Contiene dati in chiaro. Verificare che l’anteprima di importazione lo legga, quindi annullare.
2. Scegliere il dispositivo con il registro più completo. Chiudere le altre schede durante il primo collegamento. Verificare nome e indirizzo delle applicazioni. Per il cloud è ammessa solo l’origine esatta `https://charthub.pages.dev`.
3. Usare un profilo del browser personale e un dispositivo protetto. L’accesso serve a sincronizzare. Il portafoglio locale è consultabile anche dopo **Esci** e offline. Un archivio collegato accetta un solo progetto e un solo ID utente. Per un’altra persona usare un profilo distinto. Non importare backup di altri account.
4. L’aggiornamento aggiunge gli store `sync` e `outbox` a IndexedDB `charthub-ledger` v3. Conserva gli store e i backup della v2. Le versioni precedenti che richiedono v2 non possono aprire v3. Per tornare alla modalità locale basta uscire. In caso di rollback software conservare l’installazione v3 e trasferire il JSON in un profilo separato compatibile. Evitare di cancellare i dati del sito.

## Configurazione manuale di Supabase Free

1. Nel Dashboard verificare **Billing → Free** e disponibilità di un progetto gratuito. Usare un’organizzazione Free e creare un progetto **dedicato esclusivamente a ChartHub**, in una regione appropriata. Se la quota è esaurita fermarsi. Non usare il database, le chiavi o gli utenti di FinHub. Conservare la password PostgreSQL in un gestore sicuro.
2. In **Authentication → Sign In / Providers** abilitare solo Email con password. Disattivare **Allow new users to sign up** e **Allow anonymous sign-ins**. Lasciare disabilitati gli altri metodi. Impostare una password robusta di almeno 12 caratteri. In **URL Configuration** impostare come Site URL l’origine di produzione, senza wildcard e senza alias di anteprima.
3. In **Authentication → Email Templates → Reset Password** usare un messaggio con il codice monouso. Ad esempio `Il tuo codice per reimpostare la password di ChartHub è {{ .Token }}. Se non hai richiesto la modifica, ignora questo messaggio.` Rimuovere il link di conferma. Scegliere una durata breve per l’OTP e verificare i limiti antiabuso. Il servizio email integrato invia solo a indirizzi autorizzati dell’organizzazione. Usare l’indirizzo personale del proprietario membro del team. Niente SMTP esterno richiesto per questa configurazione. Il servizio predefinito ha limiti stretti, senza garanzia di consegna.
4. In **Authentication → Users → Add user → Create new user** creare manualmente l’unico account personale con email verificata dal proprietario, password unica e conferma manuale dell’indirizzo. Evitare di condividere credenziali. Il client non ha registrazione. Il blocco effettivo delle registrazioni deve essere impostato sul server al punto 2.
5. In **SQL Editor**, dopo aver controllato il progetto selezionato, eseguire una sola volta [la migrazione versionata](../supabase/migrations/202612290001_chart_state.sql). Verificare in **Table Editor** che `public.chart_state` abbia RLS attiva e la policy `personal`. La Data API deve esporre lo schema public. Non abilitare Realtime, Storage, funzioni Edge, job o trigger esterni.
6. In **Project Settings → API Keys** copiare esclusivamente la **Publishable key** con prefisso `sb_publishable_` e in **Connect** l’URL del progetto. Entrambi sono pubblici. Non usare chiavi segrete o amministrative, password del database, connessioni PostgreSQL o token utente nella build.

## Variabili di Cloudflare Pages

Per un futuro rilascio manuale autorizzato, in **Workers & Pages → ChartHub → Settings → Variables and Secrets**, scegliere solo **Production**. Lasciare Preview senza entrambe le variabili. Non modificare la configurazione di deploy automatico disabilitata.

| Variabile di build | Valore |
|---|---|
| `CHARTHUB_SUPABASE_URL` | `https://<riferimento di 20 caratteri>.supabase.co` senza slash finale |
| `CHARTHUB_PUBLISHABLE_KEY` | La chiave pubblicabile dello stesso progetto |

- Conservare Node 24, output `dist` e comando `npm ci && npm run build:pages`. Una build locale da caricare manualmente richiede le stesse due variabili nella shell di build. Il caricamento diretto di una cartella già costruita non applica le variabili del dashboard. Non inserire valori nel repository.
- Senza variabili la build è locale. Una coppia incompleta o con formato errato blocca la build. Su Pages con variabili presenti serve `CF_PAGES_BRANCH=main`. Il browser rifiuta l’accesso al progetto da ogni altra origine. I test su loopback usano solo un indirizzo riservato `.invalid` intercettato da Playwright.
- Il controllo SHA-256 verifica prima tutti i byte della build generica. Solo dopo, `scripts/configure.mjs` inserisce la coppia validata in un meta tag, l’origine esatta nella CSP di `_headers` e un identificativo di configurazione nella versione del worker. Il secondo controllo `node scripts/check-pages.mjs --configured` verifica le sostituzioni esatte rispetto all’ambiente e ricontrolla gli stessi hash sul contenuto normalizzato. Non rigenerare il manifest per una configurazione specifica.
- La CSP limita le connessioni a origine propria, REST e WebSocket Kraken, jsDelivr e singolo endpoint HTTPS Supabase. Il service worker usa solo una lista chiusa di file statici della stessa origine. Le richieste Auth e REST private escludono la cache HTTP. Non inserire credenziali o dati nei parametri di navigazione.
- Mantenere separati collaudo e produzione. Non pubblicare questa bozza. In una successiva prova autorizzata controllare la CSP effettiva nella risposta HTML, l’origine e la versione sul dispositivo prima di accedere.

## Primo utilizzo e recupero

1. In **Impostazioni → Account e sincronizzazione** accedere via email e password. Scegliere **Anteprima sincronizzazione**. Prima della conferma l’app non invia il portafoglio.
2. Se il cloud è vuoto verificare i conteggi e scegliere **Conferma caricamento**. Attendere **Sincronizzato**. Su ogni altro dispositivo accedere allo stesso account e confrontare **Qui**, **Cloud** e **Dopo**. Selezionare le preferenze e gli stili da mantenere, poi **Conferma unione**. Anche con dispositivo vuoto servono anteprima e conferma.
3. Se c’è un conflitto, espandere le voci e confrontare le due versioni. La scelta vale per tutti i record in conflitto. Le modifiche indipendenti vengono conservate. In caso di dubbio annullare, esportare i JSON e correggere manualmente le singole voci. Una vendita incoerente o due strumenti incompatibili bloccano l’unione finché non si correggono i dati di origine. Dopo la correzione usare **Sincronizza ora**. Gli eseguiti con ID diversi e identici strumento, tipo, istante, quantità e prezzo richiedono verifica se creati indipendentemente sui due lati. La rilevazione non riconosce tutte le varianti dello stesso eseguito.
4. La prima unione e l’ultima risoluzione esplicita mantengono copie locali separate dei due lati disponibili. Aprire **Copie preventive di sincronizzazione**, scaricare la copia desiderata e usare **Dati e backup → Importa backup**. Il ripristino è una modifica locale. Le cancellazioni di una sostituzione confermata si propagano agli altri dispositivi. Esportare prima il registro attuale. Le copie interne sono soggette alla cancellazione dei dati del browser.
5. **Esci** disconnette il dispositivo e conserva l’archivio e le modifiche in attesa. L’accesso successivo allo stesso account già collegato riattiva lo scambio. Se si esce offline, la revoca remota può non riuscire. Per un dispositivo smarrito revocare le sessioni tramite il pannello Auth e proteggere il dispositivo. I JWT già emessi possono restare validi fino alla scadenza.
6. **Recupera password** richiede l’email, quindi il codice monouso ricevuto e la nuova password. La sessione temporanea di recupero è solo in memoria e viene chiusa dopo l’aggiornamento. Accedere di nuovo. La sessione ordinaria usa la persistenza e il refresh dell’SDK Auth. Nessuna password nel backup. Valgono i rischi di accesso al profilo locale e di script malevoli sulla stessa origine. TLS protegge il trasporto. Il contenuto del database è leggibile dal gestore autorizzato del progetto, senza cifratura end-to-end.
7. Quando appare **Nuova versione disponibile**, salvare le bozze e chiudere le altre schede, poi usare **Aggiorna e riapri**. Le simulazioni temporanee vengono perse al riavvio. La cache statica viene rinnovata, IndexedDB resta intatto.

## Come funziona lo scambio

- Ogni salvataggio locale registra nella stessa transazione IndexedDB una revisione nella coda persistente. Le scritture per archivio sono accorpate. Per ricostruire il lavoro residuo si confrontano i valori correnti e l’ultima base comune. Non si persiste una copia per ogni battitura.
- L’app riprova dopo 400 ms dalle modifiche, all’apertura, su ritorno in primo piano e riconnessione. Con la pagina visibile interroga la sola revisione ogni 20 secondi. Dopo errori attende da 2 secondi a 3 minuti con intervalli crescenti. Con app chiusa o sospesa lo scambio riprende alla riapertura. Dialoghi e modalità di disegno possono rimandare l’applicazione. Le altre viste si aggiornano senza ricaricamento manuale. Un nuovo insieme di disegni da remoto azzera la cronologia locale di annullamento per evitare di ripristinare dati superati.
- PostgreSQL contiene una riga per proprietario. Il vincolo univoco protegge la prima creazione. Le modifiche usano una scrittura condizionata alla revisione letta e il trigger accetta solo il passo successivo. Si rilegge dopo una collisione. La fusione confronta base, dispositivo e server per UUID o chiave stabile della quotazione, opzione o stile. Le cancellazioni lasciano identificativi persistenti. La sequenza per istanti uguali segue l’ordine già confermato sul server e poi quello locale. Gli orologi non decidono chi prevale.
- Prima della richiesta si registra l’operazione in corso con un UUID. Le ultime 64 ricevute consentono di riconoscere una risposta persa. Oltre quella finestra, se la conferma rimane incerta, l’app arresta l’unione e richiede una verifica dei backup. Anche una riga remota sparita o una revisione retrocessa fermano l’allineamento. Non cancellare manualmente la riga.
- Il formato è quello del backup v1 con identificativi di cancellazione e ricevute esterni al backup. Include strumenti, registro, saldi, riferimenti, quotazioni manuali, disegni, opzioni e stili. Esclude cache Kraken/BCE, CSV, simulazioni, cronologia, credenziali e copie preventive. Prima di ogni applicazione si validano struttura e intero replay cronologico, incluse quantità, commissioni e disponibilità. Un’unica transazione verifica le revisioni locali e applica lo stato. I calcoli del PMC restano locali. Il server impone RLS, forma minima, dimensione e revisioni. Le regole contabili complete sono applicate dal client anche alle letture. Un client modificato dallo stesso proprietario potrebbe scrivere dati non validi, che l’app rifiuterebbe.
- La sincronizzazione trasferisce l’intero documento alle modifiche. È adatta a un archivio personale. Si applicano il limite locale di 10 MiB per backup, il limite SQL di 15 MiB per JSONB serializzato con metadati e gli eventuali limiti inferiori della Data API. Tombstone, copie locali e frequenza delle modifiche incidono su spazio e traffico.

## Quote e costi

Verificate sul [sorgente ufficiale delle quote Supabase](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/platform/billing-on-supabase.mdx). Il piano Free prevede due progetti gratuiti attivi complessivi per proprietario o amministratore, 500 MB di database per progetto, 5 GB di egress e 50.000 utenti attivi mensili. Le quote mensili sono condivise a livello di organizzazione. Con tre dispositivi aperti per un’ora si hanno circa 540 controlli di revisione oltre alle modifiche. Un archivio da 1 MB scaricato 100 volte trasferisce circa 100 MB prima di compressione e overhead.

Controllare **Usage** e [prezzi correnti](https://supabase.com/pricing) prima dell’attivazione. I progetti Free possono essere sospesi per inattività. Se una quota è esaurita mantenere il lavoro locale ed esportare un backup. Non attivare upgrade o componenti a pagamento. Vedere i [vincoli del servizio email](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-smtp.mdx) e il [modello OTP](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-email-templates.mdx).

## Verifiche e limiti del collaudo

Usare Node 24, Chromium e una copia pulita senza variabili del progetto. I comandi non eseguono deployment.

```sh
npm ci
npm audit
npm run build:pages
node --test scripts/*.test.mjs
SYNC_SCREENSHOTS=1 npm run smoke -- --workers=3
```

- [Schermate](screenshots/sync/) con dati simulati. I test browser usano profili isolati, SDK Auth reale e risposte Auth/PostgREST simulate. La prova della coda offline serve gli asset locali con Playwright. I test PWA separati verificano il worker effettivo, l’avvio offline e l’aggiornamento.
- `scripts/rls.test.mjs` esegue il SQL in PostgreSQL isolato con PGlite. I ruoli anon e authenticated sono privi di privilegi amministrativi. Una funzione di test riproduce `auth.uid()` dal subject. Le policy RLS e il trigger sono quelli della migrazione. Si provano due identità, assenza di subject, anonimo, CRUD, cambio proprietario, unicità e aggiornamento concorrente obsoleto. Nessun JWT reale viene emesso o verificato in questa prova.
- **Verifica di sicurezza end-to-end ancora aperta.** In un ambiente Supabase isolato con dati fittizi controllare blocco registrazioni e accessi anonimi, scadenza e revoca delle sessioni, recapito OTP, codice errato o riutilizzato e CORS. Con due account di test verificare tramite Data API che letture e modifiche incrociate non restituiscano righe, che l’inserimento per un altro UID fallisca e che un aggiornamento valido sul proprio record riesca una sola volta. Verificare anche la CSP, il refresh dopo sospensione e l’assenza di risposte private in Cache Storage. Non svolgere queste prove con dati reali.
- **Prova Apple ancora aperta.** Safari assente nell’ambiente Linux. I server di download WebKit hanno risposto HTTP 403. Ripetere su iPhone, iPad e PC con profili di prova separati, Safari e app Home, entrambi gli orientamenti. Provare due acquisti e due modifiche concorrenti sullo stesso ordine, disegno e cancellazione, modalità aereo con riapertura, recupero della coda, sospensione prolungata, copie preventive e passaggio di versione con un’altra scheda aperta. Verificare quantità, PMC, email, ultima sincronizzazione, assenza di duplicati e conservazione dei dati locali dopo logout.
