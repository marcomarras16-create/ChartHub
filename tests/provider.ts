import type { Page } from "@playwright/test";

// Solo Playwright. Nessun dato di prova è incluso nella build.
export const today = Date.UTC(2024, 2, 18);
export function history(interval = 1440) {
  const step = interval * 60;
  const end = Math.floor(today / 1000 / step) * step;
  const point = (i: number) =>
    Math.round(
      60000 +
        1800 * Math.sin(i / 9) +
        740 * Math.cos(i / 3) +
        350 * Math.sin(i * 37) +
        i * 24,
    );
  const rows = Array.from({ length: 180 }, (_, i) => {
    const open = point(i),
      close = point(i + 1);
    return [
      end - (179 - i) * step,
      String(open),
      String(Math.max(open, close) + 150 + (i % 7) * 43),
      String(Math.min(open, close) - 270),
      String(close),
      "0",
      String(11 + (i % 17) * 3),
      21,
    ];
  });
  return { error: [], result: { last: end, XXBTZUSD: rows } };
}
export function update(interval = 1440, close = 67000) {
  return JSON.stringify({
    channel: "ohlc",
    type: "update",
    data: [
      {
        symbol: "BTC/USD",
        interval,
        interval_begin: new Date(today).toISOString(),
        open: 65300,
        close,
        high: 68200,
        low: 64000,
        volume: 120,
      },
    ],
  });
}
export async function fixture(page: Page) {
  await page.route("https://cdn.jsdelivr.net/**", (r) => r.abort());
  await page.clock.setFixedTime(new Date(today + 15000));
  await page.route("https://api.kraken.com/**", (route) => {
    const interval = Number(
      new URL(route.request().url()).searchParams.get("interval"),
    );
    return route.fulfill({ json: history(interval) });
  });
  await page.routeWebSocket("wss://ws.kraken.com/v2", (socket) => {
    socket.onMessage((data) => {
      const { params } = JSON.parse(String(data));
      socket.send(update(params.interval));
    });
  });
}
