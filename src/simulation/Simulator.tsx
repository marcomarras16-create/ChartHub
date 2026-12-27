import type Decimal from "decimal.js";
import { Calculator, ChartNoAxesCombined } from "lucide-react";
import { format } from "../ledger/format";
import type { Instrument } from "../ledger/model";
import type { Exposure } from "./model";
import type { Simulation } from "./useSimulation";

export function missingText(base: Exposure) {
  if (base.status !== "missing") return "";
  const issues = [];
  if (base.reference) issues.push("manca il prezzo BTC/USD");
  if (base.unverified)
    issues.push("il punto scelto sul grafico richiede conferma");
  if (base.fx) issues.push("manca il cambio USD per EUR");
  return "Storico incompleto, " + issues.join(", ") + ".";
}
export function ProxyValue({ base }: { base: Exposure }) {
  return (
    <div className="proxy-value">
      <span>
        PMC BTC equivalente <small>Stima in USD</small>
      </span>
      <b>
        {base.status === "ready"
          ? format(base.average, "USD")
          : base.status === "empty"
            ? "—"
            : "Incompleto"}
      </b>
    </div>
  );
}

function Comparison({ current, next }: { current: Decimal; next: Decimal }) {
  const max = current.gte(next) ? current : next;
  return (
    <div className="comparison">
      {[current, next].map((n, index) => (
        <div key={index}>
          <span>{index ? "Simulato" : "Attuale"}</span>
          <div className="gauge">
            <i style={{ width: n.div(max).mul(100).toFixed(3) + "%" }} />
          </div>
          <b>{format(n, "USD")}</b>
        </div>
      ))}
    </div>
  );
}

export function Simulator({
  instrument,
  simulation: s,
  show,
}: {
  instrument: Instrument;
  simulation: Simulation;
  show: () => void;
}) {
  const { fields, update, base, result, uniform, allowConstant } = s;
  const etp = instrument.kind === "ETP",
    eur = instrument.currency === "EUR";
  const rate = base.status === "ready" ? base.rate : undefined;
  const unit = eur ? "€" : "$";
  function input(
    key: "amount" | "target" | "fee" | "fx",
    label: string,
    placeholder = "0",
  ) {
    return (
      <label>
        {label}
        <input
          inputMode="decimal"
          autoComplete="off"
          maxLength={32}
          placeholder={placeholder}
          value={fields[key]}
          onChange={(event) => update({ [key]: event.target.value })}
        />
      </label>
    );
  }
  return (
    <section className="panel simulator" aria-label="Simula acquisto">
      <h2>
        <Calculator /> Simula acquisto
      </h2>
      <div className="sim-inputs">
        {input("amount", "Importo (" + unit + ")")}
        {input("target", "BTC obiettivo ($)")}
        {input("fee", "Commissione (" + unit + ")")}
        {eur &&
          rate &&
          input("fx", "Cambio USD per EUR", format(rate, undefined, false, 6))}
      </div>
      {eur && rate && (
        <p>
          {fields.fx.trim()
            ? "Cambio ipotizzato per il nuovo acquisto."
            : "Cambio costante al tasso medio di carico."}
        </p>
      )}
      {base.status === "missing" && (
        <p className="sim-warning">
          {missingText(base)} Completa le voci in Operazioni.
        </p>
      )}
      {allowConstant && (
        <label className="constant-choice">
          <input
            type="checkbox"
            checked={uniform}
            onChange={(e) => update({ constant: e.target.checked, fx: "" })}
          />
          Simula un cambio costante per tutta la posizione
        </label>
      )}
      {uniform && (
        <p>
          Stima a cambio unico per storico e acquisto. Il fattore comune si
          semplifica nel calcolo.
        </p>
      )}
      {base.status === "empty" && (
        <p>
          Posizione vuota. Il primo PMC coincide con il prezzo obiettivo, senza
          variazione percentuale.
        </p>
      )}
      <div className="sim-output" aria-live="polite">
        <span>{etp ? "PMC BTC equivalente simulato" : "PMC BTC simulato"}</span>
        <div className="sim-numbers">
          <strong>{format(result?.average, "USD")}</strong>
          {result?.change && (
            <b className={result.change.gt(0) ? "loss" : "gain"}>
              {format(result.change, "%", true)}
            </b>
          )}
        </div>
        {s.error && <p className="sim-warning">{s.error}</p>}
        {base.status === "ready" && result && (
          <Comparison current={base.average} next={result.average} />
        )}
      </div>
      <p>
        {etp
          ? "Il PMC equivalente è una stima sul BTC. Il prezzo delle quote e il portafoglio restano invariati."
          : "La simulazione non registra operazioni."}
      </p>
      <div className="sim-actions">
        <button className="buy" disabled={!result} onClick={show}>
          <ChartNoAxesCombined /> Mostra sul grafico
        </button>
        <button onClick={s.clear}>Azzera</button>
      </div>
    </section>
  );
}
