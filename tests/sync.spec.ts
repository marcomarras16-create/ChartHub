import { test, expect, type Page, type Browser } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixture } from "./provider";
import { editLast } from "./gestures";
import type { Remote } from "../src/sync/merge";
test.describe.configure({ mode: "parallel" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const go = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).click();
const status = (page: Page) => page.locator(".sync-state strong");
const done = (page: Page) => expect(status(page)).toHaveText("Sincronizzato");
const uid = "ca734bf7-befc-42d3-b9e3-162eb96d0073";
const other = "ca734bf7-befc-42d3-b9e3-162eb96d0074";
const email = (id: string) =>
  id === uid ? "prova@example.invalid" : "altro@example.invalid";
function backend() {
  const rows = new Map<string, Remote>();
  const faults = { lose: false, unavailable: false };
  async function device(browser: Browser, width = 390) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 920 },
      serviceWorkers: "block",
    });
    await fixture(page);
    await page.route("http://127.0.0.1:4173/assets/*", (r) =>
      r.fulfill({ path: "dist" + new URL(r.request().url()).pathname }),
    );
    await page.route("http://127.0.0.1:4173/", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: readFileSync("dist/index.html", "utf8").replace(
          'name="chart-sync" content=""',
          'name="chart-sync" content="https://chart.invalid test"',
        ),
      }),
    );
    await page.route("https://chart.invalid/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const body = req.postDataJSON();
      const id =
        body?.email === email(other) ||
        req.headers().authorization === "Bearer " + other
          ? other
          : uid;
      const user = {
        id,
        email: email(id),
        aud: "authenticated",
        role: "authenticated",
      };
      if (
        url.pathname === "/auth/v1/token" ||
        url.pathname === "/auth/v1/verify"
      )
        return route.fulfill({
          json: {
            user,
            access_token: id,
            refresh_token: crypto.randomUUID(),
            expires_in: 3600,
            token_type: "bearer",
          },
        });
      if (url.pathname.startsWith("/auth/"))
        return route.fulfill({ json: user });
      if (faults.unavailable) return route.fulfill({ status: 503 });
      expect(req.headers().authorization).toBe("Bearer " + id);
      expect(url.searchParams.get("owner")).toBe("eq." + id);
      const prev = rows.get(id);
      if (req.method() === "GET")
        return route.fulfill({
          json: prev
            ? [
                url.searchParams.get("select") === "revision"
                  ? { revision: prev.revision }
                  : prev,
              ]
            : [],
        });
      if (req.method() === "POST" && prev)
        return route.fulfill({ status: 409 });
      if (prev && url.searchParams.get("revision") !== "eq." + prev.revision)
        return route.fulfill({ json: [] });
      rows.set(id, body);
      if (faults.lose) {
        faults.lose = false;
        return route.abort();
      }
      await route.fulfill({ json: [{ revision: body.revision }] });
    });
    await page.goto("./#impostazioni");
    return page;
  }
  return { device, rows, faults };
}
async function login(page: Page, id = uid) {
  await page.getByLabel("Email", { exact: true }).fill(email(id));
  await page.getByLabel("Password", { exact: true }).fill(crypto.randomUUID());
  await button(page, "Accedi").click();
  await expect(page.locator(".sync-panel")).toContainText(email(id));
}
async function connect(page: Page, first: boolean) {
  await login(page);
  await button(page, "Anteprima sincronizzazione").click();
  await button(
    page,
    first ? "Conferma caricamento" : "Conferma unione",
  ).click();
  await done(page);
}
async function buy(page: Page, n: string) {
  await go(page, "Portafoglio");
  await button(page, "Acquisto").click();
  await page.getByLabel("Quantità · BTC").fill(n);
  await page.getByLabel("Prezzo per BTC").fill("41000");
  await button(page, "Registra acquisto").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
async function foreground(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
}
async function capture(page: Page, mode: string) {
  if (!process.env.SYNC_SCREENSHOTS) return;
  await page.addStyleTag({
    content:
      '.sync-panel h2::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:var(--orange);margin-left:auto}',
  });
  await page.locator(".sync-panel").screenshot({
    path:
      "docs/screenshots/sync/" +
      page.viewportSize()!.width +
      "-" +
      mode +
      ".png",
  });
}
test("prima unione, acquisti automatici, offline, riapertura, risposta persa, logout e isolamento", async ({
  browser,
}) => {
  const { device, rows, faults } = backend();
  const a = await device(browser),
    b = await device(browser, 1024);
  await buy(a, "1");
  await go(a, "Impostazioni");
  await login(a);
  await button(a, "Anteprima sincronizzazione").click();
  await expect(button(a, "Conferma caricamento")).toBeVisible();
  expect(rows.size).toBe(0);
  await button(a, "Conferma caricamento").click();
  await done(a);
  await capture(a, "accesso");
  await buy(b, "2");
  await go(b, "Impostazioni");
  await login(b);
  await button(b, "Anteprima sincronizzazione").click();
  await expect(b.locator(".sync-review")).toContainText("Operazioni112");
  await capture(b, "unione");
  await button(b, "Conferma unione").click();
  await done(b);
  await go(a, "Portafoglio");
  await foreground(a);
  await expect(a.locator("li .trade-row")).toHaveCount(2);
  await a.context().setOffline(true);
  await buy(a, "3");
  await go(a, "Impostazioni");
  await expect(status(a)).toHaveText("Offline");
  await expect(a.locator(".sync-state")).toContainText("attesa · 1");
  expect(rows.get(uid)?.payload.data.ledger).toHaveLength(2);
  faults.unavailable = true;
  await a.reload();
  await expect(status(a)).toHaveText("Offline");
  await expect(a.locator(".sync-state")).toContainText("attesa · 1");
  await a.context().setOffline(false);
  await expect(status(a)).toHaveText("Errore");
  faults.unavailable = false;
  faults.lose = true;
  await expect.poll(() => rows.get(uid)?.payload.data.ledger.length).toBe(3);
  await done(a);
  expect(rows.get(uid)?.revision).toBe(3);
  await go(b, "Portafoglio");
  await foreground(b);
  await expect(b.locator("li .trade-row")).toHaveCount(3);
  await button(a, "Esci").click();
  await login(a, other);
  await expect(a.locator(".sync-panel")).toContainText("altro account");
  expect(rows.size).toBe(1);
  await a.close();
  await b.close();
});

test("creazione e cancellazione di un disegno fra due browser", async ({
  browser,
}) => {
  const { device, rows } = backend();
  const a = await device(browser, 1440),
    b = await device(browser, 1024);
  await connect(a, true);
  await connect(b, false);
  for (const p of [a, b]) await go(p, "Grafico");
  await button(a, "Livello").click();
  await a.locator(".draw-layer").click({ position: { x: 130, y: 114 } });
  await expect
    .poll(() => rows.get(uid)?.payload.data.annotations.length)
    .toBe(1);
  await foreground(b);
  const levels = b.locator(".draw-layer [data-kind=level]");
  await expect(levels).toHaveCount(1);
  await editLast(a, "Livello");
  await a.getByRole("dialog").getByRole("button", { name: "Elimina" }).click();
  await expect.poll(() => rows.get(uid)?.payload.deleted.length).toBe(1);
  await foreground(b);
  await expect(levels).toHaveCount(0);
  await a.close();
  await b.close();
});
test("conflitto sulla stessa operazione, scelta esplicita e copie preventive", async ({
  browser,
}) => {
  const { device, rows } = backend();
  const a = await device(browser, 1440),
    b = await device(browser, 1024);
  await buy(a, "1");
  await go(a, "Impostazioni");
  await connect(a, true);
  await connect(b, false);
  await a.context().setOffline(true);
  for (const p of [a, b]) {
    await go(p, "Portafoglio");
    await p.locator("li .trade-row").first().click();
    await p.getByLabel("Quantità · BTC").fill(p === a ? "2" : "3");
    await button(p, "Conferma modifiche").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    await go(p, "Impostazioni");
  }
  await expect.poll(() => rows.get(uid)?.revision).toBe(2);
  await a.context().setOffline(false);
  await expect(status(a)).toHaveText("Conflitto");
  await expect(button(a, "Conferma unione")).toBeDisabled();
  await capture(a, "conflitto");
  await a.getByLabel("Per tutti i conflitti").selectOption("device");
  await button(a, "Conferma unione").click();
  await done(a);
  expect(
    rows.get(uid)?.payload.data.ledger.map((t) => t.quantityDecimal),
  ).toEqual(["2"]);
  await a.getByText("Copie preventive di sincronizzazione").click();
  const download = a.waitForEvent("download");
  await button(a, "Ultimo conflitto · cloud").click();
  expect(
    JSON.parse(readFileSync(await (await download).path(), "utf8")).ledger[0]
      .quantityDecimal,
  ).toBe("3");
  await a.close();
  await b.close();
});

test("recupero con codice senza sessione persistente, origine di anteprima bloccata", async ({
  browser,
}) => {
  const { device, rows } = backend();
  const p = await device(browser);
  await button(p, "Recupera password").click();
  await p.getByLabel("Email", { exact: true }).fill(email(uid));
  await button(p, "Invia codice").click();
  await p.getByLabel("Codice ricevuto").fill("123456");
  await p.getByLabel("Nuova password").fill(crypto.randomUUID());
  await button(p, "Cambia password").click();
  await expect(p.locator(".sync-panel")).toContainText("Password aggiornata");
  expect(
    await p.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith("chart-session")),
    ),
  ).toEqual([]);
  expect(rows.size).toBe(0);
  await p.route("http://127.0.0.1:4173/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: readFileSync("dist/index.html", "utf8").replace(
        'name="chart-sync" content=""',
        'name="chart-sync" content="https://aaaaaaaaaaaaaaaaaaaa.supabase.co sb_publishable_aaaaaaaaaaaaaaaaaaaaaaaa"',
      ),
    }),
  );
  await p.reload();
  await expect(p.locator(".sync-panel")).toContainText("Solo locale");
  await p.close();
});

test("anteprima obsoleta respinta, polling in primo piano e preferenze persistenti", async ({
  browser,
}) => {
  const { device, rows } = backend();
  const a = await device(browser, 1024),
    b = await device(browser, 390);
  await connect(a, true);
  await login(b);
  await button(b, "Anteprima sincronizzazione").click();
  await expect(button(b, "Conferma unione")).toBeVisible();
  await buy(a, "1");
  await expect.poll(() => rows.get(uid)?.revision).toBe(2);
  await button(b, "Conferma unione").click();
  await expect(b.locator(".sync-panel")).toContainText("Ricontrolla");
  await button(b, "Conferma unione").click();
  await done(b);
  await go(a, "Impostazioni");
  await button(a, "Chiaro").click();
  await expect(b.locator("html")).toHaveAttribute("data-theme", "light", {
    timeout: 30000,
  });
  await b.reload();
  await expect(b.locator("html")).toHaveAttribute("data-theme", "light");
  await done(b);
  await go(b, "Portafoglio");
  await expect(b.locator("li .trade-row")).toHaveCount(1);
  await a.close();
  await b.close();
});

test("ETP, riferimenti e quotazione manuale dopo backup e ripristino sincronizzati", async ({
  browser,
}) => {
  const { device, rows } = backend();
  const a = await device(browser, 1024),
    b = await device(browser, 1440);
  await connect(a, true);
  await connect(b, false);
  await go(a, "Portafoglio");
  await button(a, "Nuovo ETP").click();
  await a.getByLabel("Nome ETP").fill("ETP prova locale");
  await button(a, "Salva ETP").click();
  await button(a, "Acquisto").click();
  await a.getByLabel("Quantità · quote").fill("10");
  await a.getByLabel("Prezzo per quota").fill("6");
  await a.getByLabel("Commissioni").fill("1");
  await expect(button(a, "Registra acquisto")).toBeEnabled();
  await a.getByLabel("Riferimento BTC/USD").fill("63000");
  await a.getByLabel("Cambio USD per EUR").fill("1.1");
  await button(a, "Registra acquisto").click();
  await button(a, "Inserisci prezzo").click();
  await a.getByLabel("Prezzo unitario").fill("8");
  await button(a, "Salva prezzo").click();
  await expect
    .poll(() => rows.get(uid)?.payload.data.quoteSnapshots.length)
    .toBe(1);
  await foreground(b);
  await expect
    .poll(async () =>
      b.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((ok) => {
          const r = indexedDB.open("charthub-ledger");
          r.onsuccess = () => ok(r.result);
        });
        const r = db
          .transaction("portfolio")
          .objectStore("portfolio")
          .get("local");
        const saved = await new Promise<{ quotes: unknown[] }>((ok) => {
          r.onsuccess = () => ok(r.result);
        });
        db.close();
        return saved?.quotes.length;
      }),
    )
    .toBe(1);
  const download = b.waitForEvent("download");
  await button(b, "Esporta backup").click();
  const file = readFileSync(await (await download).path());
  const data = JSON.parse(file.toString());
  expect(data.ledger[0]).toMatchObject({
    referenceBtcUsdDecimal: "63000",
    fxUsdPerEurDecimal: "1.1",
  });
  expect(data.quoteSnapshots[0].priceDecimal).toBe("8");
  expect(Object.keys(rows.get(uid)!.payload.data).sort()).toEqual([
    "annotations",
    "exportedAt",
    "instruments",
    "ledger",
    "preferences",
    "quoteSnapshots",
    "schemaVersion",
  ]);
  await b
    .getByLabel("File JSON")
    .setInputFiles({
      name: "prova.json",
      mimeType: "application/json",
      buffer: file,
    });
  await Promise.all([
    b.waitForEvent("load"),
    button(b, "Conferma unione").click(),
  ]);
  await done(b);
  await go(b, "Portafoglio");
  await expect(b.locator("li .trade-row")).toHaveCount(1);
  await expect(b.locator(".values")).toContainText("€6,10");
  expect(rows.get(uid)?.payload.data.ledger).toHaveLength(1);
  await a.close();
  await b.close();
});
