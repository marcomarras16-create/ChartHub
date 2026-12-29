import { refreshed } from "../local/events";
import { useEffect, useRef, useState } from "react";
import { transition, type History, type Action } from "./model";
import { readBook, writeBook, RevisionConflict } from "./repository";

export function useBook() {
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState("");
  const revision = useRef(0);
  const busy = useRef(false);
  useEffect(() => {
    let active = true;
    function reload() {
      void readBook()
        .then(({ book, revision: rev }) => {
          if (!active) return;
          if (rev < revision.current || (rev > 0 && rev === revision.current))
            return;
          revision.current = rev;
          setHistory({ past: [], current: book, future: [] });
        })
        .catch(() =>
          setError(
            "Archivio disegni non leggibile. Controlla IndexedDB e ricarica.",
          ),
        );
    }
    reload();
    window.addEventListener(refreshed, reload);
    return () => {
      window.removeEventListener(refreshed, reload);
      active = false;
    };
  }, []);
  async function commit(action: Action) {
    if (!history || busy.current) return false;
    const next = transition(history, action);
    if (next === history) return false;
    busy.current = true;
    try {
      await writeBook(next.current, revision.current);
      revision.current++;
      setHistory(next);
      setError("");
      return true;
    } catch (e) {
      setError(
        e instanceof RevisionConflict
          ? e.message
          : "Salvataggio non riuscito. Controlla lo spazio locale e riprova.",
      );
      return false;
    } finally {
      busy.current = false;
    }
  }
  return { history, commit, error };
}
export type Library = ReturnType<typeof useBook>;
