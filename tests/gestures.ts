import { expect, type Page } from "@playwright/test";

export async function editLast(page: Page, name: string) {
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Elenco disegni" }).click();
  await page
    .getByRole("button", { name: new RegExp("^" + name + " · ") })
    .last()
    .click();
}

export async function dragDrawing(
  page: Page,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  touch = true,
) {
  const layer = page.locator(".draw-layer");
  await layer.scrollIntoViewIfNeeded();
  const box = (await layer.boundingBox())!;
  const point = (x: number, y: number) => ({
    x: box.x + box.width * x,
    y: box.y + box.height * y,
  });
  const a = point(ax, ay),
    b = point(bx, by);
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  if (cdp) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [a],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [b],
    });
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
  }
  await expect(layer.locator("[data-preview] [data-handle]")).toHaveCount(2);
  if (cdp) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await cdp.detach();
  } else await page.mouse.up();
  await expect(layer).not.toHaveClass(/drawing-active/);
  await expect(layer.locator("[data-preview]")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
