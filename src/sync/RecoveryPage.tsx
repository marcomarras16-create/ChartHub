import { useEffect, useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { recoveryClient, type recoveryRoute } from "./recovery";

export function Recovery({
  route,
}: {
  route: NonNullable<typeof recoveryRoute>;
}) {
  const [client] = useState(recoveryClient);
  const [step, setStep] = useState<
    "request" | "waiting" | "exchange" | "password" | "done"
  >(route.code ? "exchange" : "request");
  const [busy, setBusy] = useState(false);
  const invalid =
    "Link non valido, scaduto o già utilizzato. Richiedi un nuovo link.";
  const [message, setMessage] = useState(route.invalid ? invalid : "");
  useEffect(() => {
    if (!client || !route.code) return;
    const code = route.code;
    const exchangeCode = client.exchange;
    // Una sola chiamata, anche se il browser ripristina la connessione.
    function exchange() {
      if (!navigator.onLine) {
        setMessage(
          "Sei offline. Lascia aperta la pagina e ripristina la connessione.",
        );
        return;
      }
      window.removeEventListener("online", exchange);

      setMessage("");
      void exchangeCode(code)
        .then((ok) => {
          if (ok) {
            setStep("password");
            return;
          }
          setStep("request");
          setMessage(
            "Richiesta non trovata in questo browser. Safari e l’app Home possono avere archivi separati. Richiedi un nuovo link qui e aprilo nello stesso browser.",
          );
        })
        .catch(() => {
          setMessage(invalid);
          setStep("request");
        });
    }
    window.addEventListener("online", exchange);
    exchange();
    return () => window.removeEventListener("online", exchange);
  }, [client, route]);
  useEffect(() => {
    // Safari può ripristinare il documento dalla cache di navigazione.
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener("pageshow", resume);
    return () => window.removeEventListener("pageshow", resume);
  }, []);
  async function leave(path: string) {
    if (busy) return;
    setBusy(true);
    if (step === "password") await client?.close().catch(() => {});
    location.replace(path);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      if (step === "request") {
        await client.send(String(data.get("email")).trim());
        setStep("waiting");
      } else if (step === "password") {
        const password = String(data.get("password"));
        if (password !== data.get("confirm")) {
          setMessage("Le password non coincidono.");
          return;
        }
        await client.update(password);
        form.reset();
        setStep("done");
      }
    } catch {
      setMessage(
        step === "password"
          ? "Password non aggiornata. Controlla rete e requisiti della password. Se la sessione è scaduta richiedi un nuovo link."
          : "Invio non riuscito. Verifica rete, spazio del browser e limite di invio, poi riprova.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="reset-page">
      <div className="brand">
        <img src="./icon.svg" alt="" />
        ChartHub
      </div>
      <section className="panel backup sync-panel">
        <h1>
          <KeyRound />
          Recupera password
        </h1>
        {!client ? (
          <p>
            Recupero non disponibile. Apri ChartHub sul sito di produzione in un
            browser aggiornato.
          </p>
        ) : (
          <>
            <p>La sincronizzazione è sospesa in questa pagina.</p>
            {step === "exchange" && <p>Verifica del link…</p>}
            {step === "waiting" && (
              <p role="status">
                Se l’indirizzo è autorizzato, riceverai un link per cambiare la
                password. Apri l’email nello stesso browser e profilo. Usa il
                link più recente.
              </p>
            )}
            {step === "done" && (
              <p role="status">
                Password aggiornata. Accedi con la nuova password.
              </p>
            )}
            {message && <p role="alert">{message}</p>}
            {step === "request" && (
              <form onSubmit={submit}>
                <p>
                  Su iPhone e iPad, se i link delle email si aprono in Safari,
                  avvia il recupero direttamente da Safari.
                </p>
                <label>
                  Email
                  <input
                    type="email"
                    name="email"
                    autoComplete="username"
                    required
                  />
                </label>
                <button className="sync-primary" disabled={busy}>
                  Invia link
                </button>
              </form>
            )}
            {step === "password" && (
              <form onSubmit={submit}>
                <label>
                  Nuova password
                  <input
                    type="password"
                    name="password"
                    minLength={12}
                    autoComplete="new-password"
                    required
                  />
                </label>
                <label>
                  Conferma password
                  <input
                    type="password"
                    name="confirm"
                    minLength={12}
                    autoComplete="new-password"
                    required
                  />
                </label>
                <p>Usa almeno 12 caratteri.</p>
                <button className="sync-primary" disabled={busy}>
                  Cambia password
                </button>
              </form>
            )}
            {(step === "waiting" || (step === "password" && message)) && (
              <button
                disabled={busy}
                onClick={() => void leave("./?recovery=1")}
              >
                Richiedi un altro link
              </button>
            )}
          </>
        )}
        <button disabled={busy} onClick={() => void leave("./#impostazioni")}>
          Torna all’accesso
        </button>
      </section>
    </main>
  );
}
