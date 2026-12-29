import { notify, localChange } from "../local/events";
import { database, type Document } from "../local/database";
import { validDrawing, type Book } from "./model";

export class RevisionConflict extends Error {}
export async function readBook(): Promise<Document> {
  const db = await database();
  const saved = await db.get("annotations", "BTC/USD");
  if (!saved)
    return { revision: 0, book: { items: [], hidden: false, defaults: {} } };
  if (!saved.book.items.every(validDrawing))
    throw new Error("Archivio non valido");
  return saved;
}

// Verifica nella stessa transazione per non sovrascrivere una seconda scheda.
export async function writeBook(book: Book, revision: number) {
  const db = await database();
  const tx = db.transaction(["annotations", "outbox"], "readwrite");
  const saved = await tx.objectStore("annotations").get("BTC/USD");
  if ((saved?.revision ?? 0) !== revision)
    throw new RevisionConflict(
      "Disegni aggiornati in un’altra scheda. Ricarica prima di modificare.",
    );
  await Promise.all([
    tx
      .objectStore("annotations")
      .put({ book, revision: revision + 1 }, "BTC/USD"),
    tx.objectStore("outbox").put(revision + 1, "annotations"),
    tx.done,
  ]);
  notify(localChange);
}
