import type Decimal from "decimal.js";
import {
  amounts,
  decimal,
  LedgerError,
  type Instrument,
  type Position,
} from "../ledger/model";
import { normalize } from "../ledger/format";

type Basis = {
  status: "ready";
  cost: Decimal;
  units: Decimal;
  average: Decimal;
  // Tasso medio di carico da mantenere costante per l'acquisto futuro.
  rate?: Decimal;
  constant: boolean;
};
export type Exposure =
  | Basis
  | { status: "empty" }
  | {
      status: "missing";
      fx: boolean;
      reference: boolean;
      unverified: boolean;
    };

const zero = decimal("0", "", 0, true);
function basis(
  cost: Decimal,
  units: Decimal,
  rate?: Decimal,
  constant = false,
): Basis {
  return {
    status: "ready",
    cost,
    units,
    average: cost.div(units),
    rate,
    constant,
  };
}

// Le voci sono già validate, isolate per strumento e ordinate dal replay del ledger.
export function exposure(
  i: Instrument,
  p: Position,
  constant = false,
): Exposure {
  if (p.quantity.isZero()) return { status: "empty" };
  const eur = i.currency === "EUR";
  if (i.kind === "BTC") {
    if (!eur) return basis(p.cost, p.quantity);
    if (!p.averageUsd)
      return {
        status: "missing",
        fx: true,
        reference: false,
        unverified: false,
      };
    const usd = p.averageUsd.mul(p.quantity);
    return basis(usd, p.quantity, usd.div(p.cost));
  }
  // In modalità esplicita a cambio unico il fattore comune si semplifica
  // nel rapporto S/U. In questo caso sia S che U sono pesati in EUR.
  const uniform = eur && constant;
  let quantity = zero,
    cost = zero,
    units = zero;
  let fx = false,
    reference = false,
    unverified = false;
  for (const t of p.entries) {
    const q = decimal(t.quantityDecimal, "Quantità", 8);
    if (t.type === "SELL") {
      const remaining = quantity.minus(q);
      if (remaining.isZero()) {
        cost = units = zero;
        fx = reference = unverified = false;
      } else {
        cost = cost.mul(remaining).div(quantity);
        units = units.mul(remaining).div(quantity);
      }
      quantity = remaining;
      continue;
    }
    quantity = quantity.plus(q);
    reference ||= !t.referenceBtcUsdDecimal;
    unverified ||= t.referenceType === "chart";
    fx ||= eur && !uniform && !t.fxUsdPerEurDecimal;
    if (fx || reference || unverified) continue;
    const net =
      t.type === "OPEN"
        ? decimal(t.costDecimal, "Costo attribuito")
        : amounts("BUY", t.quantityDecimal, t.unitPriceDecimal, t.feeDecimal)
            .net;
    const weight = eur && !uniform ? net.mul(t.fxUsdPerEurDecimal!) : net;
    cost = cost.plus(weight);
    units = units.plus(weight.div(t.referenceBtcUsdDecimal!));
  }
  if (fx || reference || unverified)
    return { status: "missing", fx, reference, unverified };
  return basis(
    cost,
    units,
    eur && !uniform ? cost.div(p.cost) : undefined,
    uniform,
  );
}

export type Scenario = {
  amount: string;
  target: string;
  fee: string;
  fx: string;
  constant: boolean;
};
export const blank: Scenario = {
  amount: "",
  target: "",
  fee: "",
  fx: "",
  constant: false,
};

export function simulate(base: Exposure, fields: Scenario) {
  if (base.status === "missing") throw new LedgerError("Storico incompleto.");
  const amount = decimal(normalize(fields.amount), "Importo", 12, true);
  const target = decimal(normalize(fields.target), "Prezzo BTC");
  const fee = decimal(normalize(fields.fee) || "0", "Commissioni", 12, true);
  if (amount.isZero() && fee.gt(0))
    throw new LedgerError(
      "Inserisci un importo prima di aggiungere commissioni.",
    );
  if (base.status === "empty") {
    if (amount.isZero())
      throw new LedgerError("Per il primo acquisto serve un importo positivo.");
    return { average: target, change: undefined };
  }
  // Il cambio futuro è modificabile solo per uno storico in EUR completo.
  const rate =
    base.rate && normalize(fields.fx)
      ? decimal(normalize(fields.fx), "Cambio")
      : base.rate;
  if (amount.isZero()) return { average: base.average, change: zero };
  const total = amount.plus(fee);
  const added = rate ? total.mul(rate) : total;
  const average = base.cost.plus(added).div(base.units.plus(added.div(target)));
  const change = average.div(base.average).minus(1).mul(100);
  return { average, change };
}
