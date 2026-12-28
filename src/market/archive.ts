import { openDB, type DBSchema } from "idb";
import { closedDay, isoDay, mergeBars } from "./history";
import { parseBar, type Candle } from "./kraken";

type Stored = Omit<Candle, "time"> & { time: string };
interface Archive extends DBSchema {
  daily: { key: string; value: Stored[] };
}

// Separato sia dal backup che dalla cache calda a 720 barre.
function open() {
  return openDB<Archive>("charthub-kraken-archive", 1, {
    upgrade(db) {
      db.createObjectStore("daily");
    },
  });
}
function decode(rows: Stored[], year: string) {
  if (!Array.isArray(rows) || rows.length > 366)
    throw new Error("Archivio non valido");
  let previous = 0;
  return rows.map(({ time, open, high, low, close, volume }) => {
    const bar = closedDay(
      parseBar(Date.parse(time) / 1000, [open, high, low, close], volume),
      Date.now() / 1000,
    );
    if (
      time !== new Date(bar.time * 1000).toISOString() ||
      time.slice(0, 4) !== year ||
      bar.time <= previous
    )
      throw new Error("Archivio non valido");
    previous = bar.time;
    return bar;
  });
}

// Un unico commit IndexedDB per tutti gli anni del file, anche per gli
// aggiornamenti trimestrali. Validare tutti i blocchi prima di scrivere.
export async function saveDays(bars: Candle[]) {
  const groups = new Map<string, Candle[]>();
  for (const bar of bars) {
    const key = isoDay(bar.time).slice(0, 4);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(bar);
  }
  const db = await open();
  try {
    const tx = db.transaction("daily", "readwrite");
    const writes = await Promise.all(
      [...groups].map(async ([year, days]) => {
        const previous = decode((await tx.store.get(year)) ?? [], year);
        const rows = mergeBars(previous, days).map((bar) => ({
          ...bar,
          time: new Date(bar.time * 1000).toISOString(),
        }));
        return { year, rows };
      }),
    );
    // Anche un errore sincrono di put deve annullare gli anni già accodati.
    try {
      for (const { year, rows } of writes) await tx.store.put(rows, year);
      await tx.done;
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* Transazione già terminata. */
      }
      await tx.done.catch(() => {});
      throw error;
    }
  } finally {
    db.close();
  }
}

export async function archivePage(before?: string, size = 3) {
  const db = await open();
  try {
    const tx = db.transaction("daily");
    const keys = await tx.store.getAllKeys(
      before ? IDBKeyRange.upperBound(before, true) : undefined,
    );
    const years = keys.slice(-size);
    const blocks = await Promise.all(
      years.map(async (year) => decode((await tx.store.get(year))!, year)),
    );
    return {
      bars: blocks.flat(),
      before: years.length < keys.length ? years[0] : undefined,
    };
  } finally {
    db.close();
  }
}
export async function clearDays() {
  const db = await open();
  try {
    await db.clear("daily");
  } finally {
    db.close();
  }
}
