import { expect, test } from "@playwright/test";
import { fixture } from "./provider";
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
  test(`shell ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await fixture(page);
    await page.goto("./");
    await expect(page.getByRole("figure")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Grafico" })).toBeFocused();
    for (const name of ["Grafico", "Portafoglio", "Impostazioni"]) {
      await page.getByRole("link", { name, exact: true }).click();
      await page.reload();
      await expect(page.locator("[aria-current]")).toHaveText(name);
      if (name === "Grafico") {
        await expect(page.locator(".history")).toContainText("180 candele");
        await expect(page.getByRole("status")).toHaveText("Live");
        await expect(page.locator("h1")).toContainText("67.000,00");
        await expect(page.locator(".canvas canvas").first()).toBeVisible();
        await expect(page.locator("figcaption a")).toHaveAttribute(
          "href",
          "https://www.tradingview.com/",
        );
      }
      if (name !== "Grafico")
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      if (process.env.SCREENSHOTS && [390, 1024, 1440].includes(width)) {
        // Apporre la dicitura alla cattura senza introdurre una modalità demo nell'app.
        await page.addStyleTag({
          content:
            '.brand::after{content:"TEST · DATI SIMULATI";font: bold 10px system-ui;color:#ffd88c;letter-spacing:0}',
        });
        await page.mouse.move(0, 0);
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        );
        await page.screenshot({
          path: `docs/screenshots/market/${width}-${name}.png`,
        });
      }
    }
    await page.getByRole("link", { name: "Grafico" }).click();
    await page.locator("summary").click();
    await expect(page.locator(".strip")).toBeHidden();
  });
}
