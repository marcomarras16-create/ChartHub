import { useEffect, useState, type RefObject } from "react";
import type { mountChart } from "../chart/engine";
import type { View } from "../drawing/projection";
import { markerPrice, type Instrument, type Trade } from "./model";
import { findBar } from "../market/history";
import type { Candle } from "../market/kraken";
import { format } from "./format";
import type { ChartPoint } from "./useLedger";

type Props = {
  engine: RefObject<ReturnType<typeof mountChart> | null>;
  zone: string;
  bars: Candle[];
  trades: Trade[];
  instruments: Instrument[];
  edit?: (trade: Trade) => void;
  pick?: (point: ChartPoint) => void;
};
export function Markers({
  engine,
  zone,
  bars,
  trades,
  instruments,
  pick,
  edit,
}: Props) {
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    const chart = engine.current;
    return chart?.onView(() => setView(chart.view()));
  }, [engine, zone]);
  if (!view || !bars.length) return null;
  const { width, height } = view;
  const occupied: { x: number; y: number }[] = [];
  return (
    <>
      <svg
        className="trade-markers"
        width={width}
        height={height}
        aria-label="Operazioni BTC ed ETP"
      >
        {trades.map((t) => {
          const instrument = instruments.find((i) => i.id === t.instrumentId)!;
          const priceUsd = markerPrice(t, instrument);
          if (!priceUsd || Date.parse(t.occurredAtUtc) < bars[0]!.time * 1000)
            return null;
          const { x, y } = view.project({ timeUtc: t.occurredAtUtc, priceUsd });
          if (!Number.isFinite(y) || x < 0 || x > width || y < 0 || y > height)
            return null;
          const buy = t.type === "BUY";
          const label =
            t.type +
            " · " +
            instrument.displayName +
            " · " +
            format(priceUsd, "USD", false, 8);
          const left = Math.max(0, Math.min(width - 42, x - 21));
          const direction = buy ? 1 : -1;
          const top = [1, -1, 2, -2, 3, -3]
            .map((step) => y + direction * step * 24 - 10)
            .find(
              (v) =>
                v >= 0 &&
                v + 20 <= height &&
                !occupied.some(
                  (p) => Math.abs(p.x - left) < 44 && Math.abs(p.y - v) < 22,
                ),
            );
          if (top !== undefined) occupied.push({ x: left, y: top });
          return (
            <g
              key={t.id}
              data-trade={t.id}
              aria-label={label}
              role={edit ? "button" : undefined}
              tabIndex={edit ? 0 : undefined}
              onClick={() => edit?.(t)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  edit?.(t);
                }
              }}
              fill={buy ? "#00efb0" : "#ff4763"}
            >
              <title>{label}</title>
              <path
                d={"M" + x + " " + y + "l-6 " + direction * 10 + "h12Z"}
                stroke="#071521"
                strokeWidth="1"
              />
              {top !== undefined && (
                <>
                  <rect x={left} y={top} width={42} height={20} rx={5} />
                  <text
                    x={left + 21}
                    y={top + 14}
                    textAnchor="middle"
                    fill="#060f18"
                    fontSize="12"
                    fontWeight="800"
                  >
                    {t.type}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      {pick && (
        <div
          className="trade-picker"
          style={{ width, height }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const point = view.anchor(
              { x: e.clientX - rect.left, y: e.clientY - rect.top },
              true,
            );
            if (!point) return;
            const bar = findBar(bars, Date.parse(point.timeUtc) / 1000);
            if (bar) pick({ ...point, close: bar.close });
          }}
        >
          <span className="drawing-hint">
            Tocca una candela all’altezza scelta
          </span>
        </div>
      )}
    </>
  );
}
