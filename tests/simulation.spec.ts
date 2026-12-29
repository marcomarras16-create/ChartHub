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
  // Il test del simulatore sostituisce la quotazione solo dopo il completamento
  // della ricerca. Le risposte tardive sono coperte da references.spec.ts.
  await expect(button(page, "Salva saldo")).toBeEnabled();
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
  await expect(sim.locator("strong")).toHaveText("$60.205,35");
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
    const lines = page.locator(".average-lines line");
    await expect(lines).toHaveCount(2);
    await expect(lines.first()).toHaveAttribute(
      "aria-label",
      "PMC eq. $68.100,00",
    );
    await expect(lines.last()).toHaveAttribute(
      "aria-label",
      "Simulato $60.576,76",
    );
    await expect(lines.first()).toHaveAttribute("stroke", "#ffab24");
    await expect(lines.last()).toHaveAttribute("stroke", "#00edc5");
    for (const line of await lines.all())
      await expect(line).toHaveAttribute("stroke-dasharray", "7 7");
    await expect(page.getByRole("status")).toHaveText("Live");
    await capture(page, "Grafico");
    if (width === 390) {
      const logo = page.locator(".canvas a").first();
      await expect(logo).toBeVisible();
      const bounds = (await logo.boundingBox())!;
      const label = (await page
        .locator(".average-lines rect")
        .last()
        .boundingBox())!;
      expect(label.x).toBeGreaterThan(bounds.x + bounds.width);
    }
    await page.getByRole("link", { name: "Portafoglio" }).tap();
    await expect(panel(page).locator("strong")).toHaveText("$60.576,76");
    await button(page, "Azzera").tap();
    await expect(panel(page).locator("strong")).toHaveText("—");
    await page.getByRole("link", { name: "Grafico" }).tap();
    await expect(lines).toHaveCount(1);
    await expect(lines.first()).toHaveAttribute("stroke", "#ffab24");
  });
}
test("interruttori indipendenti e persistenti, vendita parziale, cambio scala e reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await opening(page);
  await button(page, "Vendita").click();
  const d = form(page);
  await d.getByLabel("Data e ora").fill("2024-03-10T01:00");
  await d.getByLabel("Quantità").fill("100");
  await d.getByLabel("Prezzo per quota").fill("10");
  await d.getByLabel("Riferimento BTC").fill("65000");
  await submit(page, "Registra vendita");
  const saved = await snapshot(page);
  await simulate(page);
  await button(page, "Mostra sul grafico").click();
  const current = page.locator('.average-lines line[stroke="#ffab24"]'),
    simulated = page.locator('.average-lines line[stroke="#00edc5"]'),
    sell = page.locator("[data-trade] text");
  await expect(sell).toHaveText("SELL");
  await expect(current).toHaveAttribute("aria-label", "PMC eq. $68.100,00");
  await expect(simulated).toHaveCount(1);
  await button(page, "Scala log").click();
  await button(page, "Volume").click();
  await expect(page.locator(".average-lines line")).toHaveCount(2);
  const go = (name: string) =>
    page.getByRole("link", { name, exact: true }).tap();
  async function toggle(name: string) {
    await go("Impostazioni");
    await page.getByRole("switch", { name }).tap();
    if (name === "Marcatori") await capture(page, "Impostazioni");
    await go("Grafico");
  }
  await toggle("PMC attuale");
  await expect(simulated).toHaveCount(1);
  await expect(current).toHaveCount(0);
  await expect(sell).toHaveText("SELL");
  await toggle("Marcatori");
  await expect(simulated).toHaveCount(1);
  await expect(sell).toHaveCount(0);
  await button(page, "Dal grafico").tap();
  await expect(page.locator(".trade-picker")).toBeVisible();
  await toggle("PMC simulato");
  await expect(page.getByRole("status")).toHaveText("Live");
  await expect(page.locator(".average-lines")).toHaveCount(0);
  await go("Portafoglio");
  await button(page, "Mostra sul grafico").tap();
  await expect(simulated).toHaveCount(1);
  await expect(current).toHaveCount(0);
  await expect(sell).toHaveCount(0);
  await toggle("PMC attuale");
  await expect(page.locator(".average-lines line")).toHaveCount(2);
  await page.reload();
  await expect(current).toHaveCount(1);
  await expect(simulated).toHaveCount(0);
  await expect(sell).toHaveCount(0);
  expect(await snapshot(page)).toEqual(saved);
});
test("un punto dal grafico richiede verifica per il PMC e a prezzi uguali mantiene leggibili le etichette", async ({
  page,
}) => {
  await createEtp(page);
  await page.getByRole("link", { name: "Grafico" }).click();
  await button(page, "Dal grafico").click();
  await page.locator(".trade-picker").tap();
  await button(page, "Usa punto selezionato").click();
  const d = form(page);
  await d.getByLabel("Quantità").fill("1");
  await d.getByLabel("Prezzo per quota").fill("10");
  await d.getByLabel("Cambio USD").fill("1.1");
  await submit(page, "Registra acquisto");
  await page.getByRole("link", { name: "Portafoglio" }).click();
  await expect(panel(page)).toContainText("richiede conferma");
  await page.locator("li .trade-row").first().click();
  await d.getByLabel("Ho verificato").check();
  await submit(page, "Conferma modifiche");
  await simulate(page);
  await panel(page).getByLabel("Importo").fill("0");
  await button(page, "Mostra sul grafico").click();
  const labels = page.locator(".average-lines rect");
  await expect(labels).toHaveCount(2);
  const first = (await labels.first().boundingBox())!;
  const second = (await labels.last().boundingBox())!;
  expect(first.y + first.height).toBeLessThan(second.y);
});
