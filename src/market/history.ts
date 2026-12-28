import { months, parseBar, type Candle } from "./kraken";

export const day = 86400;
export const isoDay = (time: number) =>
  new Date(time * 1000).toISOString().slice(0, 10);

export function closedDay(bar: Candle, now: number) {
  if (
    bar.time < Date.UTC(2013, 0, 1) / 1000 ||
    bar.time % day !== 0 ||
    bar.time + day > now
  )
    throw new Error("Giorno UTC non valido o ancora aperto");
  return bar;
}

// Il CSV Kraken non identifica la coppia nelle righe. Accettare solo il membro
// giornaliero estratto e verificare anche la griglia e la settima colonna.
export async function readDaily(
  file: Blob & { name: string },
  now: number,
  progress: (rows: number) => void,
) {
  if (!/^(XBT|BTC)USD_1440\.csv$/i.test(file.name))
    throw new Error(
      "Scegli XBTUSD_1440.csv o BTCUSD_1440.csv estratto dall’archivio Kraken.",
    );
  if (file.size > 2 * 1024 * 1024) throw new Error("CSV oltre 2 MiB.");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    await file.arrayBuffer(),
  );
  const rows = text.trim().split(/\r?\n/);
  if (!text.trim() || rows.length > 20000)
    throw new Error("File vuoto o oltre 20.000 righe.");
  const bars = new Map<number, Candle>();
  for (const [i, row] of rows.entries()) {
    if (i && i % 500 === 0) {
      progress(i);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const fields = row.split(",");
    try {
      if (
        fields.length !== 7 ||
        !/^\d{10}$/.test(fields[0]!) ||
        !/^\d+$/.test(fields[6]!) ||
        !Number.isSafeInteger(Number(fields[6])) ||
        Number(fields[6]) < 1
      )
        throw new Error("Formato OHLCVT non valido");
      // Nei primi anni si trovano anche piccoli volumi in notazione scientifica.
      const values = fields
        .slice(1, 6)
        .map((value) =>
          /^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(value) ? Number(value) : NaN,
        );
      const bar = closedDay(
        parseBar(Number(fields[0]), values, values[4]),
        now,
      );
      if (bar.volume <= 0) throw new Error("Volume non valido");
      const prior = bars.get(bar.time);
      if (
        prior &&
        (prior.open !== bar.open ||
          prior.high !== bar.high ||
          prior.low !== bar.low ||
          prior.close !== bar.close ||
          prior.volume !== bar.volume)
      )
        throw new Error("Duplicati discordanti");
      bars.set(bar.time, bar);
    } catch (e) {
      throw new Error(
        `Riga ${i + 1} · ${e instanceof Error ? e.message : "Dato non valido"}`,
        { cause: e },
      );
    }
  }
  return {
    bars: [...bars.values()].sort((a, b) => a.time - b.time),
    duplicates: rows.length - bars.size,
  };
}

// Serie già ordinate e uniche. Prevale la seconda, anche per il volume.
export function mergeBars(older: Candle[], newer: Candle[]) {
  if (!older.length) return newer;
  if (!newer.length) return older;
  const result: Candle[] = [];
  let i = 0;
  for (const bar of newer) {
    while (i < older.length && older[i]!.time < bar.time)
      result.push(older[i++]!);
    if (older[i]?.time === bar.time) i++;
    result.push(bar);
  }
  return result.concat(older.slice(i));
}

export function missing(bars: Candle[], step: number) {
  let count = 0;
  for (let i = 1; i < bars.length; i++) {
    const delta = bars[i]!.time - bars[i - 1]!.time;
    if (delta !== step) count += Math.max(1, Math.ceil(delta / step) - 1);
  }
  return count;
}

export function findBar(bars: Candle[], time: number) {
  let lo = 0,
    hi = bars.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const bar = bars[mid]!;
    if (bar.time === time) return bar;
    if (bar.time < time) lo = mid + 1;
    else hi = mid;
  }
}

// Calcolare una volta i mesi definitivi. Solo l'ultimo gruppo cambia al tick.
export function calendar(days: Candle[], partial?: Candle) {
  const end = partial?.time ?? days.at(-1)?.time;
  if (!end) return { bars: [], skipped: 0 };
  return months(partial ? [...days, partial] : days, partial ? end : end + day);
}

export function prepareDays(
  archive: Candle[],
  closed: Candle[],
  openTime: number | undefined,
  monthly: boolean,
) {
  const days = mergeBars(archive, closed);
  const gaps =
    missing(days, day) +
    (openTime && days.length
      ? Math.max(0, (openTime - days.at(-1)!.time) / day - 1)
      : 0);
  if (!monthly || !openTime) {
    const fixed = monthly ? calendar(days) : { bars: days, skipped: 0 };
    return (open?: Candle) => ({
      ...fixed,
      bars: open ? fixed.bars.concat(open) : fixed.bars,
      gaps,
    });
  }
  const date = new Date(openTime * 1000);
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000;
  let split = days.length;
  while (split && days[split - 1]!.time >= start) split--;
  const fixed = calendar(days.slice(0, split));
  const tail = days.slice(split);
  return (open?: Candle) => {
    const current = calendar(tail, open);
    return {
      bars: fixed.bars.concat(current.bars),
      skipped: fixed.skipped + current.skipped,
      gaps,
    };
  };
}
