import Decimal from "decimal.js";

export const intervals = {
  "1m": 1,
  "5m": 5,
  "15m": 15,
  "30m": 30,
  "1h": 60,
  "4h": 240,
  "1D": 1440,
  "1W": 10080,
  "1M": 1440,
} as const;
export type Period = keyof typeof intervals;
export const periods = Object.keys(intervals) as Period[];
export const limit = 720;
export type Candle = {
  time: number; // apertura UTC in secondi
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numeric(value: unknown) {
  if (typeof value === "number") return value;
  return typeof value === "string" && /^\d+(\.\d+)?$/.test(value)
    ? Number(value)
    : NaN;
}

export function parseBar(
  time: unknown,
  prices: unknown[],
  amount: unknown,
): Candle {
  const open = numeric(prices[0]),
    high = numeric(prices[1]),
    low = numeric(prices[2]),
    close = numeric(prices[3]),
    volume = numeric(amount);
  if (
    typeof time !== "number" ||
    !Number.isSafeInteger(time) ||
    time <= 0 ||
    time % 60 !== 0 ||
    time > Math.floor(Date.now() / 1000) + 60 ||
    ![open, high, low, close, volume].every(Number.isFinite) ||
    volume < 0 ||
    low <= 0 ||
    low > Math.min(open, close) ||
    high < Math.max(open, close)
  )
    throw new Error("Candela Kraken non valida");
  return { time, open, high, low, close, volume };
}

export function ordered(bars: Candle[]) {
  const unique = new Map<number, Candle>();
  for (const bar of bars) unique.set(bar.time, bar);
  return [...unique.values()].sort((a, b) => a.time - b.time).slice(-limit);
}

export function parseRest(body: unknown) {
  if (
    !record(body) ||
    !Array.isArray(body.error) ||
    body.error.length ||
    !record(body.result)
  )
    throw new Error("Risposta Kraken non disponibile");
  const rows = Object.entries(body.result).find(
    ([key, value]) => key !== "last" && Array.isArray(value),
  )?.[1];
  if (!Array.isArray(rows) || !rows.length) throw new Error("Nessuna candela");
  return ordered(
    rows.map((row: unknown) => {
      if (!Array.isArray(row) || row.length < 8)
        throw new Error("Formato OHLC non valido");
      return parseBar(row[0], row.slice(1, 5), row[6]);
    }),
  );
}

export async function fetchHistory(period: Period, signal: AbortSignal) {
  const url =
    "https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=" +
    intervals[period];
  const response = await fetch(url, {
    signal,
    cache: "no-store",
    credentials: "omit",
  });
  if (!response.ok) throw new Error("Kraken HTTP " + response.status);
  return parseRest(await response.json());
}

export function subscription(period: Period) {
  return JSON.stringify({
    method: "subscribe",
    params: {
      channel: "ohlc",
      symbol: ["BTC/USD"],
      interval: intervals[period],
      snapshot: false,
    },
  });
}

export function parseUpdates(message: unknown, period: Period) {
  if (!record(message) || message.success === false)
    throw new Error("WebSocket Kraken non disponibile");
  if (message.channel !== "ohlc" || message.type !== "update") return [];
  if (!Array.isArray(message.data)) throw new Error("Dati WebSocket mancanti");
  const updates: Candle[] = [];
  for (const item of message.data) {
    if (
      !record(item) ||
      item.symbol !== "BTC/USD" ||
      item.interval !== intervals[period]
    )
      continue;
    if (
      typeof item.interval_begin !== "string" ||
      !item.interval_begin.endsWith("Z")
    )
      throw new Error("Data mancante");
    updates.push(
      parseBar(
        Date.parse(item.interval_begin) / 1000,
        [item.open, item.high, item.low, item.close],
        item.volume,
      ),
    );
  }
  return ordered(updates);
}

// Kraken invia il volume cumulativo, non incrementi. Ignora pacchetti tardivi.
export function appendUpdate(bars: Candle[], bar: Candle) {
  const last = bars.at(-1);
  if (
    last &&
    (bar.time < last.time ||
      (bar.time === last.time && bar.volume < last.volume))
  )
    return bars;
  const next =
    last?.time === bar.time ? bars.slice(0, -1) : bars.slice(1 - limit);
  next.push(bar);
  return next;
}

const day = 86400;
// Non sommare giorni mancanti né il frammento di mese all'inizio della finestra.
export function months(days: Candle[], asOf: number) {
  const groups = new Map<number, Candle[]>();
  for (const bar of days) {
    const date = new Date(bar.time * 1000);
    const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000;
    const group = groups.get(start) ?? [];
    group.push(bar);
    groups.set(start, group);
  }
  const bars: Candle[] = [];
  let skipped = 0;
  for (const [time, group] of groups) {
    const start = new Date(time * 1000);
    const end =
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1) / 1000;
    const through = Math.min(end, (Math.floor(asOf / day) + 1) * day);
    if (
      group.length !== (through - time) / day ||
      group.some((bar, i) => bar.time !== time + i * day)
    ) {
      skipped++;
      continue;
    }
    bars.push({
      time,
      open: group[0]!.open,
      close: group.at(-1)!.close,
      high: Math.max(...group.map((bar) => bar.high)),
      low: Math.min(...group.map((bar) => bar.low)),
      volume: group
        .reduce((sum, bar) => sum.plus(bar.volume), new Decimal(0))
        .toNumber(),
    });
  }
  return { bars, skipped };
}

export function isCurrent(bar: Candle, period: Period, now: number) {
  return bar.time <= now && now < bar.time + intervals[period] * 60;
}
