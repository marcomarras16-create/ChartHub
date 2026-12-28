import { expect, test, type Page } from "@playwright/test";
import { fixture, today } from "./provider";

const day = 86400000;
const csv = (from: number, through: number, skip?: number) => {
  const lines = [];
  for (let t = from; t <= through; t += day) {
    if (t === skip) continue;
    const i = (t - from) / day;
    const price = (n: number) =>
      Math.round(
        51000 + 3 * n + 3200 * Math.sin(n / 98) + 1150 * Math.sin(n / 19),
      );
    const a = price(i),
      c = price(i + 1);
    lines.push(
      [
        t / 1000,
        a,
        Math.max(a, c) + 500,
        Math.min(a, c) - 380,
        c,
        15 + (i % 29),
        3,
      ].join(","),
    );
  }
  return lines.join("\r\n");
};
const upload = (page: Page, text: string, name = "XBTUSD_1440.csv") =>
  page
    .getByLabel("CSV Kraken")
    .setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const go = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).click();
async function capture(page: Page, name: string) {
  if (!process.env.HISTORY_SCREENSHOTS) return;
  await page.addStyleTag({
    content:
      '.brand::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:var(--orange);letter-spacing:0}',
  });
  await page.mouse.move(0, 0);
  if (name.includes("Archivio"))
    await page
      .getByText(/Anteprima ·/)
      .evaluate((e) => e.scrollIntoView({ block: "center" }));
  else
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelector("main")?.scrollTo(0, 0);
    });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.screenshot({
    path: "docs/screenshots/history/" + name + ".png",
    fullPage: true,
  });
}

test.use({ hasTouch: true });
test("CSV Kraken senza feed, import atomico, lacune, mesi, rimozione e riapertura offline", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(today));
  await page.goto("./#impostazioni");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  const from = Date.UTC(2020, 0, 1);
  const through = Date.UTC(2023, 11, 31);
  const text = csv(from, through, Date.UTC(2020, 1, 29));
  await upload(page, text, "XBTEUR_1440.csv");
  await expect(page.getByRole("alert")).toContainText("XBTUSD_1440");
  await upload(page, text + "\n" + text.split("\r")[0]);
  await expect(page.getByText(/Anteprima · 1460 giorni/)).toContainText(
    "Duplicati: 1",
  );
  await capture(page, "390-Archivio");
  await button(page, "Unisci storico").click();
  await expect(page.getByText(/^1460 giorni/)).toContainText(
    "Giorni mancanti: 1",
  );
  await upload(page, text + "\nnon valido");
  await expect(page.getByRole("alert")).toContainText("Riga 1461");
  await go(page, "Grafico");
  await page.reload();
  const info = page.locator(".history");
  await expect(info).toContainText("1095 candele");
  await button(page, "Carica precedenti").click();
  await expect(info).toContainText("1460 candele");
  await expect(info).toContainText("Giorni mancanti: 1");
  await expect(page.locator("h1")).toHaveText("BTC/USD");
  await expect(page.getByRole("status")).toHaveText("Offline");
  await expect(info).toContainText("non live");
  await page.getByLabel("Tutti gli intervalli").selectOption("1M");
  await button(page, "Carica precedenti").click();
  await expect(info).toContainText("47 candele");
  await expect(info).toContainText("Mesi incompleti esclusi: 1");
  await expect(info).not.toContainText("parziale");
  await go(page, "Impostazioni");
  await upload(page, csv(from, through));
  await button(page, "Unisci storico").click();
  await expect(page.getByText(/^1461 giorni/)).toContainText(
    "Giorni mancanti: 0",
  );
  await button(page, "Rimuovi storico").click();
  await button(page, "Conferma rimozione").click();
  await expect(page.getByText("Nessun CSV importato.")).toBeVisible();
  await go(page, "Grafico");
  await expect(page.locator(".empty")).toContainText("Nessun dato in cache");
});

test("CSV e stream sovrapposti, pan stabile, volume e cambio timeframe", async ({
  page,
}) => {
  await fixture(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("./#impostazioni");
  const from = Date.UTC(2014, 0, 1);
  await upload(page, csv(from, today - day));
  await button(page, "Unisci storico").click();
  await expect(page.getByText(/^\d+ giorni · 2014/)).toBeVisible();
  await go(page, "Grafico");
  const info = page.locator(".history");
  await expect(info).toContainText("CSV locale + Kraken");
  await expect(page.getByRole("status")).toHaveText("Live");
  await expect(page.locator("h1")).toContainText("67.000");
  await button(page, "Volume").click();
  await expect(page.locator(".ohlc")).toContainText("120 BTC");
  const box = (await page.locator(".canvas").boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 200, y, { steps: 10 });
  await page.mouse.up();
  await page.mouse.move(x, y);
  const legend = page.locator(".ohlc span").first();
  const before = await legend.innerText();
  await button(page, "Carica precedenti").click();
  await expect(info).toContainText("2019");
  await page.mouse.move(x, y);
  await expect(legend).toHaveText(before);
  await capture(page, "1024-Storico");
  await button(page, "Carica precedenti").click();
  await expect(info).toContainText("2016");
  await button(page, "Carica precedenti").click();
  await expect(info).toContainText((today - from) / day + 1 + " candele");
  await expect(info).not.toContainText("mancanti");
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "Reset").click();
  await capture(page, "390-Storico");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByLabel("Tutti gli intervalli").selectOption("1h");
  await expect(info).toContainText("180 candele");
  await expect(info).not.toContainText("CSV");
  await page.setViewportSize({ width: 1440, height: 900 });
  await button(page, "1M").click();
  await expect(info).toContainText("Mese parziale");
  await expect(info).toContainText("27 candele");
  for (const year of [2019, 2016, 2014]) {
    await button(page, "Carica precedenti").click();
    await expect(info).toContainText(String(year));
  }
  await expect(info).toContainText("123 candele");
  await button(page, "Reset").click();
  await capture(page, "1440-Mesi");
});

test("una transazione interrotta non lascia anni scritti a metà", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(today));
  await page.goto("./#impostazioni");
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  const from = Date.UTC(2019, 0, 1);
  await upload(page, csv(from, from));
  await button(page, "Unisci storico").click();
  await expect(page.getByText(/^1 giorno ·/)).toBeVisible();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const req = put.apply(this, args);
      if (this.name === "daily" && args[1] === "2021") this.transaction.abort();
      return req;
    };
  });
  await upload(page, csv(from, Date.UTC(2022, 0, 1)));
  await button(page, "Unisci storico").click();
  await expect(page.getByRole("alert")).toContainText(
    "Operazione non riuscita",
  );
  await page.reload();
  await expect(page.getByText(/^1 giorno ·/)).toBeVisible();
  expect(errors).toEqual([]);
});
