import { useState, type FormEvent } from "react";
import { Cloud, RefreshCw, LogOut } from "lucide-react";
import {
  cancelReview,
  cloud,
  copyBefore,
  logout,
  run,
  useSync,
} from "./engine";
import { combine, type Choice } from "./merge";
import { serialize } from "../local/restore";

function Access() {
  const [step, setStep] = useState<"login" | "recover" | "code">("login");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cloud || busy) return;
    const form = event.currentTarget,
      fields = new FormData(form);
    const email = String(fields.get("email")).trim(),
      password = String(fields.get("password"));
    setBusy(true);
    setMessage("");
    try {
      if (step === "login") {
        const { error } = await cloud.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      } else if (step === "recover") {
        await cloud.recovery(email);
        setStep("code");
        setMessage(
          "Se l’indirizzo è autorizzato, controlla il codice ricevuto per email.",
        );
      } else {
        await cloud.recovery(
          email,
          String(fields.get("token")).trim(),
          password,
        );
        form.reset();
        setStep("login");
        setMessage("Password aggiornata. Accedi con la nuova password.");
      }
    } catch {
      setMessage(
        "Operazione non riuscita. Verifica rete, credenziali o codice e riprova.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <p>Accesso riservato. L’archivio rimane locale fino alla conferma.</p>
      <label>
        Email
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          readOnly={step === "code"}
        />
      </label>
      {step === "code" && (
        <label>
          Codice ricevuto
          <input
            name="token"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6,10}"
            required
          />
        </label>
      )}
      {step !== "recover" && (
        <label key={step}>
          {step === "login" ? "Password" : "Nuova password"}
          <input
            type="password"
            name="password"
            minLength={step === "code" ? 12 : 1}
            autoComplete={
              step === "login" ? "current-password" : "new-password"
            }
            required
          />
        </label>
      )}
      {message && <p aria-live="polite">{message}</p>}
      <div className="backup-actions">
        <button className="sync-primary" disabled={busy}>
          {step === "login"
            ? "Accedi"
            : step === "recover"
              ? "Invia codice"
              : "Cambia password"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setMessage("");
            setStep(step === "login" ? "recover" : "login");
          }}
        >
          {step === "login" ? "Recupera password" : "Torna all’accesso"}
        </button>
      </div>
    </form>
  );
}

function Preview() {
  const { review, status } = useSync();
  const [prefs, setPrefs] = useState<Choice>("cloud");
  const [accept, setAccept] = useState(false);
  const [choice, setChoice] = useState<Choice>();
  if (!review) return null;
  const { before, remote, first } = review;
  const plan = combine(before.data, remote, review.base, choice, prefs);
  return (
    <div className="sync-review">
      <h3>{first ? "Prima sincronizzazione" : "Verifica unione"}</h3>
      <p>
        {!remote
          ? "Archivio remoto vuoto. Conferma per caricare i dati locali."
          : "Confronta i dati prima dell’unione per ID. Verifica operazioni simili registrate separatamente."}{" "}
        Verrà salvata una copia preventiva sul dispositivo. Dopo la conferma,
        modifiche e cancellazioni saranno sincronizzate automaticamente.
      </p>
      <table>
        <thead>
          <tr>
            <th>Dati</th>
            <th>Qui</th>
            <th>Cloud</th>
            <th>Dopo</th>
          </tr>
        </thead>
        <tbody>
          {(
            ["instruments", "ledger", "quoteSnapshots", "annotations"] as const
          ).map((k, i) => (
            <tr key={k}>
              <th>{["Strumenti", "Operazioni", "Quotazioni", "Disegni"][i]}</th>
              <td>{before.data[k].length}</td>
              <td>{remote?.payload.data[k].length ?? 0}</td>
              <td>{plan.payload?.data[k].length ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {first && remote && (
        <label>
          Preferenze e stili da conservare
          <select
            value={prefs}
            onChange={(e) => setPrefs(e.target.value as Choice)}
          >
            <option value="cloud">Cloud</option>
            <option value="device">Dispositivo</option>
          </select>
        </label>
      )}
      {plan.duplicates.length > 0 && (
        <div className="warning">
          <p>
            Possibili doppioni con identificativi diversi. Annulla e verifica i
            registri se si tratta dello stesso eseguito.
          </p>
          {plan.duplicates.map((t) => (
            <p key={t.id}>
              {t.type} · {t.occurredAtUtc} · quantità {t.quantityDecimal}
            </p>
          ))}
          <label className="duplicate">
            <input
              type="checkbox"
              checked={accept}
              onChange={(e) => setAccept(e.target.checked)}
            />
            Confermo che sono operazioni distinte
          </label>
        </div>
      )}
      {plan.conflicts.length > 0 && (
        <>
          {plan.conflicts.map((c) => (
            <details key={c.key}>
              <summary>
                {c.key
                  .replace("ledger/", "Operazione · ")
                  .replace("annotations/", "Disegno · ")
                  .replace("quoteSnapshots/", "Quotazione · ")
                  .replace("instruments/", "Strumento · ")
                  .replace("chart/", "Grafico · ")
                  .replace("style/", "Stile · ")}
              </summary>
              <b>Dispositivo</b>
              <pre>{JSON.stringify(c.device, null, 2) ?? "Eliminato"}</pre>
              <b>Cloud</b>
              <pre>{JSON.stringify(c.cloud, null, 2) ?? "Eliminato"}</pre>
            </details>
          ))}
          <label>
            Per tutti i conflitti conserva
            <select
              value={choice ?? ""}
              onChange={(e) =>
                setChoice((e.target.value as Choice) || undefined)
              }
            >
              <option value="">Scegli una versione</option>
              <option value="device">Dispositivo</option>
              <option value="cloud">Cloud</option>
            </select>
          </label>
        </>
      )}
      {plan.error && <p className="warning">{plan.error}</p>}
      <div className="backup-actions">
        <button
          disabled={status === "Sincronizzazione in corso"}
          onClick={cancelReview}
        >
          Annulla
        </button>
        <button
          className="sync-primary"
          disabled={
            (!!plan.duplicates.length && !accept) ||
            !plan.payload ||
            (!!plan.conflicts.length && !choice) ||
            status === "Sincronizzazione in corso"
          }
          onClick={() => void run(true, { review, prefs, choice })}
        >
          {!remote ? "Conferma caricamento" : "Conferma unione"}
        </button>
      </div>
    </div>
  );
}
function Copies() {
  const [message, setMessage] = useState("");
  async function download(key: string) {
    try {
      const backup = await copyBefore(key);
      if (!backup) {
        setMessage("Copia non presente su questo dispositivo.");
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(serialize(backup));
      a.download = "ChartHub-" + key + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      setMessage("");
    } catch {
      setMessage("Impossibile leggere la copia.");
    }
  }
  return (
    <details>
      <summary>Copie preventive di sincronizzazione</summary>
      <p>Download JSON in chiaro. Per ripristinarlo usa Dati e backup.</p>
      {["first", "firstRemote", "conflict", "conflictRemote"].map((key, i) => (
        <button key={key} onClick={() => void download(key)}>
          {
            [
              "Prima unione · dispositivo",
              "Prima unione · cloud",
              "Ultimo conflitto · dispositivo",
              "Ultimo conflitto · cloud",
            ][i]
          }
        </button>
      ))}
      <p>{message}</p>
    </details>
  );
}
export function AccountPanel() {
  const { email, status, detail, blocked, linked, last, pending, review } =
    useSync();
  return (
    <section className="panel backup sync-panel">
      <h2>
        <Cloud />
        Account e sincronizzazione
      </h2>
      {!cloud ? (
        <p>
          Solo locale · Supabase non configurato per questa origine. Puoi usare
          tutte le funzioni locali ed esportare un backup.
        </p>
      ) : !email ? (
        <>
          <b>Accesso non effettuato</b>
          <Access />
        </>
      ) : (
        <>
          <p>Accesso effettuato · {email}</p>
          <div className="sync-state" aria-live="polite">
            <strong
              className={
                ["Errore", "Conflitto", "Offline"].includes(status)
                  ? "warning"
                  : ""
              }
            >
              {status}
            </strong>
            <span>Modifiche in attesa · {pending}</span>
          </div>
          <p>
            Ultima sincronizzazione ·{" "}
            {last ? new Date(last).toLocaleString("it-IT") : "Mai"}
          </p>
          {detail && <p className="warning">{detail}</p>}
          {!blocked && !linked && !review && (
            <p>
              Sincronizzazione facoltativa. Confronta questo dispositivo con il
              tuo archivio Supabase prima di attivarla.
            </p>
          )}
          {review && (
            <Preview
              key={[review.remote?.revision, ...review.before.revisions].join(
                "-",
              )}
            />
          )}
          <div className="backup-actions">
            {!blocked && !review && (
              <button
                className="sync-primary"
                disabled={status === "Sincronizzazione in corso"}
                onClick={() => void run(true)}
              >
                <RefreshCw />
                {linked ? "Sincronizza ora" : "Anteprima sincronizzazione"}
              </button>
            )}
            <button onClick={() => void logout()}>
              <LogOut />
              Esci
            </button>
          </div>
          <p>
            Uscendo interrompi la sincronizzazione. I dati restano leggibili qui
            e associati allo stesso account. Usa solo dispositivi personali.
          </p>
          {linked && !blocked && <Copies />}
        </>
      )}
    </section>
  );
}
