import { Simulator, ProxyValue } from "../simulation/Simulator";
import type { Simulation } from "../simulation/useSimulation";
import { useState } from "react";
import { ArrowDownUp, Plus, List, Pencil, Wallet, Coins } from "lucide-react";
import { amounts, markerPrice, usesKraken, type Trade } from "./model";
import { labels, format, title, tone } from "./format";
import type { Account } from "./useLedger";
import { dates } from "../chart/engine";

export function TradeButtons({
  start,
}: {
  start: (side: "BUY" | "SELL") => void;
}) {
  return (
    <div className="ledger-actions">
      <button className="buy" onClick={() => start("BUY")}>
        <Plus /> Acquisto
      </button>
      <button className="sell" onClick={() => start("SELL")}>
        Vendita
      </button>
    </div>
  );
}

function Summary({
  account: a,
  simulation,
}: {
  account: Account;
  simulation: Simulation;
}) {
  const {
    instrument: i,
    book,
    position: p,
    estimate: v,
    market,
    open,
    select,
    price,
    asOf,
  } = a;
  const u = i.currency;
  const etps = book.instruments.filter((item) => item.kind === "ETP");
  const manual = !usesKraken(i);
  return (
    <section className="panel position">
      <div className="switch" role="group" aria-label="Categoria">
        <button
          aria-pressed={i.kind === "ETP"}
          onClick={() =>
            etps.length ? select(etps[0]!.id) : open({ kind: "instrument" })
          }
        >
          ETP Bitcoin
        </button>
        <button
          aria-pressed={i.kind === "BTC"}
          onClick={() => select(book.instruments[0]!.id)}
        >
          BTC diretto
        </button>
      </div>
      <div className="instrument">
        <select
          aria-label="Strumento"
          value={i.id}
          onChange={(e) => select(e.target.value)}
        >
          {book.instruments.map((item) => (
            <option key={item.id} value={item.id}>
              {title(item)}
            </option>
          ))}
        </select>
        {i.kind === "ETP" && (
          <button
            aria-label="Modifica ETP"
            onClick={() => open({ kind: "instrument", edit: true })}
          >
            <Pencil />
          </button>
        )}
        <button onClick={() => open({ kind: "instrument" })}>
          <Plus />
          Nuovo ETP
        </button>
      </div>
      <div className="values">
        <div>
          Valore posizione<strong>{format(v.value, u)}</strong>
        </div>
        <div>
          P/L non realizzato
          <strong className={tone(v.unrealized)}>
            {format(v.unrealized, u, true)}
          </strong>
          {v.percent && (
            <b className={tone(v.percent)}>{format(v.percent, "%", true)}</b>
          )}
        </div>
        <div>
          Capitale residuo<strong>{format(p.cost, u)}</strong>
        </div>
        <div>
          PMC effettivo
          <strong className="pmc">{format(p.average, u, false, 8)}</strong>
        </div>
        <div>
          {i.kind === "BTC" ? "BTC residui" : "Quote residue"}
          <strong>{format(p.quantity, undefined, false, 8)}</strong>
        </div>
        <div>
          P/L realizzato
          <strong className={tone(p.realized)}>
            {format(p.realized, u, true)}
          </strong>
        </div>
      </div>
      {i.kind === "ETP" && <ProxyValue base={simulation.historical} />}
      {i.kind === "BTC" && u === "EUR" && p.average && (
        <p>
          PMC storico USD ·{" "}
          {p.averageUsd
            ? format(p.averageUsd, "USD", false, 8)
            : "cambi incompleti"}
        </p>
      )}
      <div className="quote">
        <Coins />
        <div>
          {manual
            ? "Quotazione manuale"
            : "Kraken · " +
              (market.status === "Live"
                ? "Live"
                : market.status === "Offline"
                  ? "Offline · dato non aggiornato"
                  : "non live")}{" "}
          <b>{price ? format(price, u, false, 8) : "non disponibile"}</b>
          {asOf && <span>{dates(a.zone).full.format(new Date(asOf))}</span>}
        </div>
        {manual && (
          <button onClick={() => open({ kind: "quote" })}>
            {price ? "Aggiorna" : "Inserisci prezzo"}
          </button>
        )}
      </div>
      <TradeButtons start={(type) => open({ kind: "trade", type })} />
      {!p.entries.some((t) => t.type === "OPEN") && (
        <button
          className="initial"
          onClick={() => open({ kind: "trade", type: "OPEN" })}
        >
          <Wallet />
          Saldo iniziale
        </button>
      )}
    </section>
  );
}

function History({ account: a }: { account: Account }) {
  const [filter, setFilter] = useState<"all" | "BUY" | "SELL">("all");
  const [reverse, sort] = useState(true);
  const { instrument: i, position, open } = a;
  const rows = position.entries.filter(
    (t) => filter === "all" || filter === t.type,
  );
  if (reverse) rows.reverse();
  const fmt = dates(a.zone);
  function row(t: Trade) {
    const ref = markerPrice(t, i);
    const net =
      t.type === "OPEN"
        ? t.costDecimal
        : amounts(t.type, t.quantityDecimal, t.unitPriceDecimal, t.feeDecimal)
            .net;
    return (
      <li key={t.id}>
        <button
          className="trade-row"
          onClick={() => open({ kind: "trade", type: t.type, trade: t })}
        >
          <span>
            <b className={"badge " + t.type}>{labels[t.type]}</b>
            <span>{fmt.stamp.format(new Date(t.occurredAtUtc))}</span>
          </span>
          <span>
            <b>
              {format(t.quantityDecimal, undefined, false, 8)}{" "}
              {i.kind === "BTC" ? "BTC" : "quote"}
            </b>
            <span>
              {t.type === "OPEN"
                ? "Costo attribuito"
                : "× " + format(t.unitPriceDecimal, i.currency, false, 8)}
            </span>
          </span>
          <span>
            <b>{format(net, i.currency)}</b>
            <span>
              {t.type !== "OPEN" &&
                "Comm. " + format(t.feeDecimal, i.currency, false, 8)}
            </span>
          </span>
          <span className="history-ref">
            {ref ? format(ref, "USD", false, 8) : "—"}
          </span>
          <Pencil aria-label="Modifica" />
          {t.note && <span className="trade-note">{t.note}</span>}
        </button>
      </li>
    );
  }
  return (
    <section className="panel operations">
      <div className="operations-head">
        <h2>
          <List />
          Operazioni
        </h2>
        <div className="switch" role="group" aria-label="Filtra operazioni">
          {(["all", "BUY", "SELL"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
            >
              {f === "all" ? "Tutte" : f === "BUY" ? "Acquisti" : "Vendite"}
            </button>
          ))}
        </div>
      </div>
      <div className="trade-row headings">
        <button
          onClick={() => sort(!reverse)}
          aria-label={
            reverse ? "Prima le meno recenti" : "Prima le più recenti"
          }
        >
          <ArrowDownUp />
          Data · {a.zone === "UTC" ? "UTC" : "Roma"}
        </button>
        <span>Quantità</span>
        <span>Netto</span>
        <span className="history-ref">BTC/USD</span>
      </div>
      {rows.length ? (
        <ul>{rows.map(row)}</ul>
      ) : (
        <p>
          {position.entries.length
            ? "Nessuna operazione per questo filtro."
            : "Nessuna operazione registrata. Inserisci un saldo iniziale se hai già una posizione."}
        </p>
      )}
    </section>
  );
}
export function Portfolio({
  account,
  simulation,
  show,
}: {
  account: Account;
  simulation: Simulation;
  show: () => void;
}) {
  if (!account.ready)
    return <p role="alert">{account.error || "Apertura archivio locale…"}</p>;
  return (
    <>
      <div className="portfolio">
        <Summary account={account} simulation={simulation} />
        <Simulator
          instrument={account.instrument}
          simulation={simulation}
          show={show}
        />
        <History key={account.instrument.id} account={account} />
      </div>
      <p className="ledger-disclaimer">
        Costo medio ponderato mobile · Calcolo contabile non fiscale. I dati
        restano in questo browser. Se cancelli i dati del sito li perderai.
        Conserva una copia delle operazioni.
      </p>
    </>
  );
}
