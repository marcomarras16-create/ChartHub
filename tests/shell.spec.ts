import { expect, test } from "@playwright/test";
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
    await page.goto("./");
    await expect(page.getByRole("figure")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Grafico" })).toBeFocused();
    for (const name of ["Grafico", "Portafoglio", "Impostazioni"]) {
      await page.getByRole("link", { name, exact: true }).click();
      await page.reload();
      await expect(page.locator("[aria-current]")).toHaveText(name);
      await expect(
        page.getByText("Dati dimostrativi", { exact: true }),
      ).toBeVisible();
      if (name !== "Grafico")
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      if (process.env.SCREENSHOTS && [390, 1024, 1440].includes(width))
        await page.screenshot({
          path: `docs/screenshots/${width}-${name}.png`,
        });
    }
    await page.getByRole("link", { name: "Grafico" }).click();
    await page.locator("summary").click();
    await expect(page.locator(".strip")).toBeHidden();
  });
}
