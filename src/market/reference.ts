import Decimal from "decimal.js";
import { archivePage } from "./archive";
import { load, save, type Snapshot } from "./cache";
import type { Market } from "./feed";
import { fetchHistory, intervals, limit, periods, type Period } from "./kraken";

export type BtcSource = {
  origin: "feed" | "cache" | "archive" | "rest";
  period: Exclude<Period, "1M">;
  edge: "open" | "close";
  asOfUtc: string;
};
const resolutions = periods.filter((p) => p !== "1M");

// Solo la barra che contiene l'operazione. Le due estremità sono stime:
// l'OHLC non fornisce l'istante del singolo scambio. Mai usare il close
// variabile della barra aperta, nemmeno se la cache è ormai vecchia.
export function candleReference(
  at: number,
  period: BtcSource["period"],
  snapshot: Snapshot,
  origin: BtcSource["origin"],
) {
  const step = intervals[period] * 60000;
  const bar = snapshot.bars.find(
    (b) => b.time * 1000 <= at && at < b.time * 1000 + step,
  );
  if (!bar) return;
  const start = bar.time * 1000,
    end = start + step;
  if (start > snapshot.received) return;
  const close = end <= snapshot.received && end - 1000 - at < at - start;
  const source: BtcSource = {
    origin,
    period,
    edge: close ? "close" : "open",
    asOfUtc: new Date(close ? end - 1000 : start).toISOString(),
  };
  const value = new Decimal(bar[source.edge]).toFixed();
  if (!/^\d{1,18}(?:\.\d{1,12})?$/.test(value) || Number(value) <= 0) return;
  return { value, source };
}

export async function btcAt(iso: string, market: Market, signal: AbortSignal) {
  const at = Date.parse(iso);
  const now = Date.now();
  if (!Number.isFinite(at) || at > now) return;
  // Non interrogare tutti gli intervalli REST. Se necessario, chiedere solo
  // lo snapshot più fine che può coprire l'istante entro la finestra Kraken.
  const possible = resolutions.find((p) => {
    const step = intervals[p] * 60000;
    return at >= Math.floor(now / step) * step - (limit - 1) * step;
  });
  const active = market.period === "1M" ? "1D" : market.period;
  for (const period of resolutions) {
    // Una cache ricevuta a barra aperta può avere solo l'apertura. Per le
    // barre ormai chiuse cerchiamo anche la chiusura se sarebbe più vicina.
    const step = intervals[period] * 60000;
    let fallback: ReturnType<typeof candleReference>;
    function consider(snapshot: Snapshot, origin: BtcSource["origin"]) {
      const quote = candleReference(at, period, snapshot, origin);
      if (!quote) return;
      const start = Date.parse(quote.source.asOfUtc);
      if (
        quote.source.edge === "open" &&
        start + step <= now &&
        at - start > (step - 1000) / 2
      ) {
        fallback ??= quote;
        return;
      }
      return quote;
    }
    if (active === period && market.snapshot) {
      const quote = consider(
        market.snapshot,
        market.source === "Cache" ? "cache" : "feed",
      );
      if (quote) return quote;
    }
    const cache = await load(period).catch(() => undefined);
    const cached = cache && consider(cache, "cache");
    if (cached) return cached;
    if (period === "1D") {
      const before = String(new Date(at).getUTCFullYear() + 1);
      const page = await archivePage(before, 1).catch(() => undefined);
      const local =
        page && consider({ bars: page.bars, received: now }, "archive");
      if (local) return local;
    }
    if (period === possible && navigator.onLine && !signal.aborted) {
      const bars = await fetchHistory(period, signal).catch(() => undefined);
      if (bars && !signal.aborted) {
        const snapshot = { bars, received: Date.now() };
        const quote = consider(snapshot, "rest");
        if (quote) {
          if (!cache) void save(period, snapshot).catch(() => {});
          return quote;
        }
      }
    }
    if (fallback) return fallback;
  }
}
