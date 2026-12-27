import { openDB, type DBSchema } from "idb";
import { initial, LedgerError, validate, type Ledger } from "./model";

interface LedgerDB extends DBSchema {
  portfolio: { key: string; value: Ledger };
}
function open() {
  return openDB<LedgerDB>("charthub-ledger", 1, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) db.createObjectStore("portfolio");
    },
  });
}
export async function readLedger() {
  const db = await open();
  try {
    return validate((await db.get("portfolio", "local")) ?? initial);
  } finally {
    db.close();
  }
}
export async function writeLedger(candidate: Ledger) {
  const next = validate({ ...candidate, revision: candidate.revision + 1 });
  const db = await open();
  try {
    const tx = db.transaction("portfolio", "readwrite");
    const saved = await tx.store.get("local");
    if ((saved?.revision ?? 0) !== candidate.revision)
      throw new LedgerError(
        "Portafoglio modificato in un’altra scheda. Ricarica prima di riprovare.",
      );
    await Promise.all([tx.store.put(next, "local"), tx.done]);
    return next;
  } finally {
    db.close();
  }
}
