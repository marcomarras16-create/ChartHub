import { it, expect } from "vitest";
import { defaults } from "../chart/options";
import { initial } from "../ledger/model";
import { check, type Backup } from "../local/backup";
import { changes, combine, parseRemote } from "./merge";

const time = "2025-03-01T00:00:00.000Z";
const buy = {
  id: crypto.randomUUID(),
  instrumentId: "btc-USD",
  stableSequence: 1,
  type: "BUY",
  occurredAtUtc: time,
  createdAt: time,
  updatedAt: time,
  quantityDecimal: "10",
  unitPriceDecimal: "1",
  feeDecimal: "0",
  note: "",
};
const blank = check({
  schemaVersion: 1,
  exportedAt: time,
  instruments: initial.instruments,
  ledger: [],
  annotations: [],
  quoteSnapshots: [],
  preferences: { chart: defaults, hidden: false, defaults: {} },
});
const data = check({ ...blank, ledger: [buy] });
const state = (data: Backup, revision = 1, deleted: string[] = []) =>
  parseRemote({ revision, payload: { data, deleted } });
const base = state(data);
it("rigioca un solo acquisto dopo retry e ignora gli orologi", () => {
  const later = check({ ...data, exportedAt: "2026-03-01T00:00:00.000Z" });
  expect(changes(data, later)).toBe(0);
  expect(combine(later, base, null).payload?.data.ledger).toEqual([buy]);
});
it("conserva entrambe le operazioni concorrenti, anche con uguale sequenza", () => {
  const add = (q: string) =>
    check({
      ...data,
      ledger: [
        buy,
        {
          ...buy,
          id: crypto.randomUUID(),
          quantityDecimal: q,
          stableSequence: 2,
        },
      ],
    });
  const plan = combine(add("1"), state(add("2"), 2), base);
  expect(
    plan.payload?.data.ledger.map((t) => [t.quantityDecimal, t.stableSequence]),
  ).toEqual([
    ["10", 1],
    ["2", 2],
    ["1", 3],
  ]);
});
it("blocca due vendite separatamente valide ma incompatibili senza applicare modifiche parziali", () => {
  const sell = () =>
    check({
      ...data,
      ledger: [
        buy,
        {
          ...buy,
          id: crypto.randomUUID(),
          stableSequence: 2,
          type: "SELL",
          quantityDecimal: "6",
        },
      ],
    });
  expect(combine(sell(), state(sell(), 2), base).payload).toBeUndefined();
  expect(data.ledger).toHaveLength(1);
});
it("cancellazione, prima unione con tombstone, conflitto modifica/cancellazione e scelta esplicita", () => {
  const key = "ledger/" + buy.id;
  const removed = state(blank, 2, [key]);
  expect(combine(blank, base, base).payload?.deleted).toEqual([key]);
  expect(combine(data, removed, base).payload?.data.ledger).toHaveLength(0);
  expect(combine(data, removed, null).conflicts).toHaveLength(1);
  const changed = check({ ...data, ledger: [{ ...buy, note: "revisione" }] });
  expect(combine(changed, removed, base).conflicts).toHaveLength(1);
  expect(combine(changed, removed, base, "device").payload?.deleted).toEqual(
    [],
  );
  expect(
    combine(changed, removed, base, "cloud").payload?.data.ledger,
  ).toHaveLength(0);
});
it("unisce preferenze indipendenti e segnala lo stesso campo modificato", () => {
  const a = structuredClone(data),
    b = structuredClone(data);
  a.preferences.chart.grid = false;
  b.preferences.chart.volume = true;
  expect(
    combine(a, state(b, 2), base).payload?.data.preferences.chart,
  ).toMatchObject({ grid: false, volume: true });
  a.preferences.chart.theme = "light";
  b.preferences.chart.theme = "system";
  expect(combine(a, state(b, 2), base).conflicts[0]?.key).toBe("chart/theme");
});
it("rifiuta revisioni, tombstone e contenuto remoto non validi", () => {
  expect(() => state(data, 0)).toThrow();
  expect(() => state(data, 1, ["ledger/" + buy.id])).toThrow();
  expect(() =>
    parseRemote({
      revision: 2,
      payload: { data: { ...data, extra: "cache" }, deleted: [] },
    }),
  ).toThrow();
});
it("segnala due possibili eseguiti duplicati senza eliminare UUID indipendenti", () => {
  const copy = check({
    ...data,
    ledger: [{ ...buy, id: crypto.randomUUID() }],
  });
  const result = combine(copy, base, null);
  expect(result.duplicates).toHaveLength(1);
  expect(result.payload?.data.ledger).toHaveLength(2);
});
