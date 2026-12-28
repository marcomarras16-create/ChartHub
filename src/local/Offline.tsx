import { Smartphone, RefreshCw } from "lucide-react";
import { usePwa, checkUpdates, install } from "./pwa";
export function Offline() {
  const { status, checking, message, install: prompt } = usePwa();
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  return (
    <section className="panel backup">
      <h2>
        <Smartphone /> App e uso offline
      </h2>
      <div aria-live="polite">
        <b>
          {
            {
              preparing: "Preparazione in corso…",
              unavailable: "Avvio offline non disponibile",
              ready: "App pronta per l’uso offline",
              waiting: "Aggiornamento pronto",
            }[status]
          }
        </b>
        {status === "waiting" && (
          <p>
            Salva le modifiche, chiudi tutte le schede di ChartHub e riapri
            l’app per aggiornare. I dati personali restano sul dispositivo.
          </p>
        )}
        {message && <p>{message}</p>}
      </div>
      <p>
        Senza rete vedi fino a 720 barre Kraken per intervallo e lo storico
        importato per 1D e 1M. Le quotazioni possono essere obsolete.
      </p>
      {!standalone && (
        <p>
          Su iPhone e iPad apri Safari, scegli Condividi e poi Aggiungi alla
          schermata Home.
        </p>
      )}
      <div className="backup-actions">
        {prompt && !standalone && (
          <button onClick={install}>Installa app</button>
        )}
        {status === "ready" && (
          <button disabled={checking} onClick={checkUpdates}>
            <RefreshCw />
            {checking ? "Verifica in corso…" : "Controlla aggiornamenti"}
          </button>
        )}
      </div>
    </section>
  );
}
