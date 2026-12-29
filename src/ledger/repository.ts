import { notify, localChange } from "../local/events";
import { database } from "../local/database";
import { initial, LedgerError, validate, type Ledger } from "./model";

export async function readLedger() {
  const db = await database();
  return validate((await db.get("portfolio", "local")) ?? initial);
}
export async function writeLedger(candidate: Ledger) {
  const next = validate({ ...candidate, revision: candidate.revision + 1 });
  const db = await database();
  const tx = db.transaction(["portfolio", "outbox"], "readwrite");
  const saved = await tx.objectStore("portfolio").get("local");
  if ((saved?.revision ?? 0) !== candidate.revision)
    throw new LedgerError(
      "Portafoglio modificato in un’altra scheda. Ricarica prima di riprovare.",
    );
  await Promise.all([
    tx.objectStore("portfolio").put(next, "local"),
    tx.objectStore("outbox").put(next.revision, "portfolio"),
    tx.done,
  ]);
  notify(localChange);
  return next;
}
