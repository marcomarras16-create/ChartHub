import { openDB, type DBSchema } from "idb";
import { validDrawing, type Book } from "./model";

export class RevisionConflict extends Error {}
type Document = { revision: number; book: Book };
interface DrawingDB extends DBSchema {
  annotations: { key: string; value: Document };
}
function open() {
  return openDB<DrawingDB>("charthub-drawings", 1, {
    upgrade(db) {
      db.createObjectStore("annotations");
    },
  });
}
export async function readBook(): Promise<Document> {
  const db = await open();
  try {
    const saved = await db.get("annotations", "BTC/USD");
    if (!saved)
      return { revision: 0, book: { items: [], hidden: false, defaults: {} } };
    if (!saved.book.items.every(validDrawing))
      throw new Error("Archivio non valido");
    return saved;
  } finally {
    db.close();
  }
}

// Verifica nella stessa transazione per non sovrascrivere una seconda scheda.
export async function writeBook(book: Book, revision: number) {
  const db = await open();
  try {
    const tx = db.transaction("annotations", "readwrite");
    const saved = await tx.store.get("BTC/USD");
    if ((saved?.revision ?? 0) !== revision)
      throw new RevisionConflict(
        "Disegni aggiornati in un’altra scheda. Ricarica prima di modificare.",
      );
    await tx.store.put({ book, revision: revision + 1 }, "BTC/USD");
    await tx.done;
  } finally {
    db.close();
  }
}
