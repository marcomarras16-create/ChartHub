import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { watchMarket, type Market } from "./feed";
import { fetchHistory } from "./kraken";

vi.mock("./cache", () => ({
  load: async () => undefined,
  save: async () => {},
}));
vi.mock("./kraken", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./kraken")>()),
  fetchHistory: vi.fn(),
}));

const time = Date.UTC(2024, 2, 18) / 1000;
const bar = { time, open: 12, high: 15, low: 10, close: 12, volume: 9 };
const fetchMock = vi.mocked(fetchHistory);
let stop: () => void;
let market: Market;
let doc: EventTarget & { hidden: boolean };
let win: EventTarget;
class FakeSocket {
  static latest: FakeSocket;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  close = vi.fn();
  constructor() {
    FakeSocket.latest = this;
  }
  trade(close: number) {
    this.onmessage?.({
      data: JSON.stringify({
        channel: "ohlc",
        type: "update",
        data: [
          {
            ...bar,
            close,
            volume: 10,
            interval: 1,
            symbol: "BTC/USD",
            interval_begin: new Date(time * 1000).toISOString(),
          },
        ],
      }),
    });
  }
}
function start() {
  stop = watchMarket("1m", (next) => {
    market = next;
  });
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(time * 1000);
  doc = Object.assign(new EventTarget(), { hidden: false });
  win = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("WebSocket", FakeSocket);
  fetchMock.mockReset().mockResolvedValue([bar]);
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("polling REST ogni 30 secondi anche se il WS continua a fallire", async () => {
  vi.stubGlobal(
    "WebSocket",
    class {
      constructor() {
        throw Error();
      }
    },
  );
  start();
  await vi.advanceTimersByTimeAsync(29999);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(market.status).toBe("Riconnessione");
  await vi.advanceTimersByTimeAsync(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(120000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(0);
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(market.status).toBe("In ritardo");
});
test("backoff REST su errori ripetuti e pulizia dei timer", async () => {
  fetchMock.mockRejectedValue(Error());
  start();
  await vi.advanceTimersByTimeAsync(9999);
  expect(market.status).toBe("Errore");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(20000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(fetchMock).toHaveBeenCalledTimes(3);
  stop();
  expect(vi.getTimerCount()).toBe(0);
});
test("stream prima di REST e watchdog dei messaggi mancanti", async () => {
  start();
  FakeSocket.latest.trade(14);
  await vi.advanceTimersByTimeAsync(0);
  expect(market.status).toBe("Live");
  expect(market.snapshot?.bars).toEqual([{ ...bar, close: 14, volume: 10 }]);
  await vi.advanceTimersByTimeAsync(15000);
  expect(market.status).toBe("Riconnessione");
  expect(FakeSocket.latest.close).toHaveBeenCalled();
});
test("sospende e scarta risposte REST e WS obsolete al ritorno da iOS", async () => {
  let resolve!: (bars: (typeof bar)[]) => void;
  fetchMock.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  start();
  const old = FakeSocket.latest;
  win.dispatchEvent(new Event("pagehide"));
  expect(fetchMock.mock.calls[0]?.[1].aborted).toBe(true);
  expect(market.status).toBe("In pausa");
  win.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  await vi.advanceTimersByTimeAsync(0);
  old.trade(15);
  resolve([{ ...bar, close: 10 }]);
  await vi.advanceTimersByTimeAsync(0);
  expect(market.snapshot?.bars).toEqual([bar]);
  expect(old.close).toHaveBeenCalled();
});

test("una stima di rete non riavvia REST e WS, il cambio di trasporto sì", async () => {
  const network = Object.assign(new EventTarget(), { type: "wifi", rtt: 100 });
  vi.stubGlobal("navigator", { onLine: true, connection: network });
  start();
  const socket = FakeSocket.latest;
  network.rtt = 200;
  network.dispatchEvent(new Event("change"));
  await vi.advanceTimersByTimeAsync(0);
  socket.trade(14);
  network.dispatchEvent(new Event("change"));
  expect(socket.close).not.toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(market.status).toBe("Live");
  network.type = "cellular";
  network.dispatchEvent(new Event("change"));
  expect(socket.close).toHaveBeenCalledOnce();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(FakeSocket.latest).not.toBe(socket);
});

test("change senza tipo e online riaprono una sola connessione Kraken", async () => {
  const connection = new EventTarget();
  const browser = { onLine: true, connection };
  vi.stubGlobal("navigator", browser);
  start();
  await vi.advanceTimersByTimeAsync(0);
  browser.onLine = false;
  win.dispatchEvent(new Event("offline"));
  browser.onLine = true;
  connection.dispatchEvent(new Event("change"));
  win.dispatchEvent(new Event("online"));
  connection.dispatchEvent(new Event("change"));
  await vi.advanceTimersByTimeAsync(0);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(FakeSocket.latest.close).not.toHaveBeenCalled();
});
