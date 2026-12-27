import { it, expect } from "vitest";
import { initial, replay, type Instrument, type Trade } from "../ledger/model";
import { blank, exposure, simulate } from "./model";

const eur: Instrument = {
  ...initial.instruments[1]!,
  kind: "ETP",
  id: "sample",
};
const usd: Instrument = { ...eur, currency: "USD" };
const time = "2024-01-01T00:00:00.000Z";
function entry(
  n: number,
  type: Trade["type"],
  quantity: string,
  price: string,
  fee = "0",
  ref?: string,
  fx?: string,
): Trade {
  const common = {
    id: String(n),
    instrumentId: eur.id,
    stableSequence: n,
    occurredAtUtc: time,
    createdAt: time,
    updatedAt: time,
    quantityDecimal: quantity,
    note: "",
    referenceBtcUsdDecimal: ref,
    fxUsdPerEurDecimal: fx,
  };
  return type === "OPEN"
    ? { ...common, type, costDecimal: price }
    : { ...common, type, unitPriceDecimal: price, feeDecimal: fee };
}
const open = entry(1, "OPEN", "1000", "9400", "0", "68100", "1.12");
const input = { ...blank, amount: "3000", target: "45000" };
const a = entry(1, "BUY", "10", "9.9", "1", "55000", "1.1"),
  b = entry(2, "BUY", "10", "19.8", "2", "60000", "1.2"),
  sell = entry(3, "SELL", "5", "58", "3", "40000", "1.4");
function ready(i: Instrument, entries: Trade[]) {
  const base = exposure(i, replay(i, entries));
  if (base.status !== "ready") throw Error("Base non disponibile");
  return base;
}
it("§4.4 · 9.400 EUR a 68.100 USD e 3.000 EUR a 45.000 USD, cambio costante", () => {
  const p = replay(eur, [open]);
  const before = JSON.stringify(p);
  const result = simulate(exposure(eur, p), input);
  expect(result.average.toFixed(8)).toBe("60576.75753228");
  expect(result.average.toFixed(0)).toBe("60577");
  expect(result.change?.toFixed(4)).toBe("-11.0473");
  expect(JSON.stringify(p)).toBe(before);
  expect(p.average?.toFixed()).toBe("9.4");
});
it("§4.3 · applica i cambi per acquisto alle commissioni e scarica U e S in proporzione", () => {
  const bought = ready(eur, [b, a]),
    partial = ready(eur, [sell, b, a]);
  expect(bought.cost.toFixed()).toBe("350");
  expect(bought.units.toFixed()).toBe("0.006");
  expect(partial.cost.toFixed()).toBe("262.5");
  expect(partial.units.toFixed()).toBe("0.0045");
  expect(partial.average.eq(bought.average)).toBe(true);
  const again = ready(eur, [
    a,
    b,
    sell,
    entry(4, "BUY", "1", "99", "1", "50000", "1.25"),
  ]);
  expect(again.cost.toFixed()).toBe("387.5");
  expect(again.units.toFixed()).toBe("0.007");
});
it("il cambio futuro e le commissioni agiscono solo sul nuovo costo e sulle nuove unità", () => {
  const base = ready(eur, [a, b]);
  const result = simulate(base, {
    ...input,
    amount: "99",
    fee: "1",
    fx: "1,2",
    target: "60000",
  });
  expect(result.average.toFixed()).toBe("58750");
  expect(base.cost.toFixed()).toBe("350");
  expect(base.units.toFixed()).toBe("0.006");
});
it("isola i titoli, in USD non richiede cambi e non usa quelli estranei", () => {
  const base = ready(usd, [a, { ...b, instrumentId: "other" }]);
  expect(base.cost.toFixed()).toBe("100");
  expect(base.average.toFixed(0)).toBe("55000");
});
it("se manca un cambio blocca l'intero proxy, ammette l'ipotesi esplicita senza mescolare i cambi", () => {
  const p = replay(eur, [a, { ...b, fxUsdPerEurDecimal: undefined }, sell]);
  const missing = exposure(eur, p);
  expect(missing).toMatchObject({ status: "missing", fx: true });
  expect(() => simulate(missing, input)).toThrow(/incompleto/);
  const estimated = exposure(eur, p, true);
  expect(estimated.status === "ready" && estimated.average.toFixed(2)).toBe(
    "58235.29",
  );
  expect(exposure(eur, p)).toEqual(missing);
});
it("un punto grafico non verificato o un riferimento mancante bloccano anche il cambio uniforme", () => {
  for (const bad of [
    { ...a, referenceBtcUsdDecimal: undefined },
    { ...a, referenceType: "chart" as const },
  ]) {
    const p = replay(eur, [bad, b, sell]);
    expect(exposure(eur, p, true).status).toBe("missing");
  }
});
it("chiusura totale e riapertura cancellano anche le lacune della posizione precedente", () => {
  const closed = [entry(1, "BUY", "10", "5"), entry(2, "SELL", "10", "8")];
  const base = exposure(eur, replay(eur, closed));
  expect(base.status).toBe("empty");
  const first = simulate(base, input);
  expect(first.average.toFixed()).toBe("45000");
  expect(first.change).toBeUndefined();
  expect(
    ready(eur, [
      ...closed,
      { ...a, id: "3", stableSequence: 3 },
    ]).average.toFixed(),
  ).toBe("55000");
});
it("BTC diretto usa i BTC residui reali anche con commissioni e cambio storico", () => {
  const tx = entry(1, "BUY", "0.01", "40000", "10", "80000", "1.2");
  const btc: Instrument = { ...eur, kind: "BTC" };
  expect(ready(btc, [tx]).average.toFixed()).toBe("49200");
  expect(ready({ ...btc, currency: "USD" }, [tx]).average.toFixed()).toBe(
    "41000",
  );
  expect(
    exposure(btc, replay(btc, [{ ...tx, fxUsdPerEurDecimal: undefined }]), true)
      .status,
  ).toBe("missing");
});
it("accetta importo zero senza effetto e rifiuta input non finiti o non validi", () => {
  const base = ready(eur, [open]);
  expect(simulate(base, { ...input, amount: "0" }).change?.isZero()).toBe(true);
  for (const patch of [
    { amount: "-1" },
    { amount: "NaN" },
    { target: "0" },
    { target: "1e6" },
    { fx: "0" },
    { fx: "Infinity" },
    { fee: "-1" },
    { amount: "0", fee: "3" },
  ])
    expect(() => simulate(base, { ...input, ...patch })).toThrow();
  expect(() =>
    simulate({ status: "empty" }, { ...input, amount: "0" }),
  ).toThrow();
});
