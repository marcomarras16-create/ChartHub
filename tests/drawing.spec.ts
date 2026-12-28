import { editLast, dragDrawing } from "./gestures";
import { expect, test, type Page } from "@playwright/test";
import { fixture } from "./provider";
import type { Book } from "../src/drawing/model";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}
const layer = (page: Page) => page.locator(".draw-layer");
const line = (page: Page, type: string) =>
  layer(page).locator('[data-kind="' + type + '"] line:first-of-type');
async function point(page: Page, x: number, y: number, touch = false) {
  const rect = (await layer(page).boundingBox())!;
  const position = {
    x: Math.round(rect.width * x),
    y: Math.round(rect.height * y),
  };
  if (touch) await layer(page).tap({ position });
  else await layer(page).click({ position });
}
async function save(page: Page) {
  await button(page, "Salva").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
async function level(page: Page, value: string, red = false, touch = false) {
  await button(page, "Livello").click();
  await point(page, 0.33, 0.41, touch);
  await editLast(page, "Livello");
  await page.getByLabel("Prezzo USD").fill(value);
  if (red) await button(page, "Rosso").click();
  await save(page);
}
async function stored(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("charthub-ledger");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return new Promise<Book>((resolve, reject) => {
      const r = db
        .transaction("annotations")
        .objectStore("annotations")
        .get("BTC/USD");
      r.onsuccess = () => {
        db.close();
        resolve(r.result.book);
      };
      r.onerror = () => reject(r.error);
    });
  });
}
test.beforeEach(async ({ page }) => {
  await fixture(page);
  await page.goto("./");
  await expect(page.locator(".history")).toContainText("180 candele");
  await expect(layer(page)).toBeVisible();
});
test("livelli indipendenti, etichette spente, cronologia e riapertura IndexedDB", async ({
  page,
}) => {
  await level(page, "65000");
  await level(page, "80000", true);
  const lines = line(page, "level");
  await expect(lines).toHaveCount(2);
  await expect(lines.first()).toHaveAttribute("stroke", "#00e5a0");
  await expect(lines.last()).toHaveAttribute("stroke", "#ff4058");
  await expect(layer(page).locator(".drawing-tag")).toHaveCount(0);
  const original = await stored(page);
  expect(original.items.map((d) => d.anchors[0]?.priceUsd)).toEqual([
    "65000",
    "80000",
  ]);
  expect(
    original.items.every((d) => d.style.showPrice && !d.style.labelVisible),
  ).toBe(true);
  await button(page, "Elenco disegni").click();
  await page.getByRole("button", { name: /Livello · 65000/ }).click();
  await page.getByLabel("Prezzo USD").fill("65000.25");
  await button(page, "3 px").click();
  await button(page, "Puntinato").click();
  await page.getByLabel("Prezzo sull’asse").uncheck();
  await save(page);
  await expect(lines.first()).toHaveAttribute("stroke-dasharray", "1 5");
  await expect(lines.first()).toHaveAttribute("stroke-width", "3");
  expect((await stored(page)).items[1]).toEqual(original.items[1]);
  await button(page, "Annulla modifica").click();
  await expect(lines.first()).toHaveAttribute("stroke-width", "2");
  await button(page, "Ripristina modifica").click();
  await expect(lines.first()).toHaveAttribute("stroke-width", "3");
  await page.reload();
  await expect(lines).toHaveCount(2);
  expect((await stored(page)).items[0]?.anchors[0]?.priceUsd).toBe("65000.25");
  await button(page, "Elenco disegni").click();
  await button(page, "Nascondi tutti i disegni").click();
  await expect(lines).toHaveCount(0);
  await button(page, "Mostra disegni").click();
  await expect(lines).toHaveCount(2);
});
test("nota letterale, blocco e cancellazione reversibile", async ({ page }) => {
  await button(page, "Nota").click();
  await point(page, 0.6, 0.35);
  const text = "<img src=x onerror=alert(1)>";
  await page.getByLabel("Testo della nota").fill(text);
  await save(page);
  const tag = layer(page).locator(".drawing-tag");
  await expect(tag).toHaveText(text);
  await expect(tag.locator("img")).toHaveCount(0);
  await button(page, "Seleziona disegno").click();
  await tag.click();
  await button(page, "Chiudi").click();
  await button(page, "Blocca").click();
  await expect(button(page, "Elimina")).toBeDisabled();
  await button(page, "Sblocca").click();
  await button(page, "Elimina").click();
  await expect(tag).toHaveCount(0);
  await button(page, "Annulla modifica").click();
  await expect(tag).toHaveText(text);
});
test("ancore UTC dopo zoom, pan, log, reset, resize, cambio intervallo e reload", async ({
  page,
}) => {
  await button(page, "Trend").click();
  await dragDrawing(page, 0.65, 0.56, 0.8, 0.41, false);
  await editLast(page, "Trend");
  await page.getByLabel("Data A UTC").fill("2024-03-05T00:00");
  await page.getByLabel("Data B UTC").fill("2024-03-13T00:00");
  await page.getByLabel("Prezzo A USD").fill("63000");
  await page.getByLabel("Prezzo B USD").fill("66000");
  await save(page);
  const trend = line(page, "trend");
  const coord = async (k: string) => Number(await trend.getAttribute(k));
  const x = await coord("x1"),
    y = await coord("y1"),
    span = (await coord("x2")) - x;
  const before = await stored(page);
  const box = (await layer(page).boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 120);
  await page.mouse.wheel(0, -500);
  await expect.poll(() => coord("x1")).not.toBe(x);
  const zoom = await coord("x1");
  await page.mouse.down();
  await page.mouse.move(box.x + 340, box.y + 120, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => coord("x1")).toBeGreaterThan(zoom + 50);
  await button(page, "Reset").click();
  await expect.poll(() => coord("x1")).toBeCloseTo(x, 1);
  await button(page, "Scala log").click();
  await expect.poll(() => coord("y1")).not.toBe(y);
  await button(page, "4h").click();
  await expect(page.locator(".history")).toContainText("180 candele");
  await expect
    .poll(async () => (await coord("x2")) - (await coord("x1")))
    .toBeCloseTo(6 * span, 0);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect
    .poll(async () => (await layer(page).boundingBox())!.width)
    .toBeLessThan(768);
  await button(page, "1D").click();
  await page.reload();
  await expect(trend).toBeAttached();
  expect(await stored(page)).toEqual(before);
});

test.describe("puntatore touch", () => {
  test.use({ hasTouch: true });
  for (const [width, height] of [
    [390, 844],
    [1024, 768],
    [1440, 900],
  ] as const) {
    test("creazione, misura e modifica touch " + width, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await expect
        .poll(async () => (await layer(page).boundingBox())!.width)
        .toBeLessThan(width);
      await level(page, "65000", false, true);
      await level(page, "68000", true, true);
      await button(page, "Trend").tap();
      await dragDrawing(page, 0.25, 0.84, 0.87, 0.49);
      await button(page, "Nota").tap();
      await point(page, 0.72, 0.69, true);
      await page.getByLabel("Testo della nota").fill("Zona da monitorare");
      await save(page);
      await button(page, "Misura").tap();
      await dragDrawing(page, 0.12, 0.32, 0.47, 0.23);
      await editLast(page, "Misura");
      await page.getByLabel("Prezzo A USD").fill("0");
      await expect(button(page, "Salva")).toBeDisabled();
      await page.getByLabel("Prezzo A USD").fill("66000");
      await page.getByLabel("Prezzo B USD").fill("67000");
      await save(page);
      const label = page.locator("[data-kind=measure] .drawing-tag");
      await expect(label).toContainText("+1000 USD · +1,5152%");
      await expect(
        layer(page).locator("[data-kind=level] .drawing-tag"),
      ).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      if (process.env.SCREENSHOTS) {
        await page.addStyleTag({
          content:
            '.brand::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:#ffd88c;letter-spacing:0}',
        });
        await page.mouse.move(0, 0);
        await page.screenshot({
          path: "docs/screenshots/drawing/" + width + "-Grafico.png",
        });
      }
      await button(page, "Seleziona disegno").tap();
      const target = line(page, "level").first();
      const y = Number(await target.getAttribute("y1"));
      // Tocca il tratto libero a destra, lontano dall’area della misura.
      const x = (await layer(page).boundingBox())!.width * 0.95;
      await layer(page).tap({ position: { x, y } });
      await expect(page.getByRole("dialog", { name: "Livello" })).toBeVisible();
      if (process.env.SCREENSHOTS)
        await page.screenshot({
          path: "docs/screenshots/drawing/" + width + "-Editor.png",
        });
      await page.getByLabel("Prezzo USD").fill("65200");
      await button(page, "Tratteggiato").tap();
      await button(page, "Salva").tap();
      await expect(target).toHaveAttribute("stroke-dasharray", "9 5");
      expect((await stored(page)).items[0]?.anchors[0]?.priceUsd).toBe("65200");
    });
  }

  test("il secondo tocco annulla il gesto e il trascinamento muove solo il punto B", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await button(page, "Trend").tap();
    const rect = (await layer(page).boundingBox())!;
    const client = await page.context().newCDPSession(page);
    const touch = (
      type: "touchStart" | "touchEnd" | "touchMove",
      points: number[][],
    ) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: points.map(([x, y], id) => ({
          x: rect.x + x!,
          y: rect.y + y!,
          id,
        })),
      });
    await touch("touchStart", [[80, 120]]);
    await touch("touchStart", [
      [80, 120],
      [160, 120],
    ]);
    await touch("touchMove", [
      [55, 120],
      [180, 120],
    ]);
    await touch("touchEnd", []);
    await expect(layer(page).locator("[data-handle]")).toHaveCount(0);
    await point(page, 0.18, 0.7, true);
    await expect(layer(page).locator("[data-id]")).toHaveCount(0);
    await dragDrawing(page, 0.18, 0.7, 0.65, 0.3);
    const original = (await stored(page)).items[0]!;
    await button(page, "Seleziona disegno").tap();
    const trend = line(page, "trend");
    const x = Number(await trend.getAttribute("x2")),
      y = Number(await trend.getAttribute("y2"));
    await layer(page).tap({ position: { x, y } });
    await button(page, "Chiudi").tap();
    await expect(layer(page).locator("[data-handle]")).toHaveCount(2);
    await touch("touchStart", [[x, y]]);
    await touch("touchMove", [[x + 40, y + 45]]);
    await touch("touchEnd", []);
    await expect(button(page, "Trend")).toBeVisible();
    const moved = (await stored(page)).items[0]!;
    expect(moved.anchors[0]).toEqual(original.anchors[0]);
    expect(moved.anchors[1]).not.toEqual(original.anchors[1]);
    await button(page, "Annulla modifica").tap();
    await expect
      .poll(async () => (await stored(page)).items[0])
      .toEqual(original);
    // Fuori dallo strumento, un pinch deve raggiungere il grafico sottostante.
    const span = async () =>
      Number(await trend.getAttribute("x2")) -
      Number(await trend.getAttribute("x1"));
    const before = await span();
    await touch("touchStart", [[80, 120]]);
    await touch("touchStart", [
      [80, 120],
      [160, 120],
    ]);
    await touch("touchMove", [
      [65, 120],
      [175, 120],
    ]);
    await touch("touchMove", [
      [40, 120],
      [210, 120],
    ]);
    await touch("touchEnd", []);
    await expect.poll(span).toBeGreaterThan(before + 10);
    expect((await stored(page)).items[0]).toEqual(original);
  });
});

test("modifica da elenco anche senza candele e cache, senza conflitti tra schede", async ({
  page,
  context,
}) => {
  await level(page, "65000");
  const other = await context.newPage();
  await other.route("https://api.kraken.com/**", (r) => r.abort());
  await other.routeWebSocket("wss://ws.kraken.com/v2", () => {});
  await other.goto("./");
  await button(other, "4h").click();
  await expect(other.locator(".empty")).toBeVisible();
  await button(other, "Elenco disegni").click();
  await other.getByRole("button", { name: /Livello · 65000/ }).click();
  await other.getByLabel("Prezzo USD").fill("66000");
  await save(other);
  await other.close();
  await button(page, "Elenco disegni").click();
  await page.getByRole("button", { name: /Livello · 65000/ }).click();
  await page.getByLabel("Prezzo USD").fill("64000");
  await button(page, "Salva").click();
  await expect(page.getByRole("dialog")).toContainText("altra scheda");
  expect((await stored(page)).items[0]?.anchors[0]?.priceUsd).toBe("66000");
});
