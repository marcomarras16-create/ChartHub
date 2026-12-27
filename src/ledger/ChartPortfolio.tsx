import { dates } from "../chart/engine";
import { ChevronDown, Crosshair, Wallet } from "lucide-react";
import type { ChartProps } from "../chart/options";
import type { Account } from "./useLedger";
import { format, title, tone } from "./format";
import { TradeButtons } from "./Portfolio";

export function ChartPortfolio({
  account: a,
  options,
  change,
  picking,
  canPick,
  togglePick,
  start,
}: ChartProps & {
  account: Account;
  picking: boolean;
  canPick: boolean;
  togglePick: () => void;
  start: (side: "BUY" | "SELL") => void;
}) {
  const u = a.instrument.currency;
  const v = a.estimate;
  return (
    <details open={options.expanded}>
      <summary
        onClick={(event) => {
          event.preventDefault();
          change({ expanded: !options.expanded });
        }}
      >
        <Wallet />
        Portafoglio{" "}
        <span>
          {a.ready && title(a.instrument)}
          {a.quote && (
            <small>
              Quotazione manuale ·{" "}
              {dates(a.zone).stamp.format(new Date(a.quote.asOfUtc))}{" "}
              {a.zone === "UTC" ? "UTC" : "Roma"}
            </small>
          )}
        </span>
        <ChevronDown />
      </summary>
      <div className="strip">
        {a.ready ? (
          <>
            <div className="metrics">
              <div>
                PMC effettivo
                <strong>{format(a.position.average, u, false, 8)}</strong>
              </div>
              <div>
                Valore posizione<strong>{format(v.value, u)}</strong>
              </div>
              <div>
                P/L residuo
                <strong className={tone(v.percent)}>
                  {format(v.percent, "%", true)}
                </strong>
              </div>
            </div>
            <div className="strip-buttons">
              <button
                className="pick"
                onClick={togglePick}
                aria-pressed={picking}
                disabled={!canPick}
              >
                <Crosshair />
                {picking ? "Annulla" : "Dal grafico"}
              </button>
              <TradeButtons start={start} />
            </div>
          </>
        ) : (
          a.error || "Apertura archivio locale…"
        )}
      </div>
    </details>
  );
}
