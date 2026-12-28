import { it, expect } from "vitest";
import { check, decode, maxBytes, merge } from "./backup";
import { defaults } from "../chart/options";
import { initial } from "../ledger/model";
import { createDrawing } from "../drawing/model";

const date = "2025-03-01T00:00:00.000Z";
const id = "0873f885-db89-40fd-81b3-c1101caae540";
const buy = {
  id,
  stableSequence: 1,
  instrumentId: "btc-USD",
  type: "BUY",
  occurredAtUtc: date,
  createdAt: date,
  updatedAt: date,
  quantityDecimal: "0.00000001",
  unitPriceDecimal: "67001.0100",
  feeDecimal: "0.000000002",
  note: "prova <b>test</b> 🟢",
};
const item = createDrawing("level", [{ timeUtc: date, priceUsd: "60000" }], {});
const sample = check({
  schemaVersion: 1,
  exportedAt: date,
  ledger: [buy],
  instruments: initial.instruments,
  quoteSnapshots: [
    {
      instrumentId: "btc-EUR",
      priceDecimal: "100.123000",
      currency: "EUR",
      sourceType: "manual",
      asOfUtc: date,
    },
  ],
  annotations: [item],
  preferences: {
    chart: defaults,
    hidden: false,
    defaults: { level: item.style },
  },
});
it("round trip di decimali, note Unicode, quotazioni, preferenze e disegni", () => {
  expect(decode(JSON.stringify(sample))).toEqual(sample);
  expect(merge(sample, sample)).toEqual(sample);
});
it("conserva preferenze e sequenza locale, assegna sequenze nuove e deduplica al secondo import", () => {
  const file = check({
    ...sample,
    ledger: [{ ...buy, id: crypto.randomUUID() }],
    preferences: { ...sample.preferences, hidden: true },
  });
  const result = merge(sample, file);
  expect(result.ledger.map((t) => t.stableSequence)).toEqual([1, 2]);
  expect(result.preferences.hidden).toBe(false);
  expect(merge(result, file)).toEqual(result);
  expect(() =>
    merge(
      result,
      check({ ...sample, ledger: [{ ...buy, note: "modificata" }] }),
    ),
  ).toThrow(/Conflitto/);
});
it("rifiuta versioni sconosciute, riferimenti rotti, duplicati, vendite impossibili e tipi alterati", () => {
  for (const patch of [
    { schemaVersion: 2 },
    { ledger: [buy, buy] },
    { ledger: [{ ...buy, type: "SELL" }] },
    { ledger: [{ ...buy, instrumentId: crypto.randomUUID() }] },
    { ledger: [{ ...buy, quantityDecimal: 1 }] },
    { ledger: [{ ...buy, feeDecimal: "-2" }] },
    { instruments: [] },
    { quoteSnapshots: [{ ...sample.quoteSnapshots[0], currency: "USD" }] },
    { annotations: [item, item] },
    { annotations: [{ ...item, style: { ...item.style, color: "url(x)" } }] },
    {
      preferences: {
        ...sample.preferences,
        chart: { ...defaults, quick: ["1D", "1D"] },
      },
    },
    { preferences: { ...sample.preferences, defaults: { alien: item.style } } },
  ])
    expect(() => check({ ...sample, ...patch })).toThrow();
});
it("blocca JSON corrotto, proprietà pericolose e file troppo grandi", () => {
  for (const input of [
    "[",
    "null",
    '{"__proto__":{}}',
    '{"constructor":{}}',
    " ".repeat(maxBytes + 1),
  ])
    expect(() => decode(input)).toThrow();
});

it("conserva le fonti della stima ETP e rifiuta metadati senza valore o fuori intervallo", () => {
  const etp = {
    ...initial.instruments[1]!,
    id: crypto.randomUUID(),
    kind: "ETP",
  };
  const entry = {
    ...buy,
    instrumentId: etp.id,
    referenceType: "kraken",
    referenceBtcUsdDecimal: "62500.5",
    btcSource: { origin: "archive", period: "1D", edge: "open", asOfUtc: date },
    fxUsdPerEurDecimal: "1.1234",
    fxSource: { provider: "ECB", date: "2025-02-28" },
  };
  const file = {
    ...sample,
    instruments: [...initial.instruments, etp],
    ledger: [entry],
  };
  expect(decode(JSON.stringify(file))).toEqual(file);
  for (const patch of [
    { referenceType: "manual" },
    { btcSource: undefined },
    { btcSource: { ...entry.btcSource, asOfUtc: "2025-02-01T00:00:00.000Z" } },
    { fxSource: { provider: "ECB", date: "2025-03-02" } },
    { fxUsdPerEurDecimal: undefined },
  ]) {
    expect(() =>
      check({ ...file, ledger: [{ ...entry, ...patch }] }),
    ).toThrow();
  }
});
