import { expect, test } from "vitest";
import {
  createDrawing,
  retracement,
  measure,
  measurement,
  put,
  transition,
  validDrawing,
  validPrice,
  type Anchor,
  type Book,
  type History,
} from "./model";
import { anchorAt, move, timeline, type View } from "./projection";

const a = { priceUsd: "60000", timeUtc: "2024-03-20T08:00:00.000Z" };
const b = { priceUsd: "66000", timeUtc: "2024-04-03T08:00:00.000Z" };
const empty: Book = { items: [], hidden: false, defaults: {} };

test("misura firmata, tempo effettivo e inversione degli estremi", () => {
  expect(measurement(a, b)).toBe("+6000 USD · +10% · 14g");
  expect(measurement(b, a)).toBe("-6000 USD · -9,0909% · 14g");
  expect(measurement(a, a)).toBe("0 USD · 0% · 0 min");
  expect(measure(a, { ...b, priceUsd: "60000.01" }).delta.toFixed()).toBe(
    "0.01",
  );
});
test("salto dell’ora legale a Roma, durata UTC senza dipendenza dal numero di barre", () => {
  const first = { ...a, timeUtc: "2024-03-31T00:30:00.000Z" };
  const second = { ...b, timeUtc: "2024-03-31T01:55:02.000Z" };
  expect(measure(first, second).seconds).toBe(5102);
  expect(measurement(first, second)).toContain("1h 25min 2s");
});
test("rifiuta input non finiti, prezzi nulli e date impossibili", () => {
  for (const priceUsd of [
    "0",
    "-0.1",
    "-10",
    "",
    "Infinity",
    "NaN",
    "1e9",
    "34 USD",
  ]) {
    expect(validPrice(priceUsd)).toBe(false);
    expect(() => measure({ ...a, priceUsd }, b)).toThrow();
  }
  expect(() =>
    measure(a, { ...b, timeUtc: "2024-02-31T08:00:00.000Z" }),
  ).toThrow();
  expect(anchorAt(1, null)).toBeNull();
  expect(anchorAt(1, Infinity)).toBeNull();
});
test("nessuna etichetta predefinita e modifica isolata dello stile", () => {
  const one = createDrawing("level", [a], {});
  const two = createDrawing("level", [b], {});
  expect(one.style).toMatchObject({ labelVisible: false, showPrice: true });
  const book = put(put(empty, one), two);
  const custom = {
    ...two,
    style: { ...two.style, width: 3 as const, color: "#ff4058" },
  };
  const next = put(book, custom, true);
  expect(next.items[0]?.style).toEqual(one.style);
  expect(createDrawing("level", [a], next.defaults).style).toEqual(
    custom.style,
  );
  expect(book.items[1]?.style).toEqual(two.style);
  expect(validDrawing({ ...one, anchors: [a, b] })).toBe(false);
  expect(
    validDrawing({ ...custom, style: { ...custom.style, color: "url(x)" } }),
  ).toBe(false);
});
test("annulla e ripristina, una nuova modifica invalida il ripristino", () => {
  const initial: History = { past: [], current: empty, future: [] };
  const saved = transition(
    initial,
    put(empty, createDrawing("trend", [a, b], {})),
  );
  const undone = transition(saved, "undo");
  expect(undone.current).toEqual(empty);
  expect(transition(undone, "redo")).toEqual(saved);
  expect(transition(undone, { ...empty, hidden: true }).future).toEqual([]);
});

const ts = (date: string) => Date.parse(date) / 1000;
test("proiezione mensile interpolata sul calendario UTC anche oltre le barre visibili", () => {
  const axis = timeline(
    [{ time: ts("2024-02-01") }, { time: ts("2024-03-01") }],
    "1M",
  );
  expect(axis.index(ts("2024-02-15"))).toBeCloseTo(14 / 29);
  expect(axis.index(ts("2024-03-16"))).toBeCloseTo(1 + 15 / 31);
  expect(axis.index(ts("2023-12-01"))).toBe(-2);
  expect(axis.time(2)).toBe(ts("2024-04-01"));
});
test("una lacuna non sposta gli istanti sulle candele più vicine", () => {
  const axis = timeline([{ time: 0 }, { time: 60 }, { time: 240 }], "1m");
  expect(axis.index(120)).toBeCloseTo(1 + 1 / 3);
  expect(axis.index(240)).toBe(2);
  expect(axis.index(-60)).toBe(-1);
  expect(axis.index(300)).toBe(3);
});
test("spostamento su scala logaritmica tramite conversione del motore", () => {
  const view: View = {
    width: 500,
    height: 300,
    project: (p: Anchor) => ({
      x: ts(p.timeUtc) / 3600,
      y: -100 * Math.log2(Number(p.priceUsd)),
    }),
    anchor: (point) => anchorAt(point.x * 3600, 2 ** (-point.y / 100)),
  };
  const trend = createDrawing("trend", [a, b], {});
  const moved = move(
    trend,
    undefined,
    { x: 10, y: 100 },
    { x: 11, y: 0 },
    view,
  );
  expect(moved.anchors.map((p) => p.priceUsd)).toEqual([
    "120000.00",
    "132000.00",
  ]);
  expect(moved.anchors[0]?.timeUtc).toBe("2024-03-20T09:00:00.000Z");
  expect(trend.anchors).toEqual([a, b]);
});

test("Fibonacci da B verso A con livelli decimali esatti in entrambe le direzioni", () => {
  expect(retracement(a, b, "0")).toBe("66000");
  expect(retracement(a, b, "61.8")).toBe("62292");
  expect(retracement(b, a, "61.8")).toBe("63708");
  expect(retracement(a, b, "100")).toBe("60000");
  expect(
    retracement(
      { ...a, priceUsd: "0.00000001" },
      { ...b, priceUsd: "0.00000002" },
      "50",
    ),
  ).toBe("0.000000015");
  expect(() => retracement(a, b, "-2")).toThrow();
});
test("rettangoli e Fibonacci richiedono due punti distinti e stili validi", () => {
  const rectangle = createDrawing("rectangle", [a, b], {});
  expect(validDrawing(rectangle)).toBe(true);
  expect(validDrawing({ ...rectangle, anchors: [a, a] })).toBe(false);
  expect(
    validDrawing({ ...rectangle, style: { ...rectangle.style, opacity: 101 } }),
  ).toBe(false);
  const fib = createDrawing("fib", [b, a], {});
  expect(validDrawing(fib)).toBe(true);
  for (const levels of [[], ["0", "0"], ["70"]])
    expect(validDrawing({ ...fib, style: { ...fib.style, levels } })).toBe(
      false,
    );
});
