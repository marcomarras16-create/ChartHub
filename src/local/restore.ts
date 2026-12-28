import { initial } from "../ledger/model";
import { database, flushSettings } from "./database";
import { check, latestSequence, maxBytes, type Backup } from "./backup";

const stores = ["portfolio", "annotations", "preferences"] as const;
export async function snapshot() {
  await flushSettings();
  const db = await database();
  const tx = db.transaction(stores);
  const [ledger, drawings, settings] = await Promise.all([
    tx.objectStore("portfolio").get("local"),
    tx.objectStore("annotations").get("BTC/USD"),
    tx.objectStore("preferences").get("local"),
    tx.done,
  ]);
  const portfolio = ledger ?? initial;
  if (!drawings || !settings) throw new Error("Archivio locale incompleto.");
  const { items, ...prefs } = drawings.book;
  const data = check({
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    instruments: portfolio.instruments,
    ledger: portfolio.trades,
    quoteSnapshots: portfolio.quotes,
    annotations: items,
    preferences: { ...prefs, chart: settings.options },
  });
  return {
    data,
    revisions: [
      portfolio.revision,
      drawings.revision,
      settings.revision,
    ] as const,
  };
}
export type Snapshot = Awaited<ReturnType<typeof snapshot>>;
export async function recovery() {
  const db = await database();
  const previous = await db.get("recovery", "last");
  return previous && check(previous);
}
export function serialize(data: Backup) {
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  if (blob.size > maxBytes)
    throw new Error("Il backup supera 10 MiB. Nessun dato modificato.");
  return blob;
}

export async function restore(before: Snapshot, candidate: Backup) {
  const next = check(candidate);
  serialize(next);
  const previous = check(before.data);
  serialize(previous);
  const db = await database();
  const tx = db.transaction([...stores, "recovery"], "readwrite");
  const ledger = tx.objectStore("portfolio"),
    drawings = tx.objectStore("annotations"),
    settings = tx.objectStore("preferences");
  const [l, d, p] = before.revisions;
  try {
    const [saved, book, prefs] = await Promise.all([
      ledger.get("local"),
      drawings.get("BTC/USD"),
      settings.get("local"),
    ]);
    if (
      (saved?.revision ?? 0) !== l ||
      book?.revision !== d ||
      prefs?.revision !== p
    )
      throw new Error("Dati modificati dopo l’anteprima. Ricarica e riprova.");
    const { chart, ...style } = next.preferences;
    // Snapshot preventivo e sostituzione sono indivisibili, anche con quota esaurita.
    await tx.objectStore("recovery").put(previous, "last");
    await ledger.put(
      {
        revision: Math.max(l + 1, latestSequence(next)),
        instruments: next.instruments,
        trades: next.ledger,
        quotes: next.quoteSnapshots,
      },
      "local",
    );
    await drawings.put(
      { revision: d + 1, book: { ...style, items: next.annotations } },
      "BTC/USD",
    );
    await settings.put({ revision: p + 1, options: chart }, "local");
    await tx.done;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* La richiesta fallita può aver già annullato la transazione. */
    }
    await tx.done.catch(() => {});
    throw error;
  }
}
