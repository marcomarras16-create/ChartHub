import { useMemo, useState } from "react";
import { LedgerError, type Instrument, type Position } from "../ledger/model";
import { blank, exposure, simulate, type Scenario } from "./model";

// Stato esclusivamente in memoria. Nessun accesso al repository o ai comandi del ledger.
export function useSimulation(instrument: Instrument, position: Position) {
  const [draft, setDraft] = useState({
    instrumentId: instrument.id,
    fields: blank,
  });
  if (draft.instrumentId !== instrument.id)
    setDraft({ instrumentId: instrument.id, fields: blank });
  const fields = draft.instrumentId === instrument.id ? draft.fields : blank;
  const historical = useMemo(
    () => exposure(instrument, position),
    [instrument, position],
  );
  const allowConstant =
    instrument.kind === "ETP" &&
    historical.status === "missing" &&
    historical.fx &&
    !historical.reference &&
    !historical.unverified;
  const uniform = allowConstant && fields.constant;
  const base = useMemo(
    () => (uniform ? exposure(instrument, position, true) : historical),
    [uniform, instrument, position, historical],
  );
  const { result, error } = useMemo(() => {
    if (
      base.status === "missing" ||
      !fields.amount.trim() ||
      !fields.target.trim()
    )
      return {};
    try {
      return { result: simulate(base, fields) };
    } catch (e) {
      if (e instanceof LedgerError) return { error: e.message };
      throw e;
    }
  }, [fields, base]);
  function update(patch: Partial<Scenario>) {
    setDraft({ instrumentId: instrument.id, fields: { ...fields, ...patch } });
  }
  return {
    fields,
    update,
    clear: () => update(blank),
    historical,
    base,
    allowConstant,
    uniform,
    result,
    error,
  };
}
export type Simulation = ReturnType<typeof useSimulation>;
