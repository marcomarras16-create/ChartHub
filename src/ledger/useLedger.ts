import { refreshed } from "../local/events";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Market } from "../market/feed";
import type { Options } from "../chart/options";
import {
  initial,
  replay,
  valuation,
  usesKraken,
  type Ledger,
  type Trade,
} from "./model";
import { readLedger, writeLedger } from "./repository";

export type ChartPoint = { timeUtc: string; priceUsd: string; close?: number };
export type Editor =
  | { kind: "instrument"; edit?: boolean }
  | { kind: "quote" }
  | { kind: "trade"; type: Trade["type"]; trade?: Trade; point?: ChartPoint };

export function useLedger(market: Market, zone: Options["zone"]) {
  const [book, setBook] = useState<Ledger>(initial);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [active, select] = useState("");
  const [editor, open] = useState<Editor>();
  const busy = useRef(false);
  useEffect(() => {
    let live = true;
    function reload() {
      readLedger()
        .then((saved) => {
          if (live) {
            setBook((current) =>
              saved.revision >= current.revision ? saved : current,
            );
            setReady(true);
            select((current) =>
              saved.instruments.some((i) => i.id === current)
                ? current
                : (saved.trades.at(-1)?.instrumentId ??
                  saved.instruments.find((i) => i.kind === "ETP")?.id ??
                  ""),
            );
          }
        })
        .catch(() => {
          if (live)
            setError(
              "Archivio locale non leggibile. Ricarica per riprovare. Nessun dato è stato sostituito.",
            );
        });
    }
    reload();
    window.addEventListener(refreshed, reload);
    return () => {
      window.removeEventListener(refreshed, reload);
      live = false;
    };
  }, []);
  async function save(next: Ledger, id = instrument.id) {
    if (busy.current || !ready) return;
    busy.current = true;
    try {
      const saved = await writeLedger(next);
      setBook(saved);
      select(id);
      open(undefined);
    } finally {
      busy.current = false;
    }
  }
  const instrument =
    book.instruments.find((i) => i.id === active) ?? book.instruments[0]!;
  const position = useMemo(
    () => replay(instrument, book.trades),
    [instrument, book.trades],
  );
  const quote = book.quotes.find((q) => q.instrumentId === instrument.id);
  const kraken = usesKraken(instrument);
  const price = kraken
    ? market.snapshot?.bars.at(-1)?.close.toString()
    : quote?.priceDecimal;
  const asOf = kraken ? market.snapshot?.received : quote?.asOfUtc;
  const estimate = valuation(position, price);
  return {
    book,
    ready,
    error,
    instrument,
    position,
    quote,
    price,
    asOf,
    estimate,
    zone,
    market,
    editor,
    open,
    select,
    save,
  };
}
export type Account = ReturnType<typeof useLedger>;
