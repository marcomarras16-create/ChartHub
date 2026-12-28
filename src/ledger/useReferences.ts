import { useEffect, useEffectEvent, useState } from "react";
import { exchangeAt } from "../market/exchange";
import { btcAt } from "../market/reference";
import type { Instrument, Trade } from "./model";
import type { Account, ChartPoint } from "./useLedger";

type Quote<T> = { value: string; source: T };

// Una risposta appartiene solo all'istante richiesto. Le modifiche manuali,
// compresa la cancellazione, hanno sempre priorità sul lavoro in corso.
function useLookup<T>(
  enabled: boolean,
  iso: string | undefined,
  saved: Quote<T> | undefined,
  initial: string | undefined,
  lookup: (iso: string, signal: AbortSignal) => Promise<Quote<T> | undefined>,
) {
  const [manual, setManual] = useState(initial);
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ key: string; quote?: Quote<T> }>();
  const load = useEffectEvent(lookup);
  const key =
    iso && enabled && manual === undefined && !saved
      ? iso + "-" + attempt
      : undefined;
  useEffect(() => {
    if (!key || !iso) return;
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      // Anche un archivio non raggiungibile non deve bloccare la registrazione.
      active = false;
      setResult({ key });
    }, 7500);
    const stopNetwork = window.setTimeout(() => controller.abort(), 6000);
    const timer = window.setTimeout(async () => {
      const quote = await load(iso, controller.signal).catch(() => undefined);
      window.clearTimeout(timeout);
      window.clearTimeout(stopNetwork);
      if (active) setResult({ key, quote });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearTimeout(stopNetwork);
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [key, iso]);
  const automatic =
    manual === undefined
      ? (saved ?? (key && result?.key === key ? result.quote : undefined))
      : undefined;
  return {
    value: manual ?? automatic?.value ?? "",
    source: automatic?.source,
    pending: !!key && result?.key !== key,
    failed: !!key && result?.key === key && !result.quote,
    setManual,
    retry() {
      setManual(undefined);
      retry((n) => n + 1);
    },
  };
}

export function useReferences(
  account: Account,
  instrument: Instrument,
  iso: string | undefined,
  trade?: Trade,
  point?: ChartPoint,
) {
  const [complete, setComplete] = useState(false);
  const etp = instrument.kind === "ETP";
  const eur = instrument.currency === "EUR";
  const original =
    trade &&
    trade.occurredAtUtc === iso &&
    trade.instrumentId === instrument.id;
  const enabled = etp && (!original || complete);
  const btc = useLookup(
    enabled,
    iso,
    original && trade.btcSource
      ? { value: trade.referenceBtcUsdDecimal!, source: trade.btcSource }
      : undefined,
    trade?.btcSource ? undefined : trade?.referenceBtcUsdDecimal,
    (at, signal) => btcAt(at, account.market, signal),
  );
  const fx = useLookup(
    enabled && eur,
    iso,
    original && trade.fxSource
      ? { value: trade.fxUsdPerEurDecimal!, source: trade.fxSource }
      : undefined,
    trade?.fxSource ? undefined : trade?.fxUsdPerEurDecimal,
    exchangeAt,
  );
  const [picked, setChart] = useState<boolean>();
  const chart =
    picked ?? (trade?.referenceType === "chart" || (!!point && !etp));
  const [verified, setVerified] = useState(false);
  return {
    btc,
    fx,
    chart,
    verified,
    setVerified,
    ref: chart && point ? point.priceUsd : btc.value,
    pending: btc.pending || fx.pending,
    setRef(value: string) {
      setChart(false);
      setVerified(false);
      btc.setManual(value);
    },
    pick(value: string) {
      setChart(true);
      setVerified(false);
      btc.setManual(value);
    },
    complete() {
      setComplete(true);
      if (!btc.value.trim()) btc.retry();
      if (eur && !fx.value.trim()) fx.retry();
    },
  };
}
