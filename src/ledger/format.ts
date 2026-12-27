import Decimal from "decimal.js";
import type { Currency, Instrument } from "./model";
export const labels = {
  BUY: "Acquisto",
  SELL: "Vendita",
  OPEN: "Saldo iniziale",
};
export const title = (i: Instrument) =>
  [i.displayName, i.ticker, i.currency].filter(Boolean).join(" · ");
export const normalize = (text: string) => text.trim().replace(",", ".");
export function format(
  value: Decimal | string | undefined,
  unit?: Currency | "%",
  signed = false,
  digits = 2,
) {
  if (value === undefined) return "—";
  const n = new Decimal(value);
  const places = Math.max(unit ? 2 : 0, Math.min(n.dp(), digits));
  const [whole, fraction] = n.abs().toFixed(places).split(".");
  const sign = n.lt(0) ? "−" : signed && n.gt(0) ? "+" : "";
  const prefix = unit === "EUR" ? "€" : unit === "USD" ? "$" : "";
  return (
    sign +
    prefix +
    whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ".") +
    (fraction ? "," + fraction : "") +
    (unit === "%" ? "%" : "")
  );
}
export function tone(n?: Decimal) {
  return n?.lt(0) ? "loss" : n?.gt(0) ? "gain" : "";
}
