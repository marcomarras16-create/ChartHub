import type { BtcSource } from "../market/reference";
import type { FxSource } from "../market/exchange";
import Decimal from "decimal.js";

const D = Decimal.clone({ precision: 80 });
export type Currency = "EUR" | "USD";
export type Instrument = {
  id: string;
  kind: "BTC" | "ETP";
  displayName: string;
  ticker?: string;
  currency: Currency;
  quantityPrecision: number;
  pricePrecision: number;
};
export type Trade = {
  id: string;
  instrumentId: string;
  stableSequence: number;
  occurredAtUtc: string;
  createdAt: string;
  updatedAt: string;
  quantityDecimal: string;
  note: string;
  referenceBtcUsdDecimal?: string;
  referenceType?: "manual" | "chart" | "kraken";
  btcSource?: BtcSource;
  fxSource?: FxSource;
  fxUsdPerEurDecimal?: string;
} & (
  | { type: "BUY" | "SELL"; unitPriceDecimal: string; feeDecimal: string }
  | { type: "OPEN"; costDecimal: string }
);
export type Quote = {
  instrumentId: string;
  priceDecimal: string;
  currency: Currency;
  asOfUtc: string;
  sourceType: "manual";
};
export type Ledger = {
  revision: number;
  instruments: Instrument[];
  trades: Trade[];
  quotes: Quote[];
};
export const initial: Ledger = {
  revision: 0,
  trades: [],
  quotes: [],
  instruments: (["USD", "EUR"] as const).map((currency) => ({
    id: "btc-" + currency,
    kind: "BTC",
    currency,
    displayName: "BTC diretto",
    quantityPrecision: 8,
    pricePrecision: 8,
  })),
};
export class LedgerError extends Error {}
function requireValid(value: unknown, message: string): asserts value {
  if (!value) throw new LedgerError(message);
}
export function decimal(
  value: string,
  label: string,
  precision = 12,
  allowZero = false,
) {
  requireValid(
    typeof value === "string" && /^\d{1,18}(?:\.\d{1,12})?$/.test(value),
    label + " non valido. Usa solo cifre e un separatore decimale.",
  );
  const n = new D(value);
  requireValid(
    n.dp() <= precision,
    label + " ammette al massimo " + precision + " decimali.",
  );
  requireValid(allowZero || n.gt(0), label + " deve essere maggiore di zero.");
  return n;
}
function instant(value: string) {
  requireValid(
    typeof value === "string" &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString() === value &&
      value.length === 24,
    "Data non valida.",
  );
}
export function amounts(
  type: "BUY" | "SELL",
  quantity: string,
  price: string,
  fee: string,
) {
  const gross = decimal(quantity, "Quantità", 8).mul(
    decimal(price, "Prezzo", 8),
  );
  const fees = decimal(fee, "Commissione", 12, true);
  const net = type === "BUY" ? gross.plus(fees) : gross.minus(fees);
  requireValid(net.gte(0), "Le commissioni superano il ricavo.");
  return { gross, fees, net };
}
export function markerPrice(t: Trade, i: Instrument) {
  if (t.type === "OPEN") return;
  return (
    t.referenceBtcUsdDecimal ??
    (i.kind === "BTC" && i.currency === "USD" ? t.unitPriceDecimal : undefined)
  );
}
export function chronological(a: Trade, b: Trade) {
  return (
    Date.parse(a.occurredAtUtc) - Date.parse(b.occurredAtUtc) ||
    a.stableSequence - b.stableSequence
  );
}
export function replay(instrument: Instrument, trades: Trade[]) {
  const entries = trades
    .filter((t) => t.instrumentId === instrument.id)
    .sort(chronological);
  let quantity = new D(0),
    cost = new D(0),
    realized = new D(0);
  // Solo BTC in EUR ha un secondo costo storico, mai convertito al cambio corrente.
  let usdCost: Decimal | undefined = new D(0);
  for (const t of entries) {
    instant(t.occurredAtUtc);
    instant(t.createdAt);
    instant(t.updatedAt);
    requireValid(
      typeof t.note === "string" && t.note.length <= 1000,
      "Nota non valida.",
    );
    const q = decimal(
      t.quantityDecimal,
      "Quantità",
      instrument.quantityPrecision,
    );
    if (t.referenceBtcUsdDecimal !== undefined)
      decimal(t.referenceBtcUsdDecimal, "BTC/USD");
    const fx =
      t.fxUsdPerEurDecimal === undefined
        ? undefined
        : decimal(t.fxUsdPerEurDecimal, "Cambio");
    requireValid(["OPEN", "BUY", "SELL"].includes(t.type), "Tipo non valido.");
    if (t.type === "OPEN")
      requireValid(
        t === entries[0],
        "È ammesso un solo saldo iniziale, prima di ogni operazione.",
      );
    else decimal(t.unitPriceDecimal, "Prezzo", instrument.pricePrecision);
    const net =
      t.type === "OPEN"
        ? decimal(t.costDecimal, "Costo attribuito")
        : amounts(t.type, t.quantityDecimal, t.unitPriceDecimal, t.feeDecimal)
            .net;
    if (t.type === "SELL") {
      requireValid(
        q.lte(quantity),
        "Vendita oltre la disponibilità storica. Controlla quantità e date.",
      );
      const full = q.eq(quantity);
      const released = full ? cost : cost.div(quantity).mul(q);
      realized = realized.plus(net.minus(released));
      cost = cost.minus(released);
      usdCost = full ? new D(0) : usdCost?.mul(quantity.minus(q)).div(quantity);
      quantity = quantity.minus(q);
    } else {
      cost = cost.plus(net);
      quantity = quantity.plus(q);
      usdCost = fx ? usdCost?.plus(net.mul(fx)) : undefined;
    }
  }
  return {
    entries,
    quantity,
    cost,
    realized,
    average: quantity.gt(0) ? cost.div(quantity) : undefined,
    averageUsd:
      instrument.kind === "BTC" &&
      instrument.currency === "EUR" &&
      quantity.gt(0)
        ? usdCost?.div(quantity)
        : undefined,
  };
}
export type Position = ReturnType<typeof replay>;
export function valuation({ quantity, cost }: Position, price?: string) {
  if (price === undefined) return {};
  const value = quantity.mul(decimal(price, "Quotazione"));
  const unrealized = value.minus(cost);
  return {
    value,
    unrealized,
    percent: cost.gt(0) ? unrealized.div(cost).mul(100) : undefined,
  };
}
export function usesKraken(i: Instrument) {
  return i.kind === "BTC" && i.currency === "USD";
}
function unique(keys: (string | number)[]) {
  requireValid(
    keys.length === new Set(keys).size && keys.every(Boolean),
    "Identificatore mancante o duplicato.",
  );
}
export function validate(book: Ledger) {
  requireValid(
    Number.isSafeInteger(book.revision) &&
      book.revision >= 0 &&
      book.instruments.length > 0,
    "Archivio non valido.",
  );
  unique(book.instruments.map((i) => i.id));
  unique(book.trades.map((t) => t.id));
  unique(book.trades.map((t) => t.stableSequence));
  unique(book.quotes.map((q) => q.instrumentId));
  unique(
    book.instruments.map((i) =>
      [i.kind, i.displayName.trim(), i.ticker ?? "", i.currency]
        .join("|")
        .toUpperCase(),
    ),
  );
  // Registra gli strumenti una volta sola anche durante il replay dei backup grandi.
  const instruments = new Map(book.instruments.map((i) => [i.id, i]));
  const grouped = new Map<string, Trade[]>();
  for (const t of book.trades) {
    const list = grouped.get(t.instrumentId) ?? [];
    list.push(t);
    grouped.set(t.instrumentId, list);
  }
  for (const i of book.instruments) {
    requireValid(
      ["BTC", "ETP"].includes(i.kind) &&
        ["USD", "EUR"].includes(i.currency) &&
        i.displayName.trim() &&
        i.displayName.length <= 60 &&
        (i.ticker ?? "").length <= 24 &&
        i.quantityPrecision === 8 &&
        i.pricePrecision === 8,
      "Strumento non valido.",
    );
    replay(i, grouped.get(i.id) ?? []);
  }
  for (const t of book.trades)
    requireValid(
      Number.isSafeInteger(t.stableSequence) &&
        t.stableSequence > 0 &&
        instruments.has(t.instrumentId),
      "Operazione non valida.",
    );
  for (const q of book.quotes) {
    const i = instruments.get(q.instrumentId);
    requireValid(
      i &&
        !usesKraken(i) &&
        q.currency === i.currency &&
        q.sourceType === "manual",
      "Quotazione non valida.",
    );
    instant(q.asOfUtc);
    decimal(q.priceDecimal, "Quotazione", i.pricePrecision);
  }
  return book;
}
