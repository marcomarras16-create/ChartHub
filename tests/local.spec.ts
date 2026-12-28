import { test, expect, type Page } from "@playwright/test";
import { fixture } from "./provider";
const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function capture(page: Page, name: string, fullPage = false) {
  if (!process.env.LOCAL_SCREENSHOTS) return;
  await page.mouse.move(0, 0);
  await page.addStyleTag({
    content:
      '.brand::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:var(--orange);letter-spacing:0}',
  });
  await page.screenshot({
    path:
      "docs/screenshots/local/" +
      page.viewportSize()!.width +
      "-" +
      name +
      ".png",
    fullPage,
  });
}
test.use({ hasTouch: true, locale: "it-IT" });
test.beforeEach(async ({ page }) => {
  await fixture(page);
  await page.goto("./#impostazioni");
});
test("tema sistema, scala, visibilità, intervalli e stili persistono e si applicano ai nuovi livelli", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await btn(page, "Sistema").tap();
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      colorScheme,
    );
  }
  await btn(page, "Logaritmica").tap();
  await page.getByRole("switch", { name: "Volume" }).tap();
  await btn(page, "15m").tap();
  await btn(page, "1m").tap();
  await btn(page, "Rosso").tap();
  await btn(page, "3 px").tap();
  await btn(page, "Puntinato").tap();
  await page.getByLabel("Etichetta").check();
  await btn(page, "Salva stile").tap();
  await expect(page.getByText("Stile salvato")).toBeVisible();
  await page.reload();
  await expect(btn(page, "Sistema")).toHaveAttribute("aria-pressed", "true");
  await expect(btn(page, "Rosso")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Grafico" }).tap();
  await expect(btn(page, "1m")).toBeVisible();
  await expect(btn(page, "15m")).toBeHidden();
  await expect(btn(page, "Scala log")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ohlc")).toContainText("Vol");
  await btn(page, "Livello").tap();
  await page.locator(".draw-layer").tap();
  await page.getByLabel("Testo", { exact: true }).fill("Prova");
  await btn(page, "Salva").tap();
  const line = page.locator("[data-kind=level] line").first();
  await expect(line).toHaveAttribute("stroke", "#ff4058");
  await expect(line).toHaveAttribute("stroke-width", "3");
  await expect(line).toHaveAttribute("stroke-dasharray", "1 5");
  await capture(page, "Chiaro");
  await page.getByRole("link", { name: "Impostazioni" }).tap();
  await btn(page, "Blu").tap();
  await btn(page, "Salva stile").tap();
  await expect(page.getByText("Stile salvato")).toBeVisible();
  await page.getByRole("switch", { name: "Disegni" }).tap();
  await page.getByRole("link", { name: "Grafico" }).tap();
  await expect(btn(page, "Mostra disegni")).toBeVisible();
  await btn(page, "Mostra disegni").tap();
  await expect(line).toHaveAttribute("stroke", "#ff4058");
});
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
  test("impostazioni touch " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await expect(btn(page, "Salva stile")).toBeVisible();
    await expect(btn(page, "Importa backup")).toBeVisible();
    for (const theme of ["Scuro", "Chiaro"]) {
      await btn(page, theme).tap();
      expect(
        await page.evaluate(
          () =>
            document.querySelector("main")!.scrollWidth -
            document.querySelector("main")!.clientWidth,
        ),
      ).toBe(0);
      await expect(page.locator(".style-fields")).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)",
      );
      if (
        (theme === "Scuro" && [390, 1024, 1440].includes(width)) ||
        (theme === "Chiaro" && width === 768)
      )
        await capture(page, "Impostazioni", true);
      if (theme === "Chiaro" && width === 390) {
        await page
          .locator(".style-fields")
          .evaluate((el) =>
            el.closest("section")!.scrollIntoView({ block: "start" }),
          );
        await capture(page, "Stile");
      }
    }
    for (const label of ["Esporta backup", "Importa backup", "Salva stile"]) {
      const button = btn(page, label);
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeInViewport({ ratio: 0.98 });
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  });
}
