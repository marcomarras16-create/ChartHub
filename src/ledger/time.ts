import { LedgerError } from "./model";
import type { Options } from "../chart/options";
type Zone = Options["zone"];

export function localTime(iso: string, zone: Zone) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(
    fmt.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
  );
  return (
    p.year +
    "-" +
    p.month +
    "-" +
    p.day +
    "T" +
    p.hour +
    ":" +
    p.minute +
    ":" +
    p.second
  );
}
// Risolvi l'ora di parete nel fuso dell'app, indipendente da quello del dispositivo.
export function utcTime(local: string, zone: Zone, original?: string) {
  if (local.length === 16) local += ":00";
  if (original && localTime(original, zone) === local) return original;
  const guess = Date.parse(local + "Z");
  if (Number.isFinite(guess)) {
    const offsets = new Set(
      [guess - 86400000, guess + 86400000].map(
        (time) =>
          Date.parse(localTime(new Date(time).toISOString(), zone) + "Z") -
          time,
      ),
    );
    const times = Array.from(offsets, (offset) =>
      new Date(guess - offset).toISOString(),
    ).filter((iso) => localTime(iso, zone) === local);
    if (times.length === 1) return times[0]!;
    if (times.length > 1)
      throw new LedgerError(
        "Ora ambigua per il cambio di orario. Usa il fuso UTC nelle impostazioni.",
      );
  }
  throw new LedgerError("Data o ora inesistente. Controlla il fuso orario.");
}
