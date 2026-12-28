import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import type { mountChart } from "../chart/engine";
import { format } from "../ledger/format";
import {
  createDrawing,
  measurement,
  retracement,
  validDrawing,
  type Drawing,
} from "./model";
import { move, type View, type Point } from "./projection";
import type { DrawingUI } from "./useDrawings";

// Il click sintetico successivo al tap potrebbe attivare il dialog appena aperto.
// Il livello SVG riceve input solo in modalità disegno o selezione.
function captureTouch(node: SVGSVGElement | null) {
  if (!node) return;
  function preventClick(event: TouchEvent) {
    if (event.cancelable) event.preventDefault();
  }
  node.addEventListener("touchstart", preventClick, { passive: false });
  return () => node.removeEventListener("touchstart", preventClick);
}

type Gesture = {
  moved?: boolean;
  id: number;
  start: Point;
  draft?: Drawing;
  item?: Drawing;
  handle?: number;
};

function Grip({
  point,
  index,
  color,
}: {
  point: Point;
  index: number;
  color: string;
}) {
  return (
    <g data-handle={index}>
      <circle
        cx={point.x}
        cy={point.y}
        r="6"
        fill="#071624"
        stroke={color}
        strokeWidth="2"
      />
      <circle cx={point.x} cy={point.y} r="19" fill="transparent" />
    </g>
  );
}

function Tag({
  text,
  at,
  view,
  color,
}: {
  text: string;
  at: Point;
  view: View;
  color: string;
}) {
  if (at.y < 0 || at.y > view.height || at.x < 0 || at.x > view.width)
    return null;
  const max = Math.min(320, view.width - 8);
  const width = Math.min(max, Math.max(60, Array.from(text).length * 7.5 + 24));
  const x = Math.max(2, Math.min(view.width - width - 2, at.x - width / 2));
  const y = at.y < 36 ? at.y + 10 : at.y - 34;
  return (
    <foreignObject x={x} y={y} width={width} height="28">
      <div className="drawing-tag" style={{ borderColor: color }} title={text}>
        {text}
      </div>
    </foreignObject>
  );
}

// Ogni prezzo viene proiettato separatamente anche in scala logaritmica.
function Fibonacci({
  item,
  view,
  a,
  b,
}: {
  item: Drawing;
  view: View;
  a: Point;
  b: Point;
}) {
  const { style, anchors } = item;
  const x = Math.max(0, Math.min(a.x, b.x)),
    right = Math.min(view.width, Math.max(a.x, b.x));
  if (right < x) return null;
  const occupied: number[] = [];
  const levels = style
    .levels!.map((ratio) => {
      const priceUsd = retracement(anchors[0]!, anchors[1]!, ratio);
      const { y } = view.project({ ...anchors[0]!, priceUsd });
      return { ratio, priceUsd, y };
    })
    .filter(
      (entry) =>
        Number.isFinite(entry.y) && entry.y >= 0 && entry.y <= view.height,
    );
  return (
    <>
      <line
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke={style.color}
        strokeDasharray="3 5"
        opacity=".8"
      />
      {levels.map(({ ratio, priceUsd, y }) => (
        <g key={ratio} data-ratio={ratio} data-price={priceUsd}>
          <line
            x1={x}
            x2={right}
            y1={y}
            y2={y}
            stroke={style.color}
            strokeWidth={style.width}
            strokeDasharray={dashPattern(style.dash)}
          />
          <line
            x1={x}
            x2={right}
            y1={y}
            y2={y}
            stroke="transparent"
            strokeWidth={16}
          />
        </g>
      ))}
      {levels.map(({ ratio, priceUsd, y }) => {
        if (
          occupied.some((v) => Math.abs(v - y) < 20) ||
          y < 9 ||
          y > view.height - 9
        )
          return null;
        occupied.push(y);
        const value = ratio.replace(".", ",") + "%";
        const text =
          right - x > 159 ? value + " · " + format(priceUsd, "USD") : value;
        const w = 10 + text.length * 6.8;
        const start = Math.max(0, Math.min(x + 4, view.width - w));
        return (
          <g key={ratio} transform={`translate(${start} ${y})`}>
            <rect
              rx={4}
              y={-9}
              height={18}
              width={w}
              fill="#071624"
              stroke={style.color}
            />
            <text
              x={w / 2}
              y={4}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="white"
            >
              {text}
            </text>
          </g>
        );
      })}
    </>
  );
}
function dashPattern(dash: Drawing["style"]["dash"]) {
  return dash === "solid" ? undefined : dash === "dashed" ? "9 5" : "1 5";
}
function Shape({
  item,
  view,
  active,
}: {
  item: Drawing;
  view: View;
  active: boolean;
}) {
  const { anchors, style, type } = item;
  const { width, height } = view;
  const { color, dash } = style;
  const a = view.project(anchors[0]!);
  const b = anchors[1] && view.project(anchors[1]);
  const level = type === "level";
  const note = type === "note";
  const measure = type === "measure";
  const start = level ? { x: 0, y: a.y } : a;
  let end = level ? { x: width, y: a.y } : b;
  if (!Number.isFinite(a.y) || (b && !Number.isFinite(b.y))) return null;
  if (note && (a.x < 0 || a.x > width || a.y < 0 || a.y > height)) return null;
  if (type === "trend" && item.extend && b && b.x !== a.x) {
    const right = b.x > a.x ? width : 0;
    if (b.x > a.x ? b.x < right : b.x > right)
      end = { x: right, y: b.y + ((right - b.x) * (b.y - a.y)) / (b.x - a.x) };
  }
  const segment = end
    ? { x1: start.x, y1: start.y, x2: end.x, y2: end.y }
    : null;
  const label = measure
    ? measurement(anchors[0]!, anchors[1]!)
    : note || style.labelVisible
      ? item.text
      : "";
  const at = level
    ? { x: 60, y: a.y }
    : b
      ? {
          x: (a.x + b.x) / 2,
          y: measure ? Math.min(a.y, b.y) : (a.y + b.y) / 2,
        }
      : a;
  return (
    <g data-id={item.id} data-kind={type} aria-label={label || undefined}>
      {measure && b && (
        <rect
          x={Math.min(a.x, b.x)}
          y={Math.min(a.y, b.y)}
          width={Math.abs(b.x - a.x)}
          height={Math.abs(b.y - a.y)}
          fill={color}
          fillOpacity=".12"
          stroke={color}
          strokeDasharray="4 4"
          strokeOpacity=".7"
          pointerEvents="none"
        />
      )}
      {b && type === "rectangle" && (
        <>
          <rect
            x={Math.min(a.x, b.x)}
            y={Math.min(a.y, b.y)}
            width={Math.abs(a.x - b.x)}
            height={Math.abs(a.y - b.y)}
            fill={color}
            fillOpacity={style.opacity! / 100}
            stroke={color}
            strokeWidth={style.width}
            strokeDasharray={dashPattern(dash)}
          />
        </>
      )}
      {b && type === "fib" && <Fibonacci item={item} view={view} a={a} b={b} />}
      {segment && type !== "rectangle" && type !== "fib" && (
        <>
          <line
            {...segment}
            stroke={color}
            strokeWidth={style.width}
            strokeLinecap="round"
            strokeDasharray={dashPattern(dash)}
          />
          <line
            {...segment}
            stroke="transparent"
            strokeWidth="26"
            strokeLinecap="round"
          />
        </>
      )}
      {(note || measure) && <circle cx={a.x} cy={a.y} r="4" fill={color} />}
      {note && <circle cx={a.x} cy={a.y} r="16" fill="transparent" />}
      {measure && b && <circle cx={b.x} cy={b.y} r="4" fill={color} />}
      {label && <Tag text={label} at={at} view={view} color={color} />}
      {active && !item.locked && (
        <>
          <Grip
            point={level ? { x: width / 2, y: a.y } : a}
            index={0}
            color={color}
          />
          {b && <Grip point={b} index={1} color={color} />}
        </>
      )}
    </g>
  );
}

export function Layer({
  ui,
  engine,
  zone,
}: {
  ui: DrawingUI;
  engine: RefObject<ReturnType<typeof mountChart> | null>;
  zone: string;
}) {
  const [view, setView] = useState<View | null>(null);
  const [preview, setPreview] = useState<Drawing>();
  const gesture = useRef<Gesture | null>(null);

  const { mode, selected, visible, book } = ui;
  useEffect(() => {
    const chart = engine.current;
    return chart?.onView(() => setView(chart.view()));
  }, [engine, zone]);
  useEffect(() => {
    engine.current?.setLabels(visible);
  }, [engine, zone, visible]);
  useEffect(() => {
    gesture.current = null;
    setPreview(undefined);
    if (!mode) return;
    function interrupt(event: globalThis.PointerEvent) {
      if (gesture.current && gesture.current.id !== event.pointerId) {
        gesture.current = null;
        setPreview(undefined);
      }
    }
    window.addEventListener("pointerdown", interrupt, true);
    return () => window.removeEventListener("pointerdown", interrupt, true);
  }, [mode, selected?.id, ui.editor]);
  if (!view || !book) return null;
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!mode || e.button !== 0 || !e.isPrimary || !view || !book) return;
    const start = point(e);
    const anchor = view.anchor(start, true);
    if (!anchor && mode !== "select") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const target = e.target as Element;
    const id = target.closest("[data-id]")?.getAttribute("data-id");
    const handle = target.closest("[data-handle]")?.getAttribute("data-handle");
    const item =
      mode === "select" ? visible.find((d) => d.id === id) : undefined;
    gesture.current = {
      id: e.pointerId,
      start,
      draft:
        anchor && mode !== "select"
          ? createDrawing(mode, [anchor], book.defaults)
          : undefined,
      item,
      handle: handle ? Number(handle) : undefined,
    };
  }
  function update(e: PointerEvent<SVGSVGElement>, finish: boolean) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || !view || !book) return;
    const p = point(e);
    const dragging = Math.hypot(p.x - g.start.x, p.y - g.start.y) > 5;
    if (dragging) g.moved = true;
    if (finish) {
      gesture.current = null;
      setPreview(undefined);
    }
    if (g.draft) {
      if (g.draft.type === "note" || g.draft.type === "level") {
        if (finish && !g.moved) {
          if (g.draft.type === "note") ui.edit(g.draft);
          else void ui.save(g.draft);
        }
        return;
      }
      const end = view.anchor(
        {
          x: Math.max(0, Math.min(view.width, p.x)),
          y: Math.max(0, Math.min(view.height - 1, p.y)),
        },
        true,
      );
      const next =
        end && dragging
          ? { ...g.draft, anchors: [g.draft.anchors[0]!, end] }
          : undefined;
      if (!finish) setPreview(next);
      else if (next && validDrawing(next)) void ui.save(next);
      return;
    }
    const item = g.item;
    if (!item) {
      if (finish && !g.moved) ui.cancel();
      return;
    }
    if (dragging && !item.locked) {
      const moved = move(item, g.handle, g.start, p, view);
      if (!finish) setPreview(moved);
      else void ui.save(moved);
    } else if (finish && !g.moved) ui.select(item);
    else if (g.moved) setPreview(undefined);
  }
  function abort(e: PointerEvent<SVGSVGElement>) {
    if (gesture.current?.id === e.pointerId) {
      gesture.current = null;
      setPreview(undefined);
    }
  }
  return (
    <>
      <svg
        ref={captureTouch}
        className={"draw-layer" + (mode ? " drawing-active" : "")}
        width={view.width}
        height={view.height}
        aria-label="Annotazioni BTC/USD"
        onPointerDown={down}
        onPointerMove={(e) => update(e, false)}
        onPointerUp={(e) => update(e, true)}
        onLostPointerCapture={abort}
        onPointerCancel={abort}
      >
        {visible.map((item) => (
          <Shape
            key={item.id}
            view={view}
            item={preview?.id === item.id ? preview : item}
            active={(preview?.id ?? selected?.id) === item.id}
          />
        ))}
        {preview && mode !== "select" && (
          <g data-preview="true">
            <Shape item={preview} view={view} active />
          </g>
        )}
      </svg>
      {mode && !ui.editor && (
        <span className="drawing-hint">
          {mode === "select"
            ? selected?.locked
              ? "Disegno bloccato"
              : selected
                ? "Trascina per spostare"
                : "Tocca un disegno"
            : mode === "level"
              ? "Tocca un prezzo"
              : mode === "note"
                ? "Tocca il punto della nota"
                : "Trascina e rilascia"}
        </span>
      )}
    </>
  );
}
