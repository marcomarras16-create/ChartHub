import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X, Check, Trash2 } from "lucide-react";
import { LedgerError } from "./model";

type Props = {
  title: string;
  switcher?: ReactNode;
  children: ReactNode;
  action: string;
  close: () => void;
  submit: () => Promise<void>;
  remove?: () => Promise<void>;
  danger?: boolean;
  waiting?: boolean;
};
export function Dialog({
  title,
  switcher,
  children,
  action,
  close,
  submit,
  remove,
  danger,
  waiting,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    const viewport = window.visualViewport;
    function fit() {
      el.style.setProperty(
        "--visible-height",
        (viewport?.height ?? window.innerHeight) + "px",
      );
      el.style.top = (viewport?.offsetTop ?? 0) + "px";
    }
    fit();
    el.showModal();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return () => {
      el.close();
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
    };
  }, []);
  async function run(fn: Props["submit"]) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(
        err instanceof LedgerError
          ? err.message
          : "Salvataggio locale non riuscito. Controlla lo spazio disponibile e riprova.",
      );
      setDeleting(false);
    } finally {
      setPending(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="ledger-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!deleting && !waiting) void run(submit);
        }}
        onInput={() => setError("")}
      >
        <div className="ledger-head">
          <div className="dialog-header">
            <h2>{title}</h2>
            <button
              disabled={pending}
              type="button"
              onClick={close}
              aria-label="Chiudi"
            >
              <X />
            </button>
          </div>
          {switcher}
        </div>
        <div className="ledger-fields">{children}</div>
        <div className="ledger-foot">
          {error && <div role="alert">{error}</div>}
          {deleting ? (
            <>
              <div>Eliminare definitivamente questa voce?</div>
              <div className="ledger-actions">
                <button
                  type="button"
                  onClick={() => setDeleting(false)}
                  disabled={pending}
                >
                  Annulla
                </button>
                <button
                  type="button"
                  className="sell"
                  disabled={pending}
                  onClick={() => remove && void run(remove)}
                >
                  Conferma eliminazione
                </button>
              </div>
            </>
          ) : (
            <div className="ledger-actions">
              {remove && (
                <button
                  type="button"
                  className="trash"
                  aria-label="Elimina"
                  disabled={pending}
                  onClick={() => {
                    setDeleting(true);
                    setError("");
                  }}
                >
                  <Trash2 />
                </button>
              )}
              <button type="button" onClick={close} disabled={pending}>
                Annulla
              </button>
              <button
                type="submit"
                className={danger ? "sell" : "buy"}
                disabled={pending || waiting}
              >
                <Check />
                {action}
              </button>
            </div>
          )}
        </div>
      </form>
    </dialog>
  );
}
