import type { Link } from "../sync/merge";
import { notify, localChange } from "./events";
import { openDB, type DBSchema } from "idb";
import { readOptions, type Options } from "../chart/options";
import { validDrawing, type Book } from "../drawing/model";
import type { Ledger } from "../ledger/model";
import type { Backup } from "./backup";

export type Document = { revision: number; book: Book };
export type Settings = { revision: number; options: Options };
interface LocalDB extends DBSchema {
  sync: { key: string; value: Link };
  outbox: { key: string; value: number };
  portfolio: { key: string; value: Ledger };
  annotations: { key: string; value: Document };
  preferences: { key: string; value: Settings };
  recovery: { key: string; value: Backup };
}

// Porta anche il vecchio archivio alla v2 per impedire scritture v1
// dopo la lettura. I record originali restano intatti.
async function legacyDrawings() {
  const db = await openDB("charthub-drawings", 2, {
    upgrade(db, version) {
      if (!version) db.createObjectStore("annotations");
    },
  });
  try {
    const saved: Document | undefined = await db.get("annotations", "BTC/USD");
    if (saved && !saved.book.items.every(validDrawing))
      throw new Error("Archivio non valido");
    return (
      saved ?? { revision: 0, book: { items: [], hidden: false, defaults: {} } }
    );
  } finally {
    db.close();
  }
}

async function connect() {
  const db = await openDB<LocalDB>("charthub-ledger", 3, {
    upgrade(db, version) {
      if (!version) db.createObjectStore("portfolio");
      db.createObjectStore("sync");
      db.createObjectStore("outbox");
      if (version >= 2) return;
      db.createObjectStore("annotations");
      db.createObjectStore("preferences");
      db.createObjectStore("recovery");
    },
    blocking() {
      db.close();
      connection = undefined;
    },
    terminated() {
      connection = undefined;
    },
  });
  try {
    if (!(await db.get("preferences", "local"))) {
      const drawings = await legacyDrawings();
      const settings = { revision: 0, options: readOptions() };
      // Un'altra scheda potrebbe aver già completato la migrazione.
      const tx = db.transaction(["annotations", "preferences"], "readwrite");
      if (!(await tx.objectStore("preferences").get("local"))) {
        await Promise.all([
          tx.objectStore("annotations").add(drawings, "BTC/USD"),
          tx.objectStore("preferences").add(settings, "local"),
          tx.done,
        ]);
      } else await tx.done;
    }
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}

let connection: ReturnType<typeof connect> | undefined;
export function database() {
  return (connection ??= connect().catch((e) => {
    connection = undefined;
    throw e;
  }));
}
export async function readSettings() {
  const db = await database();
  return (await db.get("preferences", "local"))!;
}
// Una scrittura può usare la revisione successiva soltanto se quella
// precedente è riuscita. In caso di conflitto fermare la coda fino al reload.
let pending = Promise.resolve();
export function writeSettings(settings: Settings) {
  pending = pending.then(() => persistSettings(settings));
  return pending;
}
export async function flushSettings() {
  // Dopo un errore il backup deve poter leggere l'ultima versione persistita.
  await pending.catch(() => {});
}
async function persistSettings(settings: Settings) {
  const db = await database();
  const tx = db.transaction(["preferences", "outbox"], "readwrite");
  const saved = await tx.objectStore("preferences").get("local");
  if (saved?.revision !== settings.revision)
    throw new Error("Preferenze modificate in un’altra scheda.");
  const write = tx
    .objectStore("preferences")
    .put({ ...settings, revision: settings.revision + 1 }, "local");
  // Avvia il commit appena l'ultima richiesta è in coda, prima di un possibile reload.
  const queued = tx
    .objectStore("outbox")
    .put(settings.revision + 1, "preferences");
  tx.commit?.();
  await Promise.all([write, queued, tx.done]);
  notify(localChange);
}
