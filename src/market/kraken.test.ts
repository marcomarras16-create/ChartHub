import { expect, test } from "vitest";
import {
  intervals,
  periods,
  parseRest,
  parseUpdates,
  appendUpdate,
  subscription,
  months,
  isCurrent,
  ordered,
} from "./kraken";

const day = 86400;
const start = Date.UTC(2024, 1, 1) / 1000;
const bar = {
  time: start,
  open: 12,
  high: 20,
  low: 11,
  close: 15,
  volume: 0.1,
};
const row = [start, "12", "20", "11", "15", "13", "0.1", 2];
const packet = {
  channel: "ohlc",
  type: "update",
  data: [
    {
      ...bar,
      symbol: "BTC/USD",
      interval: 1440,
      interval_begin: "2024-02-01T00:00:00.000000Z",
    },
  ],
};
const days = Array.from({ length: 31 }, (_, i) => ({
  ...bar,
  time: start + i * day,
  close: i === 28 ? 18 : 15,
  high: i === 5 ? 22 : 20,
  low: i === 7 ? 10 : 11,
}));

test("REST normalizza la chiave variabile, ordina e tiene l’ultimo duplicato", () => {
  expect(
    parseRest({
      error: [],
      result: {
        last: 1,
        XBTUSD: [
          [start + day, ...row.slice(1)],
          row,
          [...row.slice(0, 4), "19", ...row.slice(5)],
        ],
      },
    }),
  ).toEqual([
    { ...bar, close: 19 },
    { ...bar, time: start + day },
  ]);
});
test("errori Kraken, valori impossibili e risposte vuote sono rifiutati", () => {
  expect(() => parseRest({ error: ["EAPI:Rate limit exceeded"] })).toThrow();
  for (const rows of [
    [],
    [[start, "NaN", ...row.slice(2)]],
    [[start, 0, ...row.slice(2)]],
    [[start, 25, ...row.slice(2)]],
    [[...row.slice(0, 6), -1, 2]],
  ])
    expect(() =>
      parseRest({ error: [], result: { XXBTZUSD: rows } }),
    ).toThrow();
});
test("intervalli REST e WS, 1M usa candele giornaliere", () => {
  expect(periods.map((p) => intervals[p])).toEqual([
    1, 5, 15, 30, 60, 240, 1440, 10080, 1440,
  ]);
  for (const p of periods)
    expect(JSON.parse(subscription(p)).params).toEqual({
      channel: "ohlc",
      interval: intervals[p],
      symbol: ["BTC/USD"],
      snapshot: false,
    });
});
test("solo update OHLC per coppia e timeframe corretti", () => {
  expect(parseUpdates(packet, "1M")).toEqual([bar]);
  expect(parseUpdates(packet, "1m")).toEqual([]);
  expect(
    parseUpdates(
      { ...packet, data: [{ ...packet.data[0], symbol: "ETH/USD" }] },
      "1D",
    ),
  ).toEqual([]);
  expect(parseUpdates({ channel: "heartbeat" }, "1D")).toEqual([]);
  expect(() => parseUpdates({ success: false }, "1D")).toThrow();
});
test("aggiornamenti cumulativi, duplicati e pacchetti tardivi", () => {
  const next = { ...bar, volume: 15, close: 17 };
  const bars = appendUpdate([bar], next);
  expect(bars).toEqual([next]);
  expect(appendUpdate(bars, next)).toEqual([next]);
  expect(appendUpdate(bars, bar)).toBe(bars);
  expect(appendUpdate(bars, { ...bar, time: start - day })).toBe(bars);
  expect(appendUpdate(bars, { ...bar, time: start + day })).toHaveLength(2);
});
test("limite di 720 anche dopo il rollover, nessuna ricostruzione delle lacune", () => {
  const history = ordered(
    Array.from({ length: 800 }, (_, i) => ({ ...bar, time: start + i * 60 })),
  );
  expect(history).toHaveLength(720);
  expect(history[0]?.time).toBe(start + 80 * 60);
  const after = appendUpdate(history, { ...bar, time: start + 900 * 60 });
  expect(after).toHaveLength(720);
  expect(after.at(-2)?.time).toBe(start + 799 * 60);
});
test("febbraio bisestile UTC completo e marzo parziale, volume decimale", () => {
  const now = start + 30 * day + 300;
  expect(months(days, now)).toEqual({
    skipped: 0,
    bars: [
      { ...bar, high: 22, low: 10, close: 18, volume: 2.9 },
      { ...bar, time: start + 29 * day, volume: 0.2 },
    ],
  });
  expect(isCurrent(days.at(-1)!, "1M", now)).toBe(true);
  expect(isCurrent(days.at(-1)!, "1M", start + 31 * day)).toBe(false);
});
test("esclude primo mese troncato, giorni mancanti e mese corrente lacunoso", () => {
  const now = start + 30 * day;
  for (const i of [0, 14, 28, 30]) {
    const result = months(
      days.filter((_, index) => index !== i),
      now,
    );
    expect(result.skipped).toBe(1);
    expect(result.bars[0]?.time).toBe(i === 30 ? start : start + 29 * day);
  }
});
test("anno nuovo UTC, senza spostare la frontiera al fuso locale", () => {
  const time = Date.UTC(2023, 11, 1) / 1000;
  const rows = Array.from({ length: 32 }, (_, i) => ({
    ...bar,
    time: time + i * day,
  }));
  expect(months(rows, time + 31 * day).bars.map((b) => b.time)).toEqual([
    time,
    Date.UTC(2024, 0, 1) / 1000,
  ]);
});

test("soglia di un minuto e quotazione non aggiornata", () => {
  expect(isCurrent(bar, "1m", start + 59)).toBe(true);
  expect(isCurrent(bar, "1m", start + 60)).toBe(false);
  expect(isCurrent(bar, "1m", start - 1)).toBe(false);
});
