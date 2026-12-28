import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixture, history } from "./provider";
import { ratesUrl } from "../src/market/exchange";

const csv =
  "date,USD,JPY\n2020-01-02,1.1350,117\n2024-03-15,1.0950,160\n2024-03-18,1.22,162\n";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const form = (page: Page) => page.getByRole("dialog");
const btc = (page: Page) => form(page).getByLabel("Riferimento BTC");
const rate = (page: Page) => form(page).getByLabel("Cambio USD");
const when = (page: Page) => form(page).getByLabel("Data e ora");
const go = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).click();
const recent = "2024-03-18T00:59:49";
const close = String(history(1).result.XXBTZUSD[178]![4]);
async function buy(page: Page, at = recent) {
  await button(page, "Acquisto").click();
  await when(page).fill(at);
  await form(page).getByLabel("Quantità").fill("10");
  await form(page).getByLabel("Prezzo per quota").fill("6");
  await form(page).getByLabel("Commissioni").fill("1");
}
test.use({ hasTouch: true, locale: "it-IT" });
test.beforeEach(async ({ page }) => {
  await fixture(page);
  await page.route(ratesUrl, (r) =>
    r.fulfill({ contentType: "text/csv", body: csv }),
  );
  await page.goto("./#portafoglio");
  await button(page, "Nuovo ETP").click();
  await page.getByLabel("Nome ETP").fill("ETP di prova");
  await button(page, "Salva ETP").click();
  await expect(form(page)).toHaveCount(0);
});

for (const [width, height] of [
  [390, 844],
  [1024, 768],
  [1440, 900],
] as const) {
  test(
    "riferimenti ETP, proxy, marcatore e backup " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await buy(page);
      await expect(btc(page)).toHaveValue(close);
      await expect(rate(page)).toHaveValue("1.22");
      await expect(form(page)).toContainText(
        "1m · chiusura ≈ 2024-03-17 23:59:59 UTC",
      );
      await expect(form(page)).toContainText("BCE · 2024-03-18");
      await expect(form(page).getByLabel("Prezzo per quota")).toHaveValue("6");
      if (process.env.GESTURE_SCREENSHOTS) {
        await page.addStyleTag({
          content:
            '.ledger-head h2::after {content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:var(--orange)}',
        });
        await rate(page).blur();
        await rate(page).evaluate((el) =>
          el.scrollIntoView({ block: "center" }),
        );
        await page.screenshot({
          path: "docs/screenshots/gestures/" + width + "-ETP.png",
        });
      }
      await button(page, "Registra acquisto").click();
      await expect(page.locator(".values .pmc")).toHaveText("€6,10");
      await expect(page.locator(".values")).toContainText("Valore posizione—");
      const formatted =
        "$" +
        Number(close).toLocaleString("it-IT", { minimumFractionDigits: 2 });
      await expect(page.locator(".proxy-value")).toContainText(formatted);
      await go(page, "Grafico");
      await expect(page.locator("[data-trade]")).toHaveAttribute(
        "aria-label",
        "BUY · ETP di prova · " + formatted,
      );
      await expect(page.locator(".average-lines line")).toHaveAttribute(
        "aria-label",
        "PMC eq. " + formatted,
      );
      await go(page, "Impostazioni");
      const file = page.waitForEvent("download");
      await button(page, "Esporta backup").click();
      const path = await (await file).path();
      const backup = JSON.parse(readFileSync(path, "utf8"));
      expect(backup.ledger[0]).toMatchObject({
        referenceType: "kraken",
        btcSource: { period: "1m", edge: "close" },
        fxSource: { provider: "ECB", date: "2024-03-18" },
      });
      expect(backup.quoteSnapshots).toEqual([]);
      await page.getByLabel("File JSON").setInputFiles(path);
      await expect(button(page, "Conferma unione")).toBeEnabled();
    },
  );
}

test("integra solo il cambio mancante offline, annulla e conferma senza sovrascrivere il prezzo manuale", async ({
  page,
  context,
}) => {
  await buy(page, "2024-03-17T15:40");
  await expect(rate(page)).toHaveValue("1.0950");
  await expect(form(page)).toContainText("giornaliero precedente");
  await btc(page).fill("63742.125");
  await rate(page).fill("");
  await button(page, "Registra acquisto").click();
  await expect(page.locator(".proxy-value")).toContainText("Incompleto");
  await page.reload();
  await context.setOffline(true);
  for (const action of ["Annulla", "Conferma modifiche"]) {
    await page.locator("li .trade-row").click();
    await expect(rate(page)).toHaveValue("");
    await button(page, "Completa riferimenti mancanti").click();
    await expect(rate(page)).toHaveValue("1.0950");
    await expect(btc(page)).toHaveValue("63742.125");
    await expect(form(page)).toContainText("BTC/USD manuale");
    await button(page, action).click();
    await expect(form(page)).toHaveCount(0);
  }
  await expect(page.locator(".proxy-value")).toContainText("$63.742,13");
  await page.locator("li .trade-row").click();
  await expect(form(page)).toContainText("BCE · 2024-03-15");
  await expect(btc(page)).toHaveValue("63742.125");
});
test("CSV importato offline, cambio manuale, nessun prezzo odierno per un buco", async ({
  page,
  context,
}) => {
  await go(page, "Impostazioni");
  await context.setOffline(true);
  await page.getByLabel("CSV Kraken").setInputFiles({
    name: "XBTUSD_1440.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [Date.UTC(2020, 0, 2) / 1000, 7000, 7400, 6900, 7200, 10, 5].join(","),
    ),
  });
  await button(page, "Unisci storico").click();
  await expect(page.getByText(/^1 giorno/)).toBeVisible();
  await go(page, "Portafoglio");
  await buy(page, "2020-01-02T18:00");
  await expect(btc(page)).toHaveValue("7200");
  await expect(form(page)).toContainText("CSV locale · 1D");
  await rate(page).fill("1,1");
  await when(page).fill("2020-01-03T18:00");
  await expect(form(page)).toContainText("BTC/USD storico non disponibile");
  await expect(btc(page)).toHaveValue("");
  await expect(rate(page)).toHaveValue("1,1");
  await button(page, "Registra acquisto").click();
  await expect(page.locator(".proxy-value")).toContainText("Incompleto");
  await page.locator("li .trade-row").click();
  await when(page).fill("2020-01-02T09:00");
  await expect(btc(page)).toHaveValue("7000");
  await expect(rate(page)).toHaveValue("1.1");
});
test("modifica durante il recupero e riuso della cache intraday dopo il cambio data", async ({
  page,
  context,
}) => {
  let release!: () => void;
  const wait = new Promise<void>((r) => {
    release = r;
  });
  const first = page.waitForRequest(/interval=1$/);
  await page.route(/interval=1$/, async (route) => {
    await wait;
    await route.fulfill({ json: history(1) });
  });
  await buy(page);
  await first;
  await btc(page).fill("62100");
  await when(page).fill("2024-03-17T15:40");
  release();
  await expect(rate(page)).toHaveValue("1.0950");
  await expect(btc(page)).toHaveValue("62100");
  await button(page, "Annulla").click();
  await buy(page);
  await expect(btc(page)).toHaveValue(close);
  await button(page, "Annulla").click();
  await context.setOffline(true);
  await buy(page);
  await expect(form(page)).toContainText("cache · 1m");
  await expect(btc(page)).toHaveValue(close);
  await expect(rate(page)).toHaveValue("1.22");
});
