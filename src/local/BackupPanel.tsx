import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Database, Download, Upload, History, X } from "lucide-react";
import { decode, merge, maxBytes, type Backup } from "./backup";
import {
  snapshot,
  recovery,
  restore,
  serialize,
  type Snapshot,
} from "./restore";

type Preview = {
  before: Snapshot;
  file: Backup;
  name: string;
  combined?: Backup;
  conflict?: string;
};
function message(error: unknown) {
  return error instanceof Error && !(error instanceof DOMException)
    ? error.message
    : "Operazione non riuscita. Controlla lo spazio disponibile e riprova.";
}
function Confirmation({
  preview,
  close,
}: {
  preview: Preview;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { file, before, combined, conflict } = preview;
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const result = replace ? file : combined;
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  async function apply() {
    if (!result || busy) return;
    setBusy(true);
    try {
      await restore(before, result);
      location.reload();
    } catch (e) {
      setError(message(e) + " Dati invariati.");
      setBusy(false);
    }
  }
  return (
    <dialog
      className="drawing-dialog restore"
      aria-labelledby="preview-title"
      ref={ref}
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <div className="dialog-header">
        <h2 id="preview-title">Anteprima importazione</h2>
        <button aria-label="Chiudi" disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <p>
        {preview.name} · {new Date(file.exportedAt).toLocaleString("it-IT")}
      </p>
      <div className="segments">
        <button
          disabled={busy}
          aria-pressed={!replace}
          onClick={() => setReplace(false)}
        >
          Unisci
        </button>
        <button
          disabled={busy}
          aria-pressed={replace}
          onClick={() => setReplace(true)}
        >
          Sostituisci
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Contenuto</th>
            <th>Ora</th>
            <th>File</th>
            <th>Dopo</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["instruments", "Strumenti"],
              ["ledger", "Operazioni"],
              ["quoteSnapshots", "Quotazioni"],
              ["annotations", "Disegni"],
            ] as const
          ).map(([key, title]) => (
            <tr key={key}>
              <th>{title}</th>
              <td>{before.data[key].length}</td>
              <td>{file[key].length}</td>
              <td>{result?.[key].length ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {file.instruments
          .slice(0, 6)
          .map((i) => i.displayName + " (" + i.currency + ")")
          .join(", ")}
        {file.instruments.length > 6 ? "…" : ""} ·{" "}
        {file.preferences.chart.period} · {file.preferences.chart.zone}
      </p>
      {replace ? (
        <p className="warning">
          Tutti i dati e le preferenze locali saranno sostituiti con quelli del
          file.
        </p>
      ) : (
        <p>
          I duplicati identici vengono ignorati. Mantieni le preferenze e gli
          stili locali.
        </p>
      )}
      {before.link && (
        <p className="warning">
          Alla prossima sincronizzazione anche gli altri dispositivi riceveranno
          le modifiche e le eventuali cancellazioni.
        </p>
      )}
      {!replace && conflict && <p role="alert">{conflict}</p>}
      <p>
        La copia di sicurezza precedente verrà aggiornata con i dati attuali.
        Ricarica le altre schede dopo l’importazione.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="dialog-actions">
        <button onClick={close} disabled={busy}>
          Annulla
        </button>
        <button
          className={replace ? "delete" : "save"}
          disabled={!result || busy || !!error}
          onClick={apply}
        >
          {replace ? "Conferma sostituzione" : "Conferma unione"}
        </button>
      </div>
    </dialog>
  );
}

export default function BackupPanel() {
  const input = useRef<HTMLInputElement>(null);
  const [previous, setPrevious] = useState<Backup>();
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    void recovery()
      .then(setPrevious)
      .catch(() => setError("Copia di sicurezza non leggibile."));
  }, []);
  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    const { data } = await snapshot();
    const url = URL.createObjectURL(serialize(data));
    const link = document.createElement("a");
    link.href = url;
    link.download =
      "ChartHub-" + data.exportedAt.replaceAll(":", "-") + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function inspect(file: Backup, name: string) {
    const before = await snapshot();
    try {
      setPreview({ before, file, name, combined: merge(before.data, file) });
    } catch (e) {
      setPreview({ before, file, name, conflict: message(e) });
    }
  }
  return (
    <section className="panel backup">
      <h2>
        <Database /> Dati e backup
      </h2>
      <div className="backup-actions">
        <button disabled={busy} onClick={() => run(download)}>
          <Download />
          Esporta backup
        </button>
        <button disabled={busy} onClick={() => input.current?.click()}>
          <Upload />
          Importa backup
        </button>
      </div>
      <input
        hidden
        type="file"
        aria-label="File JSON"
        ref={input}
        accept=".json,application/json"
        onChange={(event) => {
          const f = event.target.files?.[0];
          event.target.value = "";
          if (f)
            void run(async () => {
              if (f.size > maxBytes) throw new Error("File oltre 10 MiB.");
              const text = new TextDecoder("utf-8", { fatal: true }).decode(
                await f.arrayBuffer(),
              );
              await inspect(decode(text), f.name);
            });
        }}
      />
      {previous && (
        <button
          className="recover"
          disabled={busy}
          onClick={() => run(() => inspect(previous, "Copia preventiva"))}
        >
          <History />
          Recupera copia preventiva
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <p>
        Salvataggio locale su questo dispositivo. Cancellare i dati del sito
        elimina anche la copia preventiva. Conserva il file JSON in un luogo
        sicuro. Contiene dati personali in chiaro.
      </p>
      {preview && (
        <Confirmation preview={preview} close={() => setPreview(undefined)} />
      )}
    </section>
  );
}
