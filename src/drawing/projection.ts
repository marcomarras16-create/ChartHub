import Decimal from "decimal.js";
import { intervals, type Period } from "../market/kraken";
import { validPrice, type Drawing, type Anchor } from "./model";

export type Point = { x: number; y: number };
export type View = {
  width: number;
  height: number;
  project: (a: Anchor) => Point;
  anchor: (p: Point, snap?: boolean) => Anchor | null;
};

// Gli indici del grafico sono equidistanti, gli istanti UTC no.
// Interpoliamo solo le coordinate, mai i prezzi di mercato.
export function timeline(bars: readonly { time: number }[], period: Period) {
  const last = bars.length - 1;
  function outside(i: number, edge: number) {
    const t = bars[edge]!.time;
    if (period !== "1M") return t + (i - edge) * intervals[period] * 60;
    const d = new Date(t * 1000);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i - edge, 1) / 1000;
  }
  const time = (i: number) => bars[i]?.time ?? outside(i, i < 0 ? 0 : last);
  function index(t: number) {
    if (t < time(0) || t > time(last)) {
      const edge = t < time(0) ? 0 : last;
      if (period !== "1M")
        return edge + (t - time(edge)) / (intervals[period] * 60);
      const a = new Date(time(edge) * 1000),
        b = new Date(t * 1000);
      const i =
        edge +
        12 * (b.getUTCFullYear() - a.getUTCFullYear()) +
        b.getUTCMonth() -
        a.getUTCMonth();
      return i + (t - time(i)) / (time(i + 1) - time(i));
    }
    let lo = 0,
      hi = last;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (time(mid) <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo + (t - time(lo)) / (time(lo + 1) - time(lo));
  }
  return { time, index };
}

export function move(
  item: Drawing,
  handle: number | undefined,
  start: Point,
  end: Point,
  view: View,
) {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const anchors = item.anchors.map((a, i) => {
    if (handle !== undefined && handle !== i) return a;
    const p = view.project(a);
    const moved = view.anchor({ x: p.x + dx, y: p.y + dy });
    if (!moved) return null;
    return {
      timeUtc: item.type === "level" || dx === 0 ? a.timeUtc : moved.timeUtc,
      priceUsd: dy === 0 ? a.priceUsd : moved.priceUsd,
    };
  });
  if (!anchors.every((a) => a !== null)) return item;
  return { ...item, anchors };
}

export function anchorAt(time: number, value: number | null): Anchor | null {
  if (
    value === null ||
    !Number.isFinite(value) ||
    !Number.isFinite(time) ||
    Math.abs(time) > 8640000000000
  )
    return null;
  const priceUsd = new Decimal(value).toFixed(2);
  return validPrice(priceUsd)
    ? { priceUsd, timeUtc: new Date(Math.round(time) * 1000).toISOString() }
    : null;
}
