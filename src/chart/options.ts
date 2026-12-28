import { periods, record, type Period } from "../market/kraken";

export type Options = {
  theme: "dark" | "light" | "system";
  period: Period;
  quick: Period[];
  zone: "Europe/Rome" | "UTC";
  volume: boolean;
  log: boolean;
  grid: boolean;
  expanded: boolean;
  showPmc: boolean;
  showSimulation: boolean;
  showMarkers: boolean;
};
export const defaults: Options = {
  theme: "dark",
  period: "1D",
  quick: ["15m", "1h", "4h", "1D", "1W"],
  zone: "Europe/Rome",
  volume: false,
  log: false,
  grid: true,
  expanded: true,
  showPmc: true,
  showSimulation: true,
  showMarkers: true,
};

export function readOptions(): Options {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem("charthub-chart-v1") ?? "null",
    );
    if (record(value)) {
      const quick = periods.filter(
        (period) => Array.isArray(value.quick) && value.quick.includes(period),
      );
      return {
        theme: "dark",
        period:
          periods.find((period) => period === value.period) ?? defaults.period,
        quick: quick.length && quick.length <= 5 ? quick : defaults.quick,
        zone: value.zone === "UTC" ? "UTC" : "Europe/Rome",
        volume: value.volume === true,
        log: value.log === true,
        grid: value.grid !== false,
        expanded: value.expanded !== false,
        showPmc: value.showPmc !== false,
        showSimulation: value.showSimulation !== false,
        showMarkers: value.showMarkers !== false,
      };
    }
  } catch {
    /* Navigazione privata o preferenze non leggibili. */
  }
  return defaults;
}
export type ChartProps = {
  options: Options;
  change: (patch: Partial<Options>) => void;
};
