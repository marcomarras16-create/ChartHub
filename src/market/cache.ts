import { openDB } from "idb";
import {
  intervals,
  limit,
  ordered,
  parseBar,
  record,
  type Candle,
  type Period,
} from "./kraken";

export type Snapshot = { bars: Candle[]; received: number };

function openCache() {
  return openDB("charthub-market", 1, {
    upgrade(db) {
      db.createObjectStore("kraken-btc-usd");
    },
    blocking() {
      void database?.then((db) => db.close());
    },
  });
}
let database: ReturnType<typeof openCache> | undefined;
function connect() {
  return (database ??= openCache());
}

// Una voce per intervallo Kraken. 1M riutilizza lo storico giornaliero.
export async function save(period: Period, snapshot: Snapshot) {
  const db = await connect();
  const value = {
    received: new Date(snapshot.received).toISOString(),
    bars: snapshot.bars.slice(-limit).map((bar) => ({
      ...bar,
      time: new Date(bar.time * 1000).toISOString(),
    })),
  };
  const transaction = db.transaction("kraken-btc-usd", "readwrite");
  const key = intervals[period];
  const old = await transaction.store.get(key);
  if (!old || old.received <= value.received)
    await transaction.store.put(value, key);
  await transaction.done;
}

export async function load(period: Period): Promise<Snapshot | undefined> {
  const db = await connect();
  const value: unknown = await db.get("kraken-btc-usd", intervals[period]);
  if (
    !record(value) ||
    !Array.isArray(value.bars) ||
    !value.bars.length ||
    value.bars.length > limit ||
    typeof value.received !== "string"
  )
    return;
  const received = Date.parse(value.received);
  if (!Number.isFinite(received) || received > Date.now()) return;
  const bars = ordered(
    value.bars.map((bar: unknown) => {
      if (!record(bar) || typeof bar.time !== "string")
        throw new Error("Cache non valida");
      return parseBar(
        Date.parse(bar.time) / 1000,
        [bar.open, bar.high, bar.low, bar.close],
        bar.volume,
      );
    }),
  );
  return { bars, received };
}
