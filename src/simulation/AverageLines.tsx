import { useEffect, useState, type RefObject } from "react";
import type { AverageLine, mountChart } from "../chart/engine";
import type { Options } from "../chart/options";
import { format } from "../ledger/format";
import type { Simulation } from "./useSimulation";

type Engine = ReturnType<typeof mountChart>;
export function AverageLines({
  engine,
  simulation,
  etp,
  options,
}: {
  engine: RefObject<Engine | null>;
  simulation: Simulation;
  etp: boolean;
  options: Options;
}) {
  const [view, setView] = useState<ReturnType<Engine["averageView"]>>();
  const { base, result, uniform } = simulation;
  const current =
    options.showPmc && base.status === "ready" ? base.average : undefined;
  const next = options.showSimulation ? result?.average : undefined;
  useEffect(() => {
    const chart = engine.current;
    if (!chart) return;
    const items: AverageLine[] = [];
    if (current)
      items.push({
        label: uniform ? "PMC stim." : etp ? "PMC eq." : "PMC",
        color: "#ffab24",
        price: current.toNumber(),
        text: format(current, "USD"),
      });
    if (next)
      items.push({
        label: "Simulato",
        color: "#00edc5",
        price: next.toNumber(),
        text: format(next, "USD"),
      });
    chart.setAverages(items);
    const stop = items.length
      ? chart.onView(() => setView(chart.averageView()))
      : undefined;
    if (!items.length) setView(undefined);
    return () => {
      stop?.();
      if (engine.current === chart) chart.setAverages([]);
    };
  }, [engine, options.zone, current, next, etp, uniform]);
  if (!view?.lines.length) return null;
  const { width, height, lines } = view;
  // Mantieni entrambe le etichette leggibili anche se i due PMC coincidono.
  const sorted = [...lines].sort((a, b) => a.y - b.y);
  const close = sorted.length === 2 && sorted[1]!.y - sorted[0]!.y < 26;
  const center = close
    ? Math.max(26, Math.min(height - 26, (sorted[0]!.y + sorted[1]!.y) / 2))
    : 0;
  // Lascia libera l'attribuzione della libreria nell'angolo inferiore sinistro.
  const left = (y: number) => (y > height - 46 ? 52 : 6);
  return (
    <svg
      className="average-lines"
      width={width}
      height={height}
      aria-label="Prezzi medi di carico"
    >
      {lines.map(({ label, y, color, text }, index) => (
        <line
          key={label}
          aria-label={label + " " + text}
          x1={left(y)}
          x2={width}
          y1={y}
          y2={y}
          stroke={color}
          strokeWidth={2}
          strokeDasharray="7 7"
          strokeDashoffset={index * 7}
        />
      ))}
      {sorted.map(({ label, y, color }, index) => {
        const top = close
          ? center + (index ? 13 : -13)
          : Math.max(13, Math.min(height - 13, y));
        return (
          <g key={label} transform={`translate(${left(top)} ${top})`}>
            <rect
              y={-11}
              width={74}
              height={22}
              rx={5}
              fill="#071521"
              stroke={color}
            />
            <text
              x={37}
              y={4}
              textAnchor="middle"
              fill={color}
              fontSize={12}
              fontWeight={700}
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
