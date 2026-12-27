import { expect, it } from "vitest";
import {
  amounts,
  decimal,
  initial,
  markerPrice,
  replay,
  validate,
  valuation,
  type Trade,
  type Instrument,
} from "./model";
import { localTime, utcTime } from "./time";
const etp: Instrument = {
  ...initial.instruments[1]!,
  id: "a",
  kind: "ETP",
  displayName: "Titolo",
};
const now = "2024-01-01T10:00:00.000Z";
function entry(
  n: number,
  type: Trade["type"],
  q: string,
  p: string,
  fee = "1",
): Trade {
  const base = {
    id: String(n),
    instrumentId: "a",
    stableSequence: n,
    occurredAtUtc: now,
    createdAt: now,
    updatedAt: now,
    quantityDecimal: q,
    note: "",
  };
  return type === "OPEN"
    ? { ...base, type, costDecimal: p }
    : { ...base, type, unitPriceDecimal: p, feeDecimal: fee };
}
const a = entry(1, "BUY", "10", "6"),
  b = entry(2, "BUY", "10", "7"),
  c = entry(3, "SELL", "5", "8");
it("riproduce il caso di accettazione, anche a parità di istante", () => {
  const first = replay(etp, [a]),
    both = replay(etp, [a, b]),
    sold = replay(etp, [c, b, a]);
  expect(
    [first, both, sold].map((s) =>
      [s.quantity, s.cost, s.average, s.realized].map(String),
    ),
  ).toEqual([
    ["10", "61", "6.1", "0"],
    ["20", "132", "6.6", "0"],
    ["15", "99", "6.6", "6"],
  ]);
  expect(amounts("SELL", "5", "8", "1").net.toString()).toBe("39");
  const v = valuation(sold, "8");
  expect([
    v.value?.toString(),
    v.unrealized?.toString(),
    v.percent?.toFixed(4),
  ]).toEqual(["120", "21", "21.2121"]);
  expect(valuation(sold)).toEqual({});
  expect(() => replay(etp, [a, b, c, entry(4, "SELL", "16", "8")])).toThrow(
    /disponibilità/,
  );
  const closed = replay(etp, [a, b, c, entry(4, "SELL", "15", "8")]);
  expect(closed.average).toBeUndefined();
  expect(closed.cost.isZero()).toBe(true);
  expect(closed.realized.toString()).toBe("26");
});
it("blocca edit, retrodatazioni e cancellazioni incompatibili anche se il saldo finale è positivo", () => {
  const later = { ...b, occurredAtUtc: "2025-01-01T00:00:00.000Z" };
  expect(() => replay(etp, [c, later])).toThrow();
  expect(() =>
    replay(etp, [{ ...a, quantityDecimal: "4" }, c, later]),
  ).toThrow();
  expect(() =>
    replay(etp, [a, { ...c, occurredAtUtc: "2020-01-01T00:00:00.000Z" }]),
  ).toThrow();
  expect(replay(etp, [a, c]).cost.toFixed()).toBe("30.5");
});
it("saldo iniziale unico senza marker, vendite frazionate e chiusura esatta", () => {
  const open = entry(1, "OPEN", "3", "10");
  expect(markerPrice(open, etp)).toBeUndefined();
  expect(() => replay(etp, [a, entry(2, "OPEN", "3", "3")])).toThrow(
    /saldo iniziale/,
  );
  const s = replay(etp, [
    open,
    entry(2, "SELL", "1", "5"),
    entry(3, "SELL", "2", "6"),
  ]);
  expect(s.cost.isZero()).toBe(true);
  expect(s.realized.toFixed(8)).toBe("5.00000000");
});
it("isola i ledger e preserva satoshi e commissioni decimali", () => {
  const btc = initial.instruments[0]!;
  const tx = {
    ...entry(4, "BUY", "0.00000001", "61234.56789001", "0.00000001"),
    instrumentId: btc.id,
  };
  const trades = [a, tx];
  expect(replay(btc, trades).cost.toFixed()).toBe("0.0006123556789001");
  expect(replay(etp, trades).cost.toString()).toBe("61");
  expect(markerPrice(tx, btc)).toBe("61234.56789001");
  expect(markerPrice(a, etp)).toBeUndefined();
  expect(() =>
    validate({ ...initial, instruments: [etp], trades: [a, a] }),
  ).toThrow();
});
it("PMC USD storico BTC/EUR solo con cambi completi, reset alla chiusura", () => {
  const btc = { ...etp, kind: "BTC" as const };
  const first = { ...a, fxUsdPerEurDecimal: "1.2" },
    second = { ...b, fxUsdPerEurDecimal: "1.1" };
  expect(replay(btc, [first, b]).averageUsd).toBeUndefined();
  expect(replay(btc, [first, second, c]).averageUsd?.toFixed()).toBe("7.565");
  expect(
    replay(btc, [
      a,
      entry(2, "SELL", "10", "6"),
      { ...second, stableSequence: 3 },
    ]).averageUsd?.toFixed(),
  ).toBe("7.81");
});
it("rifiuta valori non validi e commissioni superiori all'incasso", () => {
  for (const bad of [
    "",
    "-2",
    "NaN",
    "Infinity",
    "1e6",
    "0",
    "0.000000001",
    "1,5",
  ])
    expect(() => decimal(bad, "Prezzo", 8)).toThrow();
  expect(() => amounts("BUY", "1", "1", "-1")).toThrow();
  expect(() => amounts("SELL", "1", "1", "2")).toThrow();
});
it("rispetta il fuso, segnala ora saltata o doppia e conserva l'istante su edit", () => {
  const zone = "Europe/Rome";
  expect(utcTime("2024-04-01T12:15", zone)).toBe("2024-04-01T10:15:00.000Z");
  expect(() => utcTime("2024-03-31T02:15", zone)).toThrow();
  expect(() => utcTime("2024-10-27T02:15", zone)).toThrow(/ambigua/);
  const original = "2024-10-27T01:15:00.000Z";
  expect(utcTime(localTime(original, zone), zone, original)).toBe(original);
  expect(utcTime(localTime(now, "UTC"), "UTC")).toBe(now);
});
it("il riferimento del grafico non valuta il titolo né modifica il suo prezzo di carico", () => {
  const buy = {
    ...a,
    referenceBtcUsdDecimal: "62000.25",
    referenceType: "chart" as const,
  };
  const position = replay(etp, [buy]);
  expect(markerPrice(buy, etp)).toBe("62000.25");
  expect(position.average?.toFixed()).toBe("6.1");
  expect(valuation(position).value).toBeUndefined();
  expect(valuation(position, "5").unrealized?.toFixed()).toBe("-11");
});
it("rifiuta quotazioni incompatibili e campi opzionali non validi", () => {
  const book = { ...initial, instruments: [etp] };
  const quote = {
    instrumentId: etp.id,
    asOfUtc: now,
    currency: etp.currency,
    priceDecimal: "8",
    sourceType: "manual" as const,
  };
  expect(() =>
    validate({ ...book, quotes: [{ ...quote, currency: "USD" }] }),
  ).toThrow();
  expect(() =>
    validate({ ...book, quotes: [{ ...quote, priceDecimal: "0" }] }),
  ).toThrow();
  expect(() =>
    validate({ ...book, quotes: [{ ...quote, asOfUtc: "2024-01-01" }] }),
  ).toThrow();
  expect(() =>
    replay(etp, [{ ...a, referenceBtcUsdDecimal: "-60" }]),
  ).toThrow();
  expect(() => replay(etp, [{ ...a, fxUsdPerEurDecimal: "0" }])).toThrow();
});
