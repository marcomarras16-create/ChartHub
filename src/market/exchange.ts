import { openDB } from "idb";
import { localTime } from "../ledger/time";
import { record } from "./kraken";

// L'intera serie pubblica è identica per tutte le operazioni. Nessuna data
// del portafoglio nella richiesta. Conservare solo le colonne date e USD.
export const ratesUrl =
  "https://cdn.jsdelivr.net/gh/datasets/euro-exchange-rates@main/data/daily.csv";
const maxSize = 3 * 1024 * 1024;
const dayMs = 86400000;
export function parseRates(csv: string) {
  if (csv.length > maxSize) throw new Error("Archivio cambi troppo grande");
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const fields = header!.split(",");
  const usd = fields.indexOf("USD");
  if (
    fields[0] !== "date" ||
    usd < 1 ||
    fields.lastIndexOf("USD") !== usd ||
    !lines.length ||
    lines.length > 20000
  )
    throw new Error("Archivio cambi non valido");
  let previous = "";
  return lines.map((line) => {
    const row = line.split(",");
    const date = row[0]!,
      rate = row[usd];
    if (
      row.length !== fields.length ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date <= previous ||
      !rate ||
      !/^\d{1,3}(\.\d{1,12})?$/.test(rate) ||
      Number(rate) <= 0
    )
      throw new Error("Cambio non valido");
    previous = date;
    return { date, rate };
  });
}
export type FxSource = { provider: "ECB"; date: string };
export function exchangeDay(iso: string) {
  // Francoforte e Roma condividono il calendario CET/CEST per tutta la serie.
  return localTime(iso, "Europe/Rome").slice(0, 10);
}
export function lookupRate(rates: ReturnType<typeof parseRates>, iso: string) {
  const day = exchangeDay(iso);
  let index = rates.length - 1;
  while (index >= 0 && rates[index]!.date > day) index--;
  const row = rates[index];
  if (!row || Date.parse(day) - Date.parse(row.date) > 7 * dayMs) return;
  return {
    value: row.rate,
    source: { provider: "ECB", date: row.date } as FxSource,
  };
}

async function readCache() {
  const db = await openDB("charthub-fx", 1, {
    upgrade(db) {
      db.createObjectStore("rates");
    },
  });
  try {
    const saved: unknown = await db.get("rates", "EURUSD");
    if (
      record(saved) &&
      typeof saved.csv === "string" &&
      typeof saved.received === "number" &&
      saved.received <= Date.now()
    )
      return { rates: parseRates(saved.csv), received: saved.received };
  } finally {
    db.close();
  }
}
async function storeRates(rates: ReturnType<typeof parseRates>) {
  const csv = [
    "date,USD",
    ...rates.map(({ date, rate }) => date + "," + rate),
  ].join("\n");
  const db = await openDB("charthub-fx", 1);
  try {
    await db.put("rates", { csv, received: Date.now() }, "EURUSD");
  } finally {
    db.close();
  }
}

export async function exchangeAt(iso: string, signal: AbortSignal) {
  const cache = await readCache().catch(() => undefined);
  const previous = cache && lookupRate(cache.rates, iso);
  if (
    !navigator.onLine ||
    signal.aborted ||
    (cache &&
      (Date.now() - cache.received < 6 * 3600000 ||
        (previous && cache.rates.at(-1)!.date >= exchangeDay(iso))))
  )
    return previous;
  try {
    const response = await fetch(ratesUrl, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-cache",
    });
    if (
      !response.ok ||
      Number(response.headers.get("content-length")) > maxSize
    )
      return previous;
    const rates = parseRates(await response.text());
    if (cache && rates.at(-1)!.date < cache.rates.at(-1)!.date) return previous;
    await storeRates(rates).catch(() => {});
    return lookupRate(rates, iso);
  } catch {
    return previous;
  }
}
