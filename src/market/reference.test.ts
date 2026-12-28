import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { archivePage } from "./archive";
import { load, save } from "./cache";
import { exchangeDay, lookupRate, parseRates } from "./exchange";
import { fetchHistory } from "./kraken";
import { btcAt, candleReference } from "./reference";

vi.mock("./cache", () => ({ load: vi.fn(), save: vi.fn() }));
vi.mock("./archive", () => ({ archivePage: vi.fn() }));
vi.mock("./kraken", async (original) => ({
  ...(await original<typeof import("./kraken")>()),
  fetchHistory: vi.fn(),
}));

const time = Date.UTC(2024, 2, 1);
const candle = {
  time: time / 1000,
  open: 62500.5,
  high: 66000,
  low: 62000,
  close: 64900,
  volume: 1,
};
const daily = { bars: [candle], received: time + 86400000 };
const when = (ms: number) => new Date(time + ms).toISOString();
const signal = new AbortController().signal;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(time + 86400000);
  vi.stubGlobal("navigator", { onLine: true });
  vi.mocked(load).mockResolvedValue(undefined);
  vi.mocked(fetchHistory).mockRejectedValue(new Error("offline"));
  vi.mocked(archivePage).mockResolvedValue({ bars: [], before: undefined });
  vi.mocked(save).mockResolvedValue(undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.useRealTimers();
});
it("sceglie l'estremità più vicina solo nella barra richiesta, mai una chiusura ancora parziale", () => {
  const quote = (offset: number, received = daily.received) =>
    candleReference(time + offset, "1m", { ...daily, received }, "cache");
  expect(quote(12000)?.value).toBe("62500.5");
  expect(quote(59000)).toMatchObject({
    value: "64900",
    source: { edge: "close", asOfUtc: when(59000) },
  });
  expect(quote(59000, time + 58000)?.source.edge).toBe("open");
  expect(quote(-1)).toBeUndefined();
  expect(quote(60000)).toBeUndefined();
});
it("preferisce la cache al minuto a grafico e CSV giornalieri, anche senza rete", async () => {
  vi.stubGlobal("navigator", { onLine: false });
  vi.mocked(load).mockImplementation(async (p) =>
    p === "1m" ? daily : undefined,
  );
  const quote = await btcAt(
    when(41000),
    { period: "1D", status: "Offline", snapshot: daily },
    signal,
  );
  expect(quote).toMatchObject({
    value: "64900",
    source: { origin: "cache", period: "1m" },
  });
  expect(fetchHistory).not.toHaveBeenCalled();
});
it("usa un solo snapshot più preciso, senza inviare l'istante a Kraken", async () => {
  vi.mocked(fetchHistory).mockResolvedValue([candle]);
  const quote = await btcAt(
    when(14000),
    { period: "1D", status: "Live", snapshot: daily },
    signal,
  );
  expect(fetchHistory).toHaveBeenCalledExactlyOnceWith("5m", signal);
  expect(quote?.source).toMatchObject({ period: "5m", origin: "rest" });
});
it("recupera l'anno importato fuori dalle pagine visibili prima di una barra settimanale", async () => {
  vi.setSystemTime(Date.UTC(2027, 0, 1));
  vi.mocked(archivePage).mockResolvedValue({
    bars: [candle],
    before: undefined,
  });
  const quote = await btcAt(
    when(70000000),
    { period: "1W", status: "Live", snapshot: daily },
    signal,
  );
  expect(archivePage).toHaveBeenCalledWith("2025", 1);
  expect(quote).toMatchObject({
    value: "64900",
    source: { period: "1D", origin: "archive" },
  });
  expect(fetchHistory).not.toHaveBeenCalled();
});
it("nessun prezzo corrente per una lacuna storica o un istante futuro", async () => {
  vi.mocked(fetchHistory).mockResolvedValue([candle]);
  for (const iso of [when(-3600000), when(86400001)]) {
    expect(
      await btcAt(
        iso,
        { period: "1D", status: "Live", snapshot: daily },
        signal,
      ),
    ).toBeUndefined();
  }
});
it("BCE in USD per EUR, data di Francoforte, weekend e limiti di copertura", () => {
  const rates = parseRates(
    "date,JPY,USD\r\n2024-03-29,161,1.0100\r\n2024-04-02,162,1.1234\r\n",
  );
  expect(exchangeDay("2024-04-01T22:30:00Z")).toBe("2024-04-02");
  expect(lookupRate(rates, "2024-03-31T12:00:00Z")).toEqual({
    value: "1.0100",
    source: { provider: "ECB", date: "2024-03-29" },
  });
  expect(lookupRate(rates, "2024-04-02T18:00:00Z")?.value).toBe("1.1234");
  expect(lookupRate(rates, "2024-03-25T13:00:00Z")).toBeUndefined();
  expect(lookupRate(rates, "2024-04-10T00:00:00Z")).toBeUndefined();
});
it("rifiuta valuta errata, date impossibili, duplicati e tassi non validi", () => {
  for (const data of [
    "date,EUR\n2024-01-01,1.2",
    "date,USD\n2024-02-31,1.2",
    "date,USD\n2024-01-01,1\n2024-01-01,2",
    ...["-1", "0", "NaN", "1e4", ""].map((v) => "date,USD\n2024-01-01," + v),
  ])
    expect(() => parseRates(data)).toThrow();
});
it("il CSV chiuso completa una barra giornaliera ancora aperta in cache", async () => {
  vi.stubGlobal("navigator", { onLine: false });
  vi.mocked(load).mockImplementation(async (p) =>
    p === "1D" ? { ...daily, received: time + 8000 } : undefined,
  );
  vi.mocked(archivePage).mockResolvedValue({
    bars: [candle],
    before: undefined,
  });
  const quote = await btcAt(when(82000000), { status: "Offline" }, signal);
  expect(quote).toMatchObject({
    value: "64900",
    source: { edge: "close", origin: "archive" },
  });
});
