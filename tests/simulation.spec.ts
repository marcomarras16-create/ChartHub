import { test, expect, type Page } from "@playwright/test";
import { fixture } from "./provider";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const panel = (page: Page) => page.locator(".simulator");
const form = (page: Page) => page.getByRole("dialog");
async function submit(page: Page, name: string) {
  await button(page, name).click();
  await expect(form(page)).toHaveCount(0);
}
async function createEtp(page: Page) {
  await button(page, "Nuovo ETP").click();
  await form(page).getByLabel("Nome ETP").fill("ETP Bitcoin");
  await submit(page, "Salva ETP");
}
async function opening(page: Page, ref = "68100", fx = "1,12") {
  await createEtp(page);
  await button(page, "Saldo iniziale").click();
  const d = form(page);
  await d.getByLabel("Data e ora").fill("2024-03-01T01:00");
  await d.getByLabel("Quantità").fill("1000");
  await d.getByLabel("Costo attribuito").fill("9400");
  await d.getByLabel("Riferimento BTC").fill(ref);
  await d.getByLabel("Cambio USD").fill(fx);
  await submit(page, "Salva saldo");
}
async function simulate(page: Page) {
  await panel(page).getByLabel("Importo").fill("3000");
  await panel(page).getByLabel("BTC obiettivo").fill("45000");
}
async function snapshot(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("charthub-ledger");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const result = db
      .transaction("portfolio")
      .objectStore("portfolio")
      .get("local");
    return new Promise((resolve, reject) => {
      result.onsuccess = () => {
        db.close();
        resolve(result.result);
      };
      result.onerror = () => reject(result.error);
    });
  });
}
test.use({ hasTouch: true, locale: "it-IT" });
test.beforeEach(async ({ page }) => {
  await fixture(page);
  await page.goto("./#portafoglio");
});
test("caso di accettazione, cambio futuro, costi e azzeramento senza scritture nel ledger", async ({
  page,
}) => {
  await opening(page);
  const saved = await snapshot(page);
  await expect(page.locator(".values .pmc")).toHaveText("€9,40");
  await expect(page.locator(".proxy-value")).toContainText("$68.100,00");
  await simulate(page);
  const sim = panel(page);
  await expect(sim.locator(".sim-numbers")).toHaveText("$60.576,76−11,05%");
  expect(await snapshot(page)).toEqual(saved);
  await sim.getByLabel("Cambio USD").fill("1,2");
  await sim.getByLabel("Commissione").fill("10");
  await expect(sim.locator("strong")).not.toHaveText("$60.576,76");
  await sim.getByLabel("Importo").fill("-3");
  await expect(sim.locator(".sim-warning")).toBeVisible();
  await expect(button(page, "Mostra sul grafico")).toBeDisabled();
  await button(page, "Azzera").click();
  for (const field of await sim.locator("input").all())
    await expect(field).toHaveValue("");
  await expect(sim.locator("strong")).toHaveText("—");
  expect(await snapshot(page)).toEqual(saved);
});
test("storico incompleto, cambio costante esplicito, primo acquisto e isolamento per strumento", async ({
  page,
}) => {
  await opening(page, "", "");
  await simulate(page);
  const sim = panel(page);
  await expect(sim).toContainText("manca il prezzo BTC/USD");
  await expect(button(page, "Mostra sul grafico")).toBeDisabled();
  await page.locator("li .trade-row").first().click();
  await form(page).getByLabel("Riferimento BTC").fill("68100");
  await submit(page, "Conferma modifiche");
  await expect(sim).toContainText("manca il cambio");
  await sim.getByRole("checkbox").check();
  await expect(sim.locator("strong")).toHaveText("$60.576,76");
  await expect(page.locator(".proxy-value")).toContainText("Incompleto");
  await button(page, "BTC diretto").click();
  await expect(sim.getByLabel("Importo")).toHaveValue("");
  await simulate(page);
  await expect(sim).toContainText("Posizione vuota");
  await expect(sim.locator(".sim-numbers")).toHaveText("$45.000,00");
  await page.reload();
  await expect(sim.getByLabel("Importo")).toHaveValue("");
  await expect(page.locator(".proxy-value")).toContainText("Incompleto");
});
async function capture(page: Page, name: string) {
  const width = page.viewportSize()!.width;
  if (!process.env.SIM_SCREENSHOTS || ![390, 1024, 1440].includes(width))
    return;
  await page.addStyleTag({
    content:
      '.brand::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:#ffd88c;letter-spacing:0}',
  });
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "docs/screenshots/simulation/" + width + "-" + name + ".png",
  });
}
for (const [width, height] of [
  [390, 844],
  [430, 932],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1180, 820],
  [820, 1180],
  [1440, 900],
] as const) {
  test("layout e comandi touch " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await opening(page);
    await simulate(page);
    await expect(panel(page).locator("strong")).toHaveText("$60.576,76");
    const position = (await page.locator(".position").boundingBox())!;
    const sim = (await panel(page).boundingBox())!;
    if (width >= 741)
      expect(sim.x).toBeGreaterThan(position.x + position.width);
    else expect(sim.y).toBeGreaterThan(position.y + position.height);
    await panel(page).evaluate((el) => el.scrollIntoView({ block: "nearest" }));
    expect(
      await page.evaluate(
        () =>
          document.querySelector("main")!.scrollWidth -
          document.querySelector("main")!.clientWidth,
      ),
    ).toBe(0);
    await panel(page).getByLabel("BTC obiettivo").blur();
    await capture(page, "Simula");
    const show = button(page, "Mostra sul grafico");
    await show.scrollIntoViewIfNeeded();
    await expect(show).toBeInViewport({ ratio: 0.98 });
    await show.tap();
    await expect(page.getByRole("figure")).toBeVisible();
    await page.getByRole("link", { name: "Portafoglio" }).tap();
    await expect(panel(page).locator("strong")).toHaveText("$60.576,76");
    await button(page, "Azzera").tap();
    await expect(panel(page).locator("strong")).toHaveText("—");
  });
}
