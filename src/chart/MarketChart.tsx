import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChartColumn,
  Maximize,
  Minimize,
  Grid2x2,
  RotateCcw,
  ChartSpline,
  ChevronDown,
  RefreshCw,
  CloudOff,
} from "lucide-react";
import Decimal from "decimal.js";
import { periods, isCurrent, type Candle } from "../market/kraken";
import { useHistory } from "../market/useHistory";
import { findBar } from "../market/history";
import { AverageLines } from "../simulation/AverageLines";
import type { Simulation } from "../simulation/useSimulation";
import { Markers } from "../ledger/Markers";
import { ChartPortfolio } from "../ledger/ChartPortfolio";
import type { Account } from "../ledger/useLedger";
import { dates, formatPrice, mountChart } from "./engine";
import { Toolbar, HistoryButtons } from "../drawing/Toolbar";
import { Layer } from "../drawing/Layer";
import { Editor } from "../drawing/Editor";
import { useDrawings } from "../drawing/useDrawings";
import type { Library } from "../drawing/useBook";
import type { useFullscreen } from "./useFullscreen";
import type { ChartProps } from "./options";

const displayPercent = new Intl.NumberFormat("it-IT", {
  style: "percent",
  signDisplay: "exceptZero",
  minimumFractionDigits: 2,
});
const displayVolume = new Intl.NumberFormat("it-IT", {
  maximumFractionDigits: 3,
});

function Periods({ options, change }: ChartProps) {
  const { quick, period } = options;
  return (
    <div className="periods" role="group" aria-label="Intervallo candele">
      {periods.map((item) => (
        <button
          key={item}
          className={quick.includes(item) ? "quick" : ""}
          aria-pressed={period === item}
          onClick={() => change({ period: item })}
        >
          {item}
        </button>
      ))}
      <label className="all-periods">
        {quick.includes(period) ? "Altri" : period}
        <ChevronDown />
        <select
          value={period}
          aria-label="Tutti gli intervalli"
          onChange={(event) =>
            change({ period: periods[event.target.selectedIndex] })
          }
        >
          {periods.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

const controls = [
  ["volume", "Volume", ChartColumn],
  ["grid", "Griglia", Grid2x2],
  ["log", "Scala log", ChartSpline],
] as const;

export function MarketChart({
  light,
  fullscreen,
  options,
  change,
  library,
  account,
  simulation,
  retry,
}: ChartProps & {
  light: boolean;
  fullscreen: ReturnType<typeof useFullscreen>;
  library: Library;
  account: Account;
  simulation: Simulation;
  retry: () => void;
}) {
  const ui = useDrawings(library);
  const { active } = fullscreen;
  const screenLabel = active ? "Esci da schermo intero" : "Schermo intero";
  const market = account.market;
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (!picking) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPicking(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [picking]);
  useEffect(() => {
    if (ui.mode || ui.editor || !options.expanded) setPicking(false);
  }, [ui.mode, ui.editor, options.expanded]);
  const { period, zone } = options;
  const [cursor, inspect] = useState<Candle>();
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof mountChart> | null>(null);
  const { snapshot, status, source } = market;
  const fmt = useMemo(() => dates(zone), [zone]);
  const last = snapshot?.bars.at(-1);
  const monthly = period === "1M";
  const history = useHistory(period, snapshot);
  const { bars, skipped, gaps } = history;
  const partial =
    last && snapshot && isCurrent(last, period, snapshot.received / 1000);
  const recent = bars.at(-1);
  const current =
    recent &&
    last &&
    (monthly
      ? last.time - recent.time < 31 * 86400 &&
        new Date(last.time * 1000).getUTCMonth() ===
          new Date(recent.time * 1000).getUTCMonth() &&
        recent.time <= last.time
      : recent.time === last.time);
  const selected = (cursor && findBar(bars, cursor.time)) ?? recent;
  const difference = current
    ? new Decimal(recent.close).div(recent.open).minus(1).toNumber()
    : undefined;
  useLayoutEffect(() => {
    const chart = mountChart(host.current!, period, zone, inspect);
    engine.current = chart;
    return () => {
      chart.remove();
      engine.current = null;
    };
  }, [period, zone]);
  useLayoutEffect(
    () => engine.current?.configure(options, light),
    [options, light],
  );
  useLayoutEffect(() => engine.current?.render(bars), [bars, zone]);

  return (
    <section
      className={active ? "chart immersive" : "chart"}
      aria-label="Grafico"
    >
      <div className="market-top">
        <h1 title="Ultimo prezzo BTC/USD">
          {last ? "$" + formatPrice(last.close) : "BTC/USD"}
          {difference !== undefined && (
            <small
              className={difference < 0 ? "negative" : ""}
              title={"Variazione dall’apertura · " + period}
            >
              {displayPercent.format(difference)} · {period}
            </small>
          )}
        </h1>
        <Periods options={options} change={change} />
        <div className="feed">
          <span
            role="status"
            className={"status " + (status === "Live" ? "live" : "")}
          >
            {status}
          </span>
          <span>Kraken{source ? " · " + source : ""}</span>
        </div>
      </div>
      <div className="market-info">
        <span>
          {snapshot ? (
            <time dateTime={new Date(snapshot.received).toISOString()}>
              Ricezione {fmt.stamp.format(snapshot.received)}{" "}
              {zone === "UTC" ? "UTC" : "Roma"}
            </time>
          ) : (
            "Nessun dato ricevuto"
          )}
        </span>
        {status !== "Live" && snapshot && (
          <b>
            {status === "Offline"
              ? "Dato salvato · non aggiornato"
              : "Ultimo dato"}{" "}
            · non live
          </b>
        )}
        {market.cacheError && <span>Cache non disponibile</span>}
        {market.historyError && <span>REST Kraken non disponibile</span>}
        {(status === "Errore" || status === "In ritardo") && (
          <button className="retry" onClick={retry}>
            <RefreshCw />
            Riprova
          </button>
        )}
      </div>
      <figure aria-label={"Candele BTC/USD · " + period}>
        {selected && (
          <div className="ohlc">
            <span>{fmt.full.format(selected.time * 1000)}</span>
            <span>A {formatPrice(selected.open)}</span>
            <span>Max {formatPrice(selected.high)}</span>
            <span>Min {formatPrice(selected.low)}</span>
            <span>C {formatPrice(selected.close)}</span>
            {options.volume && (
              <span>Vol {displayVolume.format(selected.volume)} BTC</span>
            )}
          </div>
        )}
        <div className="canvas-wrap">
          <div className="canvas" ref={host} />
          {!!bars.length && (
            <AverageLines
              engine={engine}
              simulation={simulation}
              etp={account.instrument.kind === "ETP"}
              options={options}
            />
          )}
          <Markers
            engine={engine}
            zone={zone}
            bars={bars}
            trades={options.showMarkers ? account.book.trades : []}
            instruments={account.book.instruments}
            edit={
              picking || ui.mode
                ? undefined
                : (trade) =>
                    account.open({ kind: "trade", type: trade.type, trade })
            }
            pick={
              picking
                ? (point) => {
                    setPicking(false);
                    account.open({ kind: "trade", type: "BUY", point });
                  }
                : undefined
            }
          />
          <Layer engine={engine} ui={ui} zone={zone} />
          {!bars.length && (
            <div className="empty">
              <CloudOff />
              <strong>
                {status === "Connessione"
                  ? "Connessione a Kraken…"
                  : status === "Offline"
                    ? "Nessun dato in cache"
                    : monthly && (snapshot || history.archive)
                      ? "Giorni insufficienti per il mese"
                      : "Dati non disponibili"}
              </strong>
              <span>
                {status === "Offline"
                  ? "In attesa della rete"
                  : "Aggiornamento automatico"}
              </span>
            </div>
          )}
        </div>
        <figcaption>
          <div className="history">
            <span>
              {bars.length ? bars.length + " candele · " : ""}
              {history.archive
                ? "CSV locale" + (snapshot ? " + Kraken" : " · non live")
                : "Kraken · REST max 720 " + (monthly ? "giorni" : "barre")}
            </span>
            {recent && (
              <span>
                Dal {fmt.date.format(bars[0]!.time * 1000)}{" "}
                {fmt.year.format(bars[0]!.time * 1000)}
                {history.archive && (
                  <>
                    {" "}
                    al {fmt.date.format(recent.time * 1000)}{" "}
                    {fmt.year.format(recent.time * 1000)}
                  </>
                )}
              </span>
            )}
            {partial && current && (
              <span>{monthly ? "Mese parziale" : "Ultima parziale"}</span>
            )}
            {skipped > 0 && <span>Mesi incompleti esclusi: {skipped}</span>}
            {gaps > 0 && (
              <span>
                {monthly || period === "1D" ? "Giorni" : "Intervalli"} mancanti:{" "}
                {gaps}
              </span>
            )}
            {history.error && <span>Archivio locale non leggibile</span>}
            {history.more && (
              <button disabled={history.busy} onClick={history.more}>
                {history.busy ? "Caricamento…" : "Carica precedenti"}
              </button>
            )}
          </div>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noreferrer"
          >
            TradingView Lightweight Charts™ Copyright (с) 2025 TradingView, Inc.
          </a>
        </figcaption>
      </figure>
      {library.error && (
        <span role="alert" className="drawing-error">
          {library.error}
        </span>
      )}
      {ui.editor && <Editor ui={ui} zone={zone} />}
      <div className="chart-actions">
        <Toolbar ui={ui} ready={bars.length > 0} />
        <div
          className="tools view-tools"
          role="group"
          aria-label="Visualizzazione grafico"
        >
          {controls.map(([key, label, Icon]) => (
            <button
              key={key}
              aria-pressed={options[key]}
              onClick={() => change({ [key]: !options[key] })}
            >
              <Icon />
              {label}
            </button>
          ))}
          <button onClick={() => engine.current?.reset()}>
            <RotateCcw />
            Reset
          </button>
          <HistoryButtons ui={ui} />
          <button
            title={screenLabel}
            aria-label={screenLabel}
            onClick={() => {
              setPicking(false);
              fullscreen.toggle();
            }}
          >
            {active ? <Minimize /> : <Maximize />}
          </button>
        </div>
      </div>
      {!active && (
        <ChartPortfolio
          account={account}
          options={options}
          change={change}
          picking={picking}
          canPick={!!bars.length}
          togglePick={() => {
            ui.cancel();
            setPicking(!picking);
          }}
          start={(type) => {
            ui.cancel();
            setPicking(false);
            account.open({ kind: "trade", type });
          }}
        />
      )}
    </section>
  );
}
