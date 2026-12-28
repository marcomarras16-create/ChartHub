import { test, expect, type Page } from "@playwright/test";
import { fixture } from "./provider";
import { dragDrawing } from "./gestures";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const layer = (page: Page) => page.locator(".draw-layer");
const rect = async (page: Page) => (await layer(page).boundingBox())!;
const trend = (page: Page) =>
  layer(page).locator("[data-kind=trend] line").first();
async function projection(page: Page) {
  return trend(page).evaluate((el) => {
    const pane = el.closest("svg")!.getBoundingClientRect();
    const at = (k: string) => Number(el.getAttribute(k));
    return {
      x: at("x1") / pane.width,
      width: (at("x2") - at("x1")) / pane.width,
      height: (at("y1") - at("y2")) / (pane.height - 1),
    };
  });
}
async function axis(page: Page, touch: boolean, from: number, to: number) {
  await layer(page).scrollIntoViewIfNeeded();
  const box = await rect(page);
  const x = box.x + box.width + 30;
  const point = (fraction: number) => ({ x, y: box.y + box.height * fraction });
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [point(from)],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [point(to)],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await cdp.detach();
  } else {
    await page.mouse.move(x, point(from).y);
    await page.mouse.down();
    await page.mouse.move(x, point(to).y, { steps: 6 });
    await page.mouse.up();
  }
}
async function capture(page: Page, width: number, mode: string) {
  if (!process.env.GESTURE_SCREENSHOTS) return;
  await page.addStyleTag({
    content:
      '.chart figcaption::before{content:"TEST · DATI SIMULATI";margin-right:auto;font:bold 10px system-ui;color:var(--orange)}',
  });
  await page.screenshot({
    path: "docs/screenshots/gestures/" + width + "-" + mode + ".png",
  });
}
test.use({ hasTouch: true, locale: "it-IT" });
for (const [width, height] of [
  [390, 844],
  [1024, 768],
  [1440, 900],
] as const) {
  const touch = width !== 1440;
  test(
    "asse prezzi, reset e schermo intero con ancore conservate " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await fixture(page);
      if (width === 1024)
        await page.addInitScript(() => {
          Element.prototype.requestFullscreen = async () => {
            throw new DOMException(
              "Fullscreen non consentito",
              "NotAllowedError",
            );
          };
        });
      else if (touch)
        await page.addInitScript(() =>
          Object.defineProperty(document, "fullscreenEnabled", {
            value: false,
          }),
        );
      await page.goto("./");
      await expect(page.locator(".history")).toContainText("180 candele");
      await button(page, "Trend").click();
      await dragDrawing(page, 0.35, 0.64, 0.65, 0.36, touch);
      const span = async () => (await projection(page)).height;
      for (const log of [false, true]) {
        if (log) await button(page, "Scala log").click();
        await button(page, "Reset").click();
        await expect.poll(span).toBeGreaterThan(0.2);
        const initial = await span();
        await axis(page, touch, 0.65, 0.36);
        await expect.poll(span).toBeGreaterThan(initial * 1.25);
        await axis(page, touch, 0.35, 0.8);
        await expect.poll(span).toBeLessThan(initial * 0.9);
        await button(page, "Reset").click();
        await expect.poll(span).toBeCloseTo(initial, 2);
      }
      await axis(page, touch, 0.6, 0.35);
      await expect.poll(span).toBeGreaterThan(0.35);
      const box = await rect(page);
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.42);
      await page.mouse.wheel(0, -300);
      await expect
        .poll(async () => (await projection(page)).width)
        .toBeGreaterThan(0.31);
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width * 0.61,
        box.y + box.height * 0.42,
        { steps: 8 },
      );
      await page.mouse.up();
      const original = await projection(page);
      await button(page, "Schermo intero").click();
      const exit = button(page, "Esci da schermo intero");
      await expect(exit).toBeInViewport();
      await expect(page.getByRole("navigation")).toBeHidden();
      await expect(page.locator(".strip")).toBeHidden();
      await expect
        .poll(async () => (await rect(page)).height)
        .toBeGreaterThan(box.height);
      await expect
        .poll(() => page.evaluate(() => !!document.fullscreenElement))
        .toBe(!touch);
      const check = async () => {
        await expect(button(page, "Scala log")).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        for (const key of ["x", "width", "height"] as const)
          await expect
            .poll(async () => (await projection(page))[key])
            .toBeCloseTo(original[key], 2);
      };
      await check();
      await capture(page, width, "Immersivo");
      if (touch) {
        await page.setViewportSize({ width: height, height: width });
        for (const item of [
          exit,
          button(page, "Trend"),
          button(page, "1D"),
          page.locator("figcaption a"),
        ])
          await expect(item).toBeInViewport({ ratio: 0.98 });
        await check();
        await page.setViewportSize({ width, height });
      }
      await exit.click();
      await expect(page.getByRole("navigation")).toBeVisible();
      await expect(page.locator(".strip")).toBeVisible();
      await check();
      await button(page, "Schermo intero").click();
      await button(page, "4h").click();
      await expect(exit).toBeVisible();
      await expect(button(page, "4h")).toHaveAttribute("aria-pressed", "true");
      await exit.click();
    },
  );

  test(
    "mirino temporaneo segue il dito, mostra entrambi gli assi e sparisce " +
      width,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await fixture(page);
      await page.goto("./");
      await expect(page.locator(".history")).toContainText("180 candele");
      const box = await rect(page);
      const legend = page.locator(".ohlc span").first();
      const original = await legend.innerText();
      // Controlla il testo effettivamente disegnato sui canvas dei due assi.
      const labels = await page.evaluateHandle(() => {
        const values: string[] = [];
        const proto = CanvasRenderingContext2D.prototype;
        const paint = proto.fillText;
        proto.fillText = function (...args) {
          values.push(args[0]);
          paint.apply(this, args);
        };
        return values;
      });
      const cdp = await page.context().newCDPSession(page);
      const point = (x: number, y: number) => ({
        x: box.x + box.width * x,
        y: box.y + box.height * y,
      });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [point(0.32, 0.33)],
      });
      await expect(legend).not.toHaveText(original);
      const first = await legend.innerText();
      await expect
        .poll(() => labels.evaluate((a) => a.some((s) => s.includes(":"))))
        .toBe(true);
      await labels.evaluate((a) => a.splice(0));
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [point(0.61, 0.55)],
      });
      await expect(legend).not.toHaveText(first);
      await expect
        .poll(() => labels.evaluate((a) => a.join("|")))
        .toMatch(/\d{2}\.\d{3},\d{2}/);
      await expect
        .poll(() => labels.evaluate((a) => a.join("|")))
        .toContain(await legend.innerText());
      await capture(page, width, "Mirino");
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await expect(legend).toHaveText(original);
      // Se il sistema interrompe il gesto il mirino deve funzionare già
      // alla prima pressione successiva, anche senza muovere il dito.
      if (width === 390) {
        for (const type of ["touchCancel", "touchEnd"] as const) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [point(0.32, 0.33)],
          });
          await expect(legend).toHaveText(first);
          await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [] });
          await expect(legend).toHaveText(original);
        }
      }
      await expect(layer(page).locator("[data-id]")).toHaveCount(0);
      await expect(button(page, "Annulla modifica")).toBeDisabled();
    },
  );
}
