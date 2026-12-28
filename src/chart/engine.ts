import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  TrackingModeExitMode,
  HistogramSeries,
  PriceScaleMode,
  TickMarkType,
  createChart,
  type UTCTimestamp,
  type Time,
  type Logical,
  type ISeriesPrimitive,
  type ISeriesPrimitiveAxisView,
} from "lightweight-charts";
import { findBar } from "../market/history";
import { intervals, type Candle } from "../market/kraken";
import { timeline, anchorAt, type View } from "../drawing/projection";
import type { Drawing } from "../drawing/model";
import type { Options } from "./options";

const upColor = "#00e5b7",
  downColor = "#ff465c";
const price = new Intl.NumberFormat("it-IT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const levelPrice = new Intl.NumberFormat("it-IT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 8,
});
export function formatPrice(value: number) {
  return price.format(value);
}

export function dates(timeZone: string) {
  const formatter = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("it-IT", { timeZone, ...options });
  return {
    year: formatter({ year: "numeric" }),
    month: formatter({ month: "short", year: "2-digit" }),
    date: formatter({ day: "numeric", month: "short" }),
    clock: formatter({ hour: "2-digit", minute: "2-digit" }),
    full: formatter({
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    }),
    stamp: formatter({ dateStyle: "short", timeStyle: "medium" }),
  };
}

function candle(bar: Candle) {
  return { ...bar, time: bar.time as UTCTimestamp };
}
function volumeBar(bar: Candle) {
  return {
    time: bar.time as UTCTimestamp,
    value: bar.volume,
    color: bar.close >= bar.open ? "#00e5b766" : "#ff465c77",
  };
}

export type AverageLine = {
  label: string;
  color: string;
  price: number;
  text: string;
};

export function mountChart(
  element: HTMLElement,
  period: Options["period"],
  zone: Options["zone"],
  inspect: (bar?: Candle) => void,
) {
  const fmt = dates(zone);
  const chart = createChart(element, {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: "#060f18" },
      textColor: "#b9cbda",
      attributionLogo: true,
      fontFamily: "system-ui",
    },
    localization: {
      locale: "it-IT",
      priceFormatter: formatPrice,
      timeFormatter: (time: Time) => fmt.full.format(Number(time) * 1000),
    },
    rightPriceScale: { borderColor: "#223345", minimumWidth: 76 },
    timeScale: {
      lockVisibleTimeRangeOnResize: true,
      timeVisible: intervals[period] < 1440,
      secondsVisible: false,
      rightOffset: 4,
      borderColor: "#223345",
      fixLeftEdge: true,
      fixRightEdge: false,
      tickMarkFormatter: (time: Time, kind: TickMarkType) => {
        const value = Number(time) * 1000;
        if (kind === TickMarkType.Year) return fmt.year.format(value);
        if (kind === TickMarkType.Month) return fmt.month.format(value);
        if (kind === TickMarkType.DayOfMonth) return fmt.date.format(value);
        return fmt.clock.format(value);
      },
    },
    crosshair: {
      mode: CrosshairMode.Normal,
      horzLine: { color: "#95b9de" },
      vertLine: { color: "#95b9de" },
    },
    trackingMode: { exitMode: TrackingModeExitMode.OnTouchEnd },
    // Anche l’asse prezzi consulta vertTouchDrag per distinguere il gesto
    // dallo scorrimento della pagina. Il motore gestisce entrambe le scale.
    handleScroll: { vertTouchDrag: true, horzTouchDrag: true },
    handleScale: {
      pinch: true,
      axisPressedMouseMove: { time: true, price: true },
    },
  });
  function cancelTouch(event: TouchEvent) {
    // Lightweight Charts 5.4 interroga touchend per liberare il puntatore.
    // Una sospensione con touchcancel altrimenti assorbe il gesto successivo.
    if (
      event.target instanceof HTMLCanvasElement &&
      event.changedTouches.length
    ) {
      const end = new Event("touchend", { bubbles: true });
      event.target.dispatchEvent(
        Object.assign(end, {
          touches: event.touches,
          changedTouches: event.changedTouches,
          targetTouches: event.targetTouches,
        }),
      );
    }
    chart.clearCrosshairPosition();
    inspect();
  }
  element.addEventListener("touchcancel", cancelTouch);
  const candles = chart.addSeries(CandlestickSeries, {
    upColor,
    downColor,
    wickUpColor: upColor,
    wickDownColor: downColor,
    borderVisible: false,
    priceLineColor: "#00dcb8",
  });
  const volumes = chart.addSeries(HistogramSeries, {
    priceScaleId: "volume",
    priceFormat: { type: "volume" },
    priceLineVisible: false,
    lastValueVisible: false,
  });
  volumes.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
  let data: Candle[] = [];
  let showVolume = false;
  chart.subscribeCrosshairMove((event) => {
    const bar = event.seriesData.get(candles);
    inspect(bar && "open" in bar ? findBar(data, Number(bar.time)) : undefined);
  });

  // La primitiva notifica anche le modifiche della scala verticale e dell'autoscala.
  const listeners = new Set<() => void>();
  let frame = 0;
  let labels: ISeriesPrimitiveAxisView[] = [];
  let averages: AverageLine[] = [];
  let averageLabels: ISeriesPrimitiveAxisView[] = [];
  let invalidate: (() => void) | undefined;
  const primitive: ISeriesPrimitive = {
    attached({ requestUpdate }) {
      invalidate = requestUpdate;
    },
    updateAllViews() {
      if (listeners.size && !frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          listeners.forEach((listener) => listener());
        });
    },
    priceAxisViews: () => [...labels, ...averageLabels],
    autoscaleInfo() {
      if (!averages.length) return null;
      const prices = averages.map((item) => item.price);
      return {
        priceRange: {
          minValue: Math.min(...prices),
          maxValue: Math.max(...prices),
        },
      };
    },
  };
  candles.attachPrimitive(primitive);

  function view(): View | null {
    const scale = chart.timeScale();
    const origin = scale.logicalToCoordinate(0 as Logical);
    const next = scale.logicalToCoordinate(1 as Logical);
    if (!data.length || origin === null || next === null || next <= origin)
      return null;
    const { width, height } = chart.paneSize();
    const spacing = next - origin;
    const axis = timeline(data, period);
    return {
      width,
      height,
      project(a) {
        const x = origin + axis.index(Date.parse(a.timeUtc) / 1000) * spacing;
        const y = candles.priceToCoordinate(Number(a.priceUsd)) ?? NaN;
        return { x, y };
      },
      anchor({ x, y }, snap = false) {
        const index = (x - origin) / spacing;
        const i = Math.floor(index);
        const time = snap
          ? axis.time(Math.round(index))
          : axis.time(i) + (index - i) * (axis.time(i + 1) - axis.time(i));
        return anchorAt(time, candles.coordinateToPrice(y));
      },
    };
  }
  function reset() {
    candles.priceScale().setAutoScale(true);
    chart.timeScale().resetTimeScale();
    if (data.length) {
      const count = Math.max(32, Math.floor(chart.timeScale().width() / 8));
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, data.length - count),
        to: data.length + 3,
      });
    }
    inspect();
  }
  return {
    reset,
    view,
    onView(callback: () => void) {
      listeners.add(callback);
      callback();
      return () => {
        listeners.delete(callback);
      };
    },
    setAverages(items: AverageLine[]) {
      averages = items;
      averageLabels = items.map(({ price, color, text }) => {
        const coordinate = () => candles.priceToCoordinate(price) ?? -1;
        return {
          coordinate,
          text: () => text,
          backColor: () => color,
          textColor: () => "#060f18",
          visible: () =>
            coordinate() >= 0 && coordinate() <= chart.paneSize().height,
        };
      });
      invalidate?.();
    },
    averageView() {
      const { width, height } = chart.paneSize();
      const lines = averages.flatMap((item) => {
        const y = candles.priceToCoordinate(item.price);
        return y !== null && y >= 0 && y <= height ? [{ ...item, y }] : [];
      });
      return { width, height, lines };
    },
    setLabels(items: Drawing[]) {
      labels = items
        .filter((d) => d.type === "level" && d.style.showPrice)
        .map((d) => {
          const price = Number(d.anchors[0]!.priceUsd);
          const coordinate = () => candles.priceToCoordinate(price) ?? -1;
          const color = d.style.color;
          const brightness =
            0.299 * parseInt(color.slice(1, 3), 16) +
            0.587 * parseInt(color.slice(3, 5), 16) +
            0.114 * parseInt(color.slice(5, 7), 16);
          return {
            coordinate,
            text: () => levelPrice.format(price),
            backColor: () => color,
            textColor: () => (brightness > 135 ? "#060f18" : "#ffffff"),
            visible: () =>
              coordinate() >= 0 && coordinate() <= chart.paneSize().height,
          };
        });
      invalidate?.();
    },
    remove() {
      element.removeEventListener("touchcancel", cancelTouch);
      listeners.clear();
      cancelAnimationFrame(frame);
      chart.remove();
    },
    configure({ log, grid, volume }: Options, light: boolean) {
      const lines = { visible: grid, color: light ? "#d9e3ea" : "#142634" };
      const borderColor = light ? "#b5c8d6" : "#223345";
      chart.applyOptions({
        layout: {
          background: {
            type: ColorType.Solid,
            color: light ? "#f3f7fa" : "#060f18",
          },
          textColor: light ? "#354b5d" : "#b9cbda",
        },
        rightPriceScale: { borderColor },
        timeScale: { borderColor },
        grid: { vertLines: lines, horzLines: lines },
      });
      candles.applyOptions({
        upColor: light ? "#008569" : upColor,
        wickUpColor: light ? "#008569" : upColor,
        priceLineColor: light ? "#007762" : "#00dcb8",
        downColor: light ? "#cc2847" : downColor,
        wickDownColor: light ? "#cc2847" : downColor,
      });
      candles.priceScale().applyOptions({
        mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        scaleMargins: { top: 0.09, bottom: volume ? 0.24 : 0.09 },
      });
      if (volume !== showVolume) {
        showVolume = volume;
        volumes.setData(showVolume ? data.map(volumeBar) : []);
      }
      volumes.applyOptions({ visible: volume });
    },
    render(next: Candle[]) {
      const first = !data.length || (data.length === 1 && next.length > 2);
      const last = next.at(-1);
      // Aggiornamento incrementale solo se il prefisso è invariato.
      const incremental =
        last &&
        data.length === next.length &&
        data.at(-1)?.time === last.time &&
        next.every((bar, i) => i === next.length - 1 || bar === data[i]);
      const prepended =
        data.length &&
        next.length > data.length &&
        next[0]!.time < data[0]!.time &&
        last?.time === data.at(-1)?.time;
      const visible = prepended
        ? chart.timeScale().getVisibleLogicalRange()
        : null;
      const shift = next.length - data.length;
      data = next;
      if (incremental) {
        candles.update(candle(last));
        if (showVolume) volumes.update(volumeBar(last));
      } else {
        candles.setData(next.map(candle));
        if (showVolume) volumes.setData(next.map(volumeBar));
        // Aggiungere anni a sinistra non deve riportare l'utente all'ultima barra.
        if (visible)
          chart.timeScale().setVisibleLogicalRange({
            from: visible.from + shift,
            to: visible.to + shift,
          });
      }
      if (first && data.length) reset();
    },
  };
}
