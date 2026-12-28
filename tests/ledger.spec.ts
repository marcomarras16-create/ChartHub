import { expect, test, type Page, type Locator } from "@playwright/test";
import { fixture } from "./provider";
const button = (page: Page | Locator, name: string) =>
  page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
async function save(page: Page, name: string) {
  await button(dialog(page), name).click();
  await expect(dialog(page)).toHaveCount(0);
}
async function create(page: Page) {
  await button(page, "Nuovo ETP").click();
  await page.getByLabel("Nome ETP").fill("ETP Bitcoin");
  await page.getByLabel("ISIN o ticker").fill("TEST");
  await save(page, "Salva ETP");
}
async function trade(
  page: Page,
  side: "Acquisto" | "Vendita",
  q: string,
  p: string,
  day: string,
  ref: string,
) {
  await button(page, side).click();
  const form = dialog(page);
  await form.getByLabel("Data e ora").fill("2024-03-" + day + "T01:00");
  await form.getByLabel("Quantità").fill(q);
  await form.getByLabel("Prezzo per quota").fill(p);
  await form.getByLabel("Commissioni").fill("1");
  if (!ref)
    await expect(button(form, "Registra " + side.toLowerCase())).toBeEnabled();
  await form.getByLabel("Riferimento BTC").fill(ref);
  await save(page, "Registra " + side.toLowerCase());
}
async function example(page: Page) {
  await create(page);
  await trade(page, "Acquisto", "10", "6,00", "01", "63000");
  await trade(page, "Acquisto", "10", "7", "06", "62000");
  await trade(page, "Vendita", "5", "8", "13", "65000");
  await expect(page.locator(".values")).toContainText("Valore posizione—");
  await button(page, "Inserisci prezzo").click();
  await page.getByLabel("Prezzo unitario").fill("8");
  await save(page, "Salva prezzo");
}
test.use({ hasTouch: true });
test.beforeEach(async ({ page }) => {
  await fixture(page);
  await page.goto("./#portafoglio");
});
test("ETP, commissioni, filtri, modifica e cancellazione con replay e reload", async ({
  page,
}) => {
  await example(page);
  await page.reload();
  const values = page.locator(".values");
  await expect(values.locator("strong")).toHaveText([
    "€120,00",
    "+€21,00",
    "€99,00",
    "€6,60",
    "15",
    "+€6,00",
  ]);
  await expect(values).toContainText("+21,21%");
  await expect(page.locator(".quote")).toContainText("Quotazione manuale");
  await button(page, "Acquisti").click();
  const rows = page.locator("li .trade-row");
  await expect(rows).toHaveCount(2);
  await button(page, "Prima le meno recenti").click();
  await expect(rows.first()).toContainText("€6,00");
  await rows.first().click();
  await page.getByLabel("Quantità").fill("11");
  await page.getByLabel("Nota facoltativa").fill("<b>test</b>");
  await save(page, "Conferma modifiche");
  await expect(rows.first()).toContainText("<b>test</b>");
  await expect(values).toContainText("Capitale residuo€105,14");
  await rows.first().click();
  await button(page, "Elimina").click();
  await save(page, "Conferma eliminazione");
  await expect(rows).toHaveCount(1);
  await rows.first().click();
  await button(page, "Elimina").click();
  await button(page, "Conferma eliminazione").click();
  await expect(page.getByRole("alert")).toContainText("disponibilità");
  await button(page, "Chiudi").click();
  await button(page, "Vendite").click();
  await expect(rows).toHaveCount(1);
  await button(page, "BTC diretto").click();
  await expect(rows).toHaveCount(0);
  await expect(values).toContainText("Capitale residuo$0,00");
  await button(page, "ETP Bitcoin").click();
  await expect(rows).toHaveCount(2);
  await button(page, "Aggiorna").click();
  await button(page, "Elimina").click();
  await save(page, "Conferma eliminazione");
  await expect(values).toContainText("Valore posizione—");
});
test("saldo iniziale BTC e doppio invio, blocco delle vendite eccessive", async ({
  page,
}) => {
  await page.evaluate(() =>
    Object.defineProperty(crypto, "randomUUID", { value: undefined }),
  );
  await button(page, "Saldo iniziale").click();
  await page.getByLabel("Quantità").fill("0,01");
  await page.getByLabel("Costo attribuito").fill("500");
  await dialog(page)
    .locator("form")
    .evaluate((form: HTMLFormElement) => {
      form.requestSubmit();
      form.requestSubmit();
    });
  await expect(page.locator("li .trade-row")).toHaveCount(1);
  await expect(page.locator(".values")).toContainText(
    "PMC effettivo$50.000,00",
  );
  await expect(page.locator(".values")).toContainText(
    "Valore posizione$670,00",
  );
  await button(page, "Vendita").click();
  await page.getByLabel("Quantità").fill("0.01000001");
  await page.getByLabel("Prezzo per BTC").fill("65000");
  await button(page, "Registra vendita").click();
  await expect(page.getByRole("alert")).toContainText("disponibilità");
  await page.getByLabel("Quantità").fill("0.01");
  await save(page, "Registra vendita");
  await expect(page.locator(".values")).toContainText("P/L realizzato+$150,00");
  await expect(page.locator(".values")).toContainText("PMC effettivo—");
});
async function visibleControl(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 0.98 });
  expect(
    await control.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2),
      );
    }),
  ).toBe(true);
}
async function capture(page: Page, name: string) {
  const width = page.viewportSize()!.width;
  if (
    (!process.env.LEDGER_SCREENSHOTS && !process.env.SCREENSHOTS) ||
    ![390, 1024, 1440].includes(width)
  )
    return;
  await page.addStyleTag({
    content:
      '.brand::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:#ffd88c;letter-spacing:0}',
  });
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "docs/screenshots/ledger/" + width + "-" + name + ".png",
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
  test("controlli touch e tastiera ridotta " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    if ([390, 1024, 1440].includes(width)) await example(page);
    else await create(page);
    await expect(page.locator(".position")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await capture(page, "Portafoglio");
    await button(page, "Acquisto").scrollIntoViewIfNeeded();
    await visibleControl(button(page, "Acquisto"));
    await button(page, "Acquisto").tap();
    const form = dialog(page);
    await form.getByLabel("Quantità").fill("3");
    await form.getByLabel("Prezzo per quota").fill("6,45");
    await form.getByLabel("Riferimento BTC").fill("65000");
    await form.getByLabel("Commissioni").fill("1");
    await capture(page, "Operazione");
    await form.getByLabel("Nota facoltativa").fill("Test");
    await page.setViewportSize({ width, height: Math.max(300, height - 340) });
    await form
      .locator(".ledger-fields")
      .evaluate((el) => (el.scrollTop = el.scrollHeight));
    await visibleControl(button(form, "Vendita"));
    await button(form, "Vendita").tap();
    await visibleControl(button(form, "Registra vendita"));
    await button(form, "Acquisto").tap();
    await visibleControl(button(form, "Registra acquisto"));
    await button(form, "Registra acquisto").tap();
    await expect(form).toHaveCount(0);
    await page.setViewportSize({ width, height });
    await expect(page.locator("li").first()).toContainText("Test");
    await expect(page.getByRole("navigation")).toBeVisible();
  });
}
for (const [width, height] of [
  [390, 844],
  [1024, 768],
  [1440, 900],
] as const) {
  test("grafico, selezione prezzo e marcatori " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await example(page);
    await page.getByRole("link", { name: "Grafico" }).click();
    const markers = page.locator("[data-trade]");
    await expect(markers).toHaveCount(3);
    await expect(markers.locator("text")).toHaveText(["BUY", "BUY", "SELL"]);
    const id = await markers.last().getAttribute("data-trade");
    await expect(page.locator(".metrics")).toContainText("€120,00");
    await capture(page, "Grafico");
    if (width === 390) await visibleControl(button(page, "Vendita"));
    await button(page, "Dal grafico").scrollIntoViewIfNeeded();
    await visibleControl(button(page, "Dal grafico"));
    await visibleControl(button(page, "Vendita"));
    await button(page, "Dal grafico").tap();
    const picker = page.locator(".trade-picker");
    const r = (await picker.boundingBox())!;
    await picker.tap({
      position: {
        x: Math.round(r.width * 0.68),
        y: Math.round(r.height * 0.45),
      },
    });
    const form = dialog(page);
    await expect(form.locator(".reference").first()).toContainText("Chiusura");
    await expect(form).toContainText("Kraken ·");
    await expect(form.getByLabel("Riferimento BTC")).toHaveValue(
      /^\d+(?:\.\d+)?$/,
    );
    await expect(form.getByLabel("Prezzo per quota")).toHaveValue("");
    await form.getByLabel("Quantità").fill("2");
    await form.getByLabel("Prezzo per quota").fill("7");
    await save(page, "Registra acquisto");
    await expect(markers).toHaveCount(4);
    await page.reload();
    await expect(markers).toHaveCount(4);
    await button(page, "Scala log").click();
    await expect(page.locator('[data-trade="' + id + '"] text')).toHaveText(
      "SELL",
    );
    const sell = page.locator('[data-trade="' + id + '"]');
    await sell.locator("text").tap();
    await expect(button(form, "Vendita")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await form.getByLabel("Riferimento BTC").fill("64500");
    await save(page, "Conferma modifiche");
    await expect(sell).toHaveAttribute("aria-label", /64.500,00/);
    await page.getByRole("link", { name: "Portafoglio" }).click();
    await button(page, "Vendite").click();
    await page.locator("li .trade-row").click();
    await button(form, "Elimina").click();
    await save(page, "Conferma eliminazione");
    await page.getByRole("link", { name: "Grafico" }).click();
    await expect(markers).toHaveCount(3);
    await expect(page.locator('[data-trade="' + id + '"]')).toHaveCount(0);
  });
}
test("due ETP indipendenti, quotazione manuale e modifiche locali senza rete", async ({
  page,
  context,
}) => {
  await example(page);
  await context.setOffline(true);
  await button(page, "Nuovo ETP").click();
  await page.getByLabel("Nome ETP").fill("Secondo ETP");
  await page.getByLabel("Valuta").selectOption("USD");
  await save(page, "Salva ETP");
  await expect(page.locator(".quote")).toContainText("non disponibile");
  await trade(page, "Acquisto", "2", "4.25", "10", "");
  await expect(page.locator(".values")).toContainText("Capitale residuo$9,50");
  await expect(page.locator(".values")).toContainText("Valore posizione—");
  await page
    .getByLabel("Strumento")
    .selectOption({ label: "ETP Bitcoin · TEST · EUR" });
  await expect(page.locator(".values")).toContainText(
    "Valore posizione€120,00",
  );
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator(".values")).toContainText("Capitale residuo$9,50");
  await page.getByRole("link", { name: "Grafico" }).click();
  await expect(page.locator("[data-trade]")).toHaveCount(3);
});
test("conflitto IndexedDB fra schede senza perdita di dati", async ({
  page,
  context,
}) => {
  await button(page, "Saldo iniziale").click();
  await page.getByLabel("Quantità").fill("0.05");
  await page.getByLabel("Costo attribuito").fill("2000");
  const second = await context.newPage();
  await fixture(second);
  await second.goto("./#portafoglio");
  await create(second);
  await button(page, "Salva saldo").click();
  await expect(page.getByRole("alert")).toContainText("altra scheda");
  await page.reload();
  await expect(page.getByLabel("Strumento")).toHaveValue(
    await second.getByLabel("Strumento").inputValue(),
  );
  await button(page, "BTC diretto").click();
  await expect(page.locator("li")).toHaveCount(0);
});
