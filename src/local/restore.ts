import type { Link } from "../sync/merge";
import { notify, refreshed, localChange } from "./events";
import { initial } from "../ledger/model";
import { database, flushSettings } from "./database";
import { check, latestSequence, maxBytes, type Backup } from "./backup";

const stores = [
  "sync",
  "outbox",
  "portfolio",
  "annotations",
  "preferences",
] as const;
export async function snapshot() {
  await flushSettings();
  const db = await database();
  const tx = db.transaction(stores);
  const [ledger, drawings, settings, link, queued] = await Promise.all([
    tx.objectStore("portfolio").get("local"),
    tx.objectStore("annotations").get("BTC/USD"),
    tx.objectStore("preferences").get("local"),
    tx.objectStore("sync").get("account"),
    tx.objectStore("outbox").count(),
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
    link,
    queued,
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

export async function restore(
  before: Snapshot,
  candidate: Backup,
  sync?: {
    link: Link;
    pending: boolean;
    backup?: boolean;
    remote?: Backup;
    apply: boolean;
  },
) {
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
    if (sync) {
      const links = tx.objectStore("sync");
      const prior = await links.get("account");
      if (
        prior?.tag !== before.link?.tag ||
        (prior && prior.owner !== sync.link.owner)
      )
        throw new Error("Sessione cambiata.");
      await links.put(sync.link, "account");
      await tx.objectStore("outbox").clear();
      if (sync.pending) await tx.objectStore("outbox").put(1, "merged");
      if (sync.backup) {
        await tx
          .objectStore("recovery")
          .put(previous, prior ? "conflict" : "first");
        if (sync.remote)
          await tx
            .objectStore("recovery")
            .put(sync.remote, prior ? "conflictRemote" : "firstRemote");
      }
      if (!sync.apply) {
        await tx.done;
        return;
      }
    } else await tx.objectStore("outbox").put(1, "restore");
    const { chart, ...style } = next.preferences;
    // Snapshot preventivo e sostituzione sono indivisibili, anche con quota esaurita.
    if (!sync) await tx.objectStore("recovery").put(previous, "last");
    await ledger.put(
      {
        revision: Math.max(l + 1, latestSequence(next)),
        instruments: next.instruments,
        trades: next.ledger,
        quotes: next.quoteSnapshots,
      },
      "local",
    );
    if (
      !sync ||
      JSON.stringify([
        previous.annotations,
        previous.preferences.defaults,
        previous.preferences.hidden,
      ]) !==
        JSON.stringify([
          next.annotations,
          next.preferences.defaults,
          next.preferences.hidden,
        ])
    )
      await drawings.put(
        { revision: d + 1, book: { ...style, items: next.annotations } },
        "BTC/USD",
      );
    if (
      !sync ||
      JSON.stringify(previous.preferences.chart) !== JSON.stringify(chart)
    )
      await settings.put({ revision: p + 1, options: chart }, "local");
    await tx.done;
    notify(sync ? refreshed : localChange);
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
