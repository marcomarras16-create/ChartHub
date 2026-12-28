import { useEffect, useRef, useState } from "react";
import { CalendarRange, FileUp, Trash2 } from "lucide-react";
import { archivePage, clearDays, saveDays } from "../market/archive";
import { day, isoDay, missing, readDaily } from "../market/history";
import type { Candle } from "../market/kraken";

function coverage(bars: Candle[]) {
  if (!bars.length) return "Nessun CSV importato.";
  return `${bars.length} ${bars.length === 1 ? "giorno" : "giorni"} · ${isoDay(bars[0]!.time)} – ${isoDay(bars.at(-1)!.time)} UTC · Giorni mancanti: ${missing(bars, day)}`;
}

export function ArchivePanel() {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] =
    useState<Awaited<ReturnType<typeof readDaily>>>();
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    let active = true;
    void archivePage(undefined, Infinity)
      .then(({ bars }) => {
        if (active) setSummary(coverage(bars));
      })
      .catch(() => {
        if (active)
          setError("Archivio non leggibile. Controlla lo spazio locale.");
      });
    return () => {
      active = false;
    };
  }, []);
  async function inspect(file: File) {
    setError("");
    setBusy("Lettura…");
    try {
      setPreview(
        await readDaily(file, Date.now() / 1000, (n) =>
          setBusy(`${n} righe verificate…`),
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "CSV non leggibile.");
    } finally {
      setBusy("");
    }
  }
  async function apply() {
    setBusy("Salvataggio…");
    setError("");
    try {
      if (removing) await clearDays();
      else if (preview) await saveDays(preview.bars);
      setPreview(undefined);
      setRemoving(false);
      setSummary(coverage((await archivePage(undefined, Infinity)).bars));
    } catch {
      setError(
        "Operazione non riuscita. Controlla lo spazio locale e ricarica.",
      );
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="panel backup">
      <h2>
        <CalendarRange />
        Storico BTC/USD
      </h2>
      <p>
        Per 1D e 1M estrai <strong>XBTUSD_1440.csv</strong> dagli{" "}
        <a
          className="archive-link"
          href="https://support.kraken.com/articles/360047124832-downloadable-historical-ohlcvt-open-high-low-close-volume-trades-data"
          target="_blank"
          rel="noreferrer"
        >
          archivi Kraken
        </a>
        . Usa solo file autorizzati e di provenienza certa. Massimo 2 MiB.
      </p>
      <p aria-live="polite">{busy || summary}</p>
      <input
        hidden
        ref={input}
        type="file"
        accept=".csv,text/csv"
        aria-label="CSV Kraken"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void inspect(file);
        }}
      />
      {preview || removing ? (
        <>
          {preview && (
            <p>
              Anteprima · {coverage(preview.bars)} · Duplicati:{" "}
              {preview.duplicates}. Le date già importate saranno aggiornate.
            </p>
          )}
          {removing && (
            <p>Eliminare tutti i giorni importati su questo dispositivo?</p>
          )}
          <div className="backup-actions">
            <button disabled={!!busy} onClick={() => void apply()}>
              {removing ? "Conferma rimozione" : "Unisci storico"}
            </button>
            <button
              disabled={!!busy}
              onClick={() => {
                setPreview(undefined);
                setRemoving(false);
                setError("");
              }}
            >
              Annulla
            </button>
          </div>
        </>
      ) : (
        <div className="backup-actions">
          <button disabled={!!busy} onClick={() => input.current?.click()}>
            <FileUp />
            Scegli CSV
          </button>
          <button disabled={!!busy} onClick={() => setRemoving(true)}>
            <Trash2 />
            Rimuovi storico
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <p>
        Solo su questo dispositivo. Il CSV resta fuori dal backup e dalle
        valutazioni del portafoglio. Conserva l’originale.
      </p>
    </section>
  );
}
