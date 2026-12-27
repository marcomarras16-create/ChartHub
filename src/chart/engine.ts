import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  PriceScaleMode,
  TickMarkType,
  createChart,
  type UTCTimestamp,
  type Time,
} from "lightweight-charts";
import { intervals, type Candle } from "../market/kraken";
import type { Options } from "./options";

const upColor = "#00e5b7",
  downColor = "#ff465c";
const price = new Intl.NumberFormat("it-IT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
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
function volume(bar: Candle) {
  return {
    time: bar.time as UTCTimestamp,
    value: bar.volume,
    color: bar.close >= bar.open ? "#00e5b766" : "#ff465c77",
  };
}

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
    handleScroll: { vertTouchDrag: false },
    handleScale: { pinch: true },
  });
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
  chart.subscribeCrosshairMove((event) => {
    const bar = event.seriesData.get(candles);
    inspect(
      bar && "open" in bar
        ? data.find((item) => item.time === bar.time)
        : undefined,
    );
  });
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
    remove: () => chart.remove(),
    configure({ log, grid, volume }: Options) {
      const lines = { visible: grid, color: "#142634" };
      chart.applyOptions({ grid: { vertLines: lines, horzLines: lines } });
      candles.priceScale().applyOptions({
        mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        scaleMargins: { top: 0.09, bottom: volume ? 0.24 : 0.09 },
      });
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
      data = next;
      if (incremental) {
        candles.update(candle(last));
        volumes.update(volume(last));
      } else {
        candles.setData(next.map(candle));
        volumes.setData(next.map(volume));
      }
      if (first && data.length) reset();
    },
  };
}
