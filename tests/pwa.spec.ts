import { editLast } from "./gestures";
import { test, expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { fixture } from "./provider";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const go = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).click();
async function ready(page: Page) {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}
test("manifest, avvio senza rete, candele salvate, disegni e backup offline", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await fixture(page);
  await page.goto("./");
  await expect(page.locator(".history")).toContainText("180 candele");
  await ready(page);
  const info = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(
      keys.find((k) => k.startsWith("charthub-shell:"))!,
    );
    const manifest = await cache.match("./manifest.webmanifest");
    return {
      files: (await cache.keys()).map((item) => item.url),
      manifest: await manifest?.json(),
      scope: (await navigator.serviceWorker.ready).scope,
      apple: document.querySelector<HTMLLinkElement>(
        'link[rel="apple-touch-icon"]',
      )?.href,
    };
  });
  expect(info.manifest.display).toBe("standalone");
  const base = new URL("./", page.url());
  expect(base.pathname).toBe("/");
  expect(info.files).toContain(base.href);
  expect(info.files).not.toContain(new URL("index.html", base).href);
  expect(info.scope).toBe(base.href);
  expect(info.apple).toBe(new URL("icon-180.png", base).href);
  for (const field of ["scope", "start_url", "id"])
    expect(new URL(info.manifest[field], base).href).toBe(base.href);
  for (const asset of [
    "icon-180.png",
    "NOTICE.txt",
    "lightweight-charts-LICENSE.txt",
    "lightweight-charts-NOTICE.txt",
  ])
    expect(info.files).toContain(new URL(asset, base).href);
  expect(
    info.files.every((url) => url.startsWith(new URL("./", page.url()).href)),
  ).toBe(true);
  for (const icon of info.manifest.icons)
    expect(info.files).toContain(new URL(icon.src, page.url()).href);
  await button(page, "Livello").click();
  await page.locator(".draw-layer").click();
  await editLast(page, "Livello");
  await page.getByLabel("Prezzo USD").fill("64500");
  await button(page, "Salva").click();
  await expect(page.locator("[data-kind=level]")).toHaveCount(1);
  await context.setOffline(true);
  await expect(page.getByRole("status")).toHaveText("Offline");
  await page.close();
  const offline = await context.newPage();
  await offline.setViewportSize({ width: 1024, height: 768 });
  await offline.goto("./#grafico");
  await expect(offline.getByRole("status")).toHaveText("Offline");
  await expect(offline.locator(".market-info")).toContainText("non aggiornato");
  await expect(offline.locator(".history")).toContainText("180 candele");
  await expect(offline.locator("[data-kind=level]")).toHaveCount(1);
  if (process.env.LOCAL_SCREENSHOTS) {
    await offline.addStyleTag({
      content:
        '.brand::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:var(--orange);letter-spacing:0}',
    });
    await offline.screenshot({
      path: "docs/screenshots/local/1024-Offline.png",
    });
  }
  await button(offline, "1h").click();
  await expect(offline.locator(".empty")).toContainText("Nessun dato in cache");
  await go(offline, "Impostazioni");
  await expect(offline.getByText("App pronta per l’uso offline")).toBeVisible();
  const downloaded = offline.waitForEvent("download");
  await button(offline, "Esporta backup").click();
  expect(
    JSON.parse(readFileSync(await (await downloaded).path(), "utf8"))
      .annotations,
  ).toHaveLength(1);
});

test("aggiornamento in attesa, nessuna ricarica forzata e dati conservati dopo l’attivazione", async ({
  page,
}) => {
  // Origine effimera locale con due revisioni della stessa build, senza modificare dist.
  let version = 1;
  const mime: Record<string, string> = {
    ".js": "text/javascript",
    ".txt": "text/plain",
    ".css": "text/css",
    ".html": "text/html",
    ".webmanifest": "application/manifest+json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
  };
  const server = createServer((req, res) => {
    const path = req.url === "/app/" ? "index.html" : req.url?.slice(5);
    if (!path || !/^([\w-]+\/)?[\w.-]+$/.test(path) || !mime[extname(path)]) {
      res.writeHead(404).end();
      return;
    }
    try {
      const body = readFileSync("dist/" + path);
      res.writeHead(200, {
        "Content-Type": mime[extname(path)]!,
        "Cache-Control": "no-store",
      });
      if (path === "sw.js")
        res.end(
          body.toString().replace(/"[a-f0-9]{64}"/, '"test-' + version + '"'),
        );
      else if (path === "index.html")
        res.end(
          body
            .toString()
            .replace("<title>ChartHub", "<title>ChartHub " + version),
        );
      else res.end(body);
    } catch {
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error();
    const root = "http://127.0.0.1:" + address.port + "/app/";
    await fixture(page);
    await page.goto(root + "#portafoglio");
    await ready(page);
    await button(page, "Nuovo ETP").click();
    await page.getByLabel("Nome ETP").fill("Titolo di prova");
    await button(page, "Salva ETP").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await go(page, "Impostazioni");
    await button(page, "Chiaro").click();
    await page.evaluate(() => caches.open("altra-app").then(() => true));
    version = 2;
    await button(page, "Controlla aggiornamenti").click();
    await expect(page.getByText("Aggiornamento pronto")).toBeVisible();
    await expect(page).toHaveTitle("ChartHub 1");
    page.once("dialog", (dialog) => dialog.accept());
    await button(page, "Aggiorna e riapri").click();
    await expect(page).toHaveTitle("ChartHub 2");
    const updated = page;
    await go(page, "Portafoglio");
    await expect(updated).toHaveTitle("ChartHub 2");
    await expect(updated.locator("html")).toHaveAttribute(
      "data-theme",
      "light",
    );
    await expect(updated.getByLabel("Strumento")).toContainText(
      "Titolo di prova",
    );
    expect(await updated.evaluate(() => caches.keys())).toEqual(
      expect.arrayContaining(["altra-app", expect.stringMatching(/test-2$/)]),
    );
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("un’altra origine non condivide IndexedDB, cache o worker di ChartHub", async ({
  page,
  context,
}) => {
  await fixture(page);
  await page.goto("./");
  await ready(page);
  await expect(page.locator(".history")).toContainText("180 candele");
  expect(
    await page.evaluate(async () =>
      (await indexedDB.databases()).map((db) => db.name),
    ),
  ).toContain("charthub-ledger");
  const sibling = await context.newPage();
  await sibling.route("**/sibling/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Test</title>" }),
  );
  await sibling.goto("http://localhost:4173/sibling/");
  const state = await sibling.evaluate(async () => ({
    controlled: !!navigator.serviceWorker.controller,
    databases: (await indexedDB.databases()).map((entry) => entry.name),
    caches: await caches.keys(),
  }));
  expect(state.controlled).toBe(false);
  expect(state.databases).not.toContain("charthub-ledger");
  expect(state.caches).not.toContainEqual(
    expect.stringMatching(/^charthub-shell:/),
  );
});
