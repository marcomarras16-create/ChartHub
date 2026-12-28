import { expect, test } from "@playwright/test";
import { fixture, history, today, update } from "./provider";

test("errore senza prezzi fittizi, riprova e cache dopo reload senza rete", async ({
  page,
  context,
}) => {
  let failed = true;
  await page.clock.setFixedTime(new Date(today + 15000));
  await page.routeWebSocket("wss://ws.kraken.com/v2", (ws) =>
    ws.onMessage(() => ws.close()),
  );
  await page.route("https://api.kraken.com/**", (r) =>
    failed ? r.abort() : r.fulfill({ json: history() }),
  );
  await page.goto("./");
  await expect(page.getByRole("status")).toHaveText("Errore");
  await expect(page.locator("h1")).toHaveText("BTC/USD");
  await expect(page.locator(".empty")).toContainText("Dati non disponibili");
  failed = false;
  await page.getByRole("button", { name: "Riprova" }).click();
  await expect(page.locator(".history")).toContainText("180 candele");
  const price = await page.locator("h1").textContent();
  await context.setOffline(true);
  await expect(page.getByRole("status")).toHaveText("Offline");
  await context.setOffline(false);
  failed = true;
  await page.reload();
  await expect(page.locator(".feed")).toContainText("Cache");
  await expect(page.locator("h1")).toHaveText(price!);
  await expect(page.locator(".market-info")).toContainText("non live");
  await expect(page.locator("time")).toBeVisible();
});

test("crosshair, zoom, pan, reset, volume, log e persistenza delle preferenze", async ({
  page,
}) => {
  await fixture(page);
  await page.goto("./");
  await expect(page.locator(".history")).toContainText("180 candele");
  const canvas = page.locator(".canvas");
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const legend = page.locator(".ohlc span").first();
  const last = await legend.innerText();
  await page.mouse.move(x, y);
  await expect(legend).not.toHaveText(last);
  const initial = await legend.innerText();
  await page.mouse.move(x + 300, y);
  await page.mouse.wheel(0, -400);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.mouse.move(x, y);
  await expect(legend).not.toHaveText(initial);
  const zoomed = await legend.innerText();
  await page.mouse.down();
  await page.mouse.move(x + 160, y, { steps: 10 });
  await page.mouse.up();
  await page.mouse.move(x, y);
  await expect(legend).not.toHaveText(zoomed);
  await page.getByRole("button", { name: "Reset" }).click();
  await page.mouse.move(x, y);
  await expect(legend).toHaveText(initial);
  for (const label of ["Scala log", "Griglia", "Volume"])
    await page.getByRole("button", { name: label }).click();
  await expect(page.locator(".ohlc")).toContainText("BTC");
  await page.getByRole("button", { name: "4h", exact: true }).click();
  await page.locator("summary").click();
  await expect(page.locator(".strip")).toBeHidden();
  // La UI è ottimistica. Verificare anche la scrittura asincrona prima di
  // distruggere il documento, senza introdurre attese di durata arbitraria.
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve, reject) => {
        const db = indexedDB.open("charthub-ledger");
        db.onerror = () => reject(db.error);
        db.onsuccess = () => {
          const read = db.result
            .transaction("preferences")
            .objectStore("preferences")
            .get("local");
          read.onsuccess = () =>
            resolve(read.result?.options.expanded === false);
          read.onerror = () => reject(read.error);
          db.result.close();
        };
      }),
  );
  await page.reload();
  for (const label of ["Scala log", "Volume", "4h"])
    await expect(
      page.getByRole("button", { name: label, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Griglia" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator(".strip")).toBeHidden();
});

test("annulla il vecchio intervallo e mostra il mese parziale su mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(today + 15000));
  await page.routeWebSocket("wss://ws.kraken.com/v2", () => {});
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("https://api.kraken.com/**", async (route) => {
    const daily = route.request().url().endsWith("1440");
    if (!daily) await pending;
    await route.fulfill({ json: history(daily ? 1440 : 60) });
  });
  await page.goto("./");
  await expect(page.locator(".history")).toContainText("180 candele");
  const combo = page.getByLabel("Tutti gli intervalli");
  const requested = page.waitForRequest(/interval=60$/);
  await combo.selectOption("1h");
  const slow = await requested;
  const aborted = page.waitForEvent("requestfailed", {
    predicate: (r) => r === slow,
  });
  await combo.selectOption("1M");
  await aborted;
  release();
  await expect(page.locator(".history")).toContainText("Mese parziale");
  await expect(page.locator(".history")).toContainText("6 candele");
  await expect(page.locator(".history")).toContainText("720 giorni");
  await expect(page.locator("h1")).toContainText("1M");
});

test("WebSocket si riconnette e risincronizza senza duplicare la candela", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(today + 15000));
  let requests = 0,
    sockets = 0;
  await page.route("https://api.kraken.com/**", (route) => {
    requests++;
    return route.fulfill({ json: history() });
  });
  await page.routeWebSocket("wss://ws.kraken.com/v2", (ws) => {
    ws.onMessage(() => {
      sockets++;
      ws.send(JSON.stringify({ method: "subscribe", success: true }));
      ws.send(update(1440, sockets === 1 ? 66100 : 67100));
      if (sockets === 1) ws.close();
    });
  });
  await page.goto("./");
  await expect(page.locator("h1")).toContainText("66.100");
  await expect(page.getByRole("status")).toHaveText("Riconnessione");
  await expect(page.locator("h1")).toContainText("67.100", { timeout: 20000 });
  await expect(page.getByRole("status")).toHaveText("Live");
  await expect.poll(() => requests).toBeGreaterThanOrEqual(2);
  await expect(page.locator(".history")).toContainText("180 candele");
});
