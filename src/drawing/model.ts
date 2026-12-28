import { newId } from "../uuid";
import Decimal from "decimal.js";

export const names = {
  level: "Livello",
  trend: "Trend",
  note: "Nota",
  measure: "Misura",
  rectangle: "Rettangolo",
  fib: "Fibonacci",
} as const;
export type Tool = keyof typeof names;
export type Anchor = { timeUtc: string; priceUsd: string };
export type Style = {
  color: string;
  width: 1 | 2 | 3;
  dash: "solid" | "dashed" | "dotted";
  showPrice: boolean;
  labelVisible: boolean;
  opacity?: number;
  levels?: string[];
};
export type Drawing = {
  id: string;
  symbol: "BTC/USD";
  type: Tool;
  anchors: Anchor[];
  style: Style;
  text: string;
  locked: boolean;
  hidden: boolean;
  extend: boolean;
  createdAt: string;
  updatedAt: string;
};
export type Book = {
  items: Drawing[];
  defaults: Partial<Record<Tool, Style>>;
  hidden: boolean;
};

export const palette = ["#00e5a0", "#ff4058", "#439fff", "#ffab24", "#f1f6ff"];
export const ratios = ["0", "23.6", "38.2", "50", "61.8", "78.6", "100"];
const Price = Decimal.clone({ precision: 40 });
export function retracement(a: Anchor, b: Anchor, ratio: string) {
  if (
    !ratios.includes(ratio) ||
    !validPrice(a.priceUsd) ||
    !validPrice(b.priceUsd)
  )
    throw new Error("Livello non valido");
  const start = new Price(a.priceUsd),
    end = new Price(b.priceUsd);
  return end.plus(start.minus(end).mul(ratio).div(100)).toFixed();
}
export function defaultStyle(type: Tool): Style {
  return {
    ...(type === "rectangle"
      ? { opacity: 18 }
      : type === "fib"
        ? { levels: ratios }
        : {}),
    color:
      type === "measure" || type === "rectangle"
        ? "#439fff"
        : type === "fib"
          ? "#ffab24"
          : "#00e5a0",
    width: 2,
    dash: "solid",
    showPrice: true,
    labelVisible: false,
  };
}
export function createDrawing(
  type: Tool,
  anchors: Anchor[],
  defaults: Book["defaults"],
): Drawing {
  const now = new Date().toISOString();
  return {
    id: newId(),
    symbol: "BTC/USD",
    type,
    anchors,
    style: defaults[type] ?? defaultStyle(type),
    text: "",
    locked: false,
    hidden: false,
    extend: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function validPrice(value: string) {
  return (
    /^\d+(\.\d{1,8})?$/.test(value) &&
    Number.isFinite(Number(value)) &&
    Number(value) > 0 &&
    Number(value) <= Number.MAX_SAFE_INTEGER
  );
}
export function validTime(value: string) {
  const t = Date.parse(value);
  return (
    Number.isFinite(t) && t % 1000 === 0 && new Date(t).toISOString() === value
  );
}

export function validStyle(type: Tool, style: Style) {
  const { levels, opacity } = style;
  if (type === "rectangle")
    return (
      opacity !== undefined &&
      Number.isInteger(opacity) &&
      opacity >= 0 &&
      opacity <= 100 &&
      levels === undefined
    );
  if (type === "fib")
    return (
      opacity === undefined &&
      Array.isArray(levels) &&
      levels.length > 0 &&
      new Set(levels).size === levels.length &&
      levels.every((r) => ratios.includes(r))
    );
  return opacity === undefined && levels === undefined;
}
export function validDrawing(item: Drawing) {
  return (
    item.symbol === "BTC/USD" &&
    typeof item.id === "string" &&
    Object.hasOwn(names, item.type) &&
    item.anchors.length ===
      (item.type === "level" || item.type === "note" ? 1 : 2) &&
    item.anchors.every((a) => validTime(a.timeUtc) && validPrice(a.priceUsd)) &&
    validStyle(item.type, item.style) &&
    (!(item.type === "rectangle" || item.type === "fib") ||
      (item.anchors[0]!.timeUtc !== item.anchors[1]!.timeUtc &&
        !new Price(item.anchors[0]!.priceUsd).eq(item.anchors[1]!.priceUsd))) &&
    typeof item.text === "string" &&
    (item.type !== "note" || item.text.trim().length > 0) &&
    /^#[\da-f]{6}$/i.test(item.style.color) &&
    [1, 2, 3].includes(item.style.width) &&
    ["solid", "dashed", "dotted"].includes(item.style.dash)
  );
}

export function measure(a: Anchor, b: Anchor) {
  if (
    !validPrice(a.priceUsd) ||
    !validPrice(b.priceUsd) ||
    !validTime(a.timeUtc) ||
    !validTime(b.timeUtc)
  )
    throw new Error("Ancore non valide");
  const delta = new Decimal(b.priceUsd).minus(a.priceUsd);
  return {
    delta,
    percent: delta.div(a.priceUsd).times(100),
    seconds: Math.abs(Date.parse(b.timeUtc) - Date.parse(a.timeUtc)) / 1000,
  };
}
function signed(value: Decimal, places: number) {
  const rounded = value.toDecimalPlaces(places);
  return (
    (rounded.isPositive() && !rounded.isZero() ? "+" : "") +
    rounded.toFixed().replace(".", ",")
  );
}
export function measurement(a: Anchor, b: Anchor) {
  const { delta, percent, seconds } = measure(a, b);
  const duration =
    [
      Math.floor(seconds / 86400),
      Math.floor(seconds / 3600) % 24,
      Math.floor(seconds / 60) % 60,
      seconds % 60,
    ]
      .map((n, i) => (n ? n + ["g", "h", "min", "s"][i]! : null))
      .filter(Boolean)
      .join(" ") || "0 min";
  return signed(delta, 8) + " USD · " + signed(percent, 4) + "% · " + duration;
}

export type History = { past: Book[]; current: Book; future: Book[] };
export type Action = Book | "undo" | "redo";
export function transition(history: History, action: Action): History {
  const { past, current, future } = history;
  if (action === "undo")
    return past.length
      ? {
          past: past.slice(0, -1),
          current: past.at(-1)!,
          future: [...future, current],
        }
      : history;
  if (action === "redo")
    return future.length
      ? {
          past: [...past, current],
          current: future.at(-1)!,
          future: future.slice(0, -1),
        }
      : history;
  return { past: [...past, current], current: action, future: [] };
}

export function put(book: Book, item: Drawing, asDefault = false): Book {
  const updated = { ...item, updatedAt: new Date().toISOString() };
  const items = book.items.some((d) => d.id === item.id)
    ? book.items.map((d) => (d.id === item.id ? updated : d))
    : [...book.items, updated];
  return {
    ...book,
    items,
    defaults: asDefault
      ? { ...book.defaults, [item.type]: item.style }
      : book.defaults,
  };
}
