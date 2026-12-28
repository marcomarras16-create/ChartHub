import { expect, test } from "vitest";
import {
  day,
  findBar,
  mergeBars,
  missing,
  prepareDays,
  readDaily,
} from "./history";

const start = Date.UTC(2020, 0, 1) / 1000;
const bar = (i: number) => ({
  time: start + i * day,
  open: 11,
  high: 15,
  low: 10,
  close: 12,
  volume: 0.1,
});
const line = (i: number) => [bar(i).time, 11, 15, 10, 12, "1e-1", 3].join(",");
const file = (text: string, name = "XBTUSD_1440.csv") =>
  Object.assign(new Blob([text]), { name });
const now = start + 2000 * day;
const read = (text: string, name?: string) =>
  readDaily(file(text, name), now, () => {});

test("CSV giornaliero oltre 720 barre, BOM, CRLF, esponenti, ordine e duplicati", async () => {
  const rows = Array.from({ length: 1500 }, (_, i) => line(i)).reverse();
  const progress: number[] = [];
  const data = await readDaily(
    file("\uFEFF" + [...rows, line(0)].join("\r\n") + "\n"),
    now,
    (n) => progress.push(n),
  );
  expect(progress).toEqual([500, 1000, 1500]);
  expect(data.duplicates).toBe(1);
  expect(data.bars).toHaveLength(1500);
  expect(data.bars[0]).toEqual(bar(0));
  expect(findBar(data.bars, bar(1000).time)).toEqual(bar(1000));
  expect(findBar(data.bars, start + 60)).toBeUndefined();
});

test("rifiuta il file intero per simbolo, intervallo, tempo, campi o duplicato discordante", async () => {
  for (const name of ["XBTEUR_1440.csv", "XBTUSD_1.csv", "BTCUSD_1440.csv.zip"])
    await expect(read(line(0), name)).rejects.toThrow();
  for (const bad of [
    line(0).replace("12,", "14,"),
    line(2000),
    line(2001),
    line(0).replace(String(start), String(start + 60)),
    line(1).slice(0, -2),
    line(1).replace(",15,", ",9,"),
    line(1).replace("1e-1", "NaN"),
    line(1) + "x",
    "<script>",
  ])
    await expect(read(line(0) + "\n" + bad)).rejects.toThrow("Riga 2");
  await expect(read("")).rejects.toThrow();
  await expect(read("x".repeat(2 * 1024 * 1024 + 1))).rejects.toThrow("2 MiB");
});

test("sovrapposizioni e buchi al confine, precedenza al feed senza sommare volumi", () => {
  const recent = { ...bar(2), close: 14 };
  const merged = mergeBars([bar(0), bar(2), bar(5)], [bar(1), recent, bar(6)]);
  expect(merged).toEqual([bar(0), bar(1), recent, bar(5), bar(6)]);
  expect(missing(merged, day)).toBe(2);
  expect(prepareDays(merged, [], bar(9).time, false)(bar(9)).gaps).toBe(4);
});

test("mese bisestile tra archivio e REST, coda WS cumulativa e mesi troncati", () => {
  const days = Array.from({ length: 63 }, (_, i) => bar(i));
  const open = bar(63);
  const render = prepareDays(
    days.slice(0, 50),
    days.slice(48),
    open.time,
    true,
  );
  const a = render(open),
    b = render({ ...open, volume: 0.3 });
  expect(a.bars.map((x) => x.volume)).toEqual([3.1, 2.9, 0.4]);
  expect(b.bars.map((x) => x.volume)).toEqual([3.1, 2.9, 0.6]);
  expect(a.bars[0]).toBe(b.bars[0]);
  const incomplete = prepareDays(
    days.slice(0, 48),
    days.slice(49),
    undefined,
    true,
  )();
  expect(incomplete).toMatchObject({ gaps: 1, skipped: 2 });
  expect(incomplete.bars).toHaveLength(1);
});
