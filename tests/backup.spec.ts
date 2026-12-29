import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fixture } from "./provider";
import { check, type Backup } from "../src/local/backup";
import { initial } from "../src/ledger/model";
import { defaults } from "../src/chart/options";
const at = "2024-02-13T00:00:00.000Z";
const id = "0873f885-db89-40fd-81b3-c1101caae540";
const sample = check({
  schemaVersion: 1,
  exportedAt: at,
  preferences: {
    chart: { ...defaults, zone: "UTC", volume: true },
    hidden: false,
    defaults: {},
  },
  instruments: [
    ...initial.instruments,
    {
      ...initial.instruments[0]!,
      id,
      displayName: "ETP prova",
      kind: "ETP",
      currency: "EUR",
    },
  ],
  ledger: [
    {
      id: "735e2246-487c-429a-9c2a-a286401baa0f",
      instrumentId: id,
      stableSequence: 11,
      type: "BUY",
      createdAt: at,
      updatedAt: at,
      occurredAtUtc: at,
      note: "€ <b>prova</b>",
      quantityDecimal: "15.0100",
      unitPriceDecimal: "7.054",
      feeDecimal: "0.007",
      fxUsdPerEurDecimal: "1.140",
      referenceBtcUsdDecimal: "61000",
      referenceType: "manual",
    },
  ],
  annotations: [
    {
      id: "245e2246-487c-429a-9c2a-a286401baa0f",
      type: "level",
      symbol: "BTC/USD",
      anchors: [{ timeUtc: at, priceUsd: "65000.00012345" }],
      style: {
        dash: "dashed",
        color: "#0099ff",
        width: 2,
        labelVisible: false,
        showPrice: true,
      },
      text: "Prova",
      locked: false,
      hidden: false,
      extend: false,
      createdAt: at,
      updatedAt: at,
    },
  ],
  quoteSnapshots: [
    {
      instrumentId: id,
      currency: "EUR",
      priceDecimal: "8.1000",
      asOfUtc: at,
      sourceType: "manual",
    },
  ],
});
const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function upload(page: Page, file: unknown = sample) {
  await page.getByLabel("File JSON").setInputFiles({
    name: "Prova.json",
    mimeType: "application/json",
    buffer: Buffer.from(typeof file === "string" ? file : JSON.stringify(file)),
  });
}
async function download(page: Page): Promise<Backup> {
  const next = page.waitForEvent("download");
  await btn(page, "Esporta backup").click();
  const file = await next;
  return JSON.parse(await readFile(await file.path(), "utf8"));
}
async function confirm(page: Page, replace = true) {
  if (replace) await btn(page, "Sostituisci").click();
  await Promise.all([
    page.waitForEvent("load"),
    btn(page, replace ? "Conferma sostituzione" : "Conferma unione").click(),
  ]);
  await expect(btn(page, "Recupera copia preventiva")).toBeVisible();
}
async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, fail) => {
      const req = indexedDB.open("charthub-ledger");
      req.onsuccess = () => ok(req.result);
      req.onerror = () => fail(req.error);
    });
    const result = await Promise.all(
      [...db.objectStoreNames].map(
        (name) =>
          new Promise((ok, fail) => {
            const req = db.transaction(name).objectStore(name).getAll();
            req.onsuccess = () => ok(req.result);
            req.onerror = () => fail(req.error);
          }),
      ),
    );
    db.close();
    return result;
  });
}
test.beforeEach(async ({ page }) => {
  await fixture(page);
});
test("sostituzione, esportazione completa, unione idempotente e copia preventiva", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./#impostazioni");
  const original = await download(page);
  await upload(page);
  await expect(page.getByRole("dialog")).toContainText("ETP prova");
  if (process.env.LOCAL_SCREENSHOTS) {
    await page.addStyleTag({
      content:
        '.brand::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:#ffd88c;letter-spacing:0}',
    });
    await page.screenshot({ path: "docs/screenshots/local/390-Importa.png" });
  }
  await confirm(page);
  const exported = await download(page);
  expect(exported).toEqual({ ...sample, exportedAt: exported.exportedAt });
  await btn(page, "Recupera copia preventiva").click();
  await confirm(page);
  expect(await download(page)).toEqual(original);
  for (let i = 0; i < 2; ++i) {
    await upload(page, exported);
    await confirm(page, false);
    const merged = await download(page);
    expect(merged.ledger).toEqual([{ ...sample.ledger[0], stableSequence: 1 }]);
    expect(merged.preferences).toEqual(original.preferences);
    expect(merged.annotations).toEqual(sample.annotations);
  }
  await page.getByRole("link", { name: "Portafoglio" }).click();
  await expect(page.locator(".position")).toContainText("15,01");
  await page.getByRole("link", { name: "Grafico" }).click();
  await expect(page.locator('[data-kind="level"]')).toHaveCount(1);
});
test("annullamento, file non validi e guasto dopo la scrittura del ledger lasciano intatti tutti gli archivi", async ({
  page,
}) => {
  await page.goto("./#impostazioni");
  await upload(page);
  await confirm(page);
  const before = await records(page);
  for (const bad of [
    "{",
    { ...sample, schemaVersion: 9 },
    { ...sample, ledger: [...sample.ledger, ...sample.ledger] },
  ]) {
    await upload(page, bad);
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await records(page)).toEqual(before);
  }
  const empty = { ...sample, ledger: [], annotations: [], quoteSnapshots: [] };
  await upload(page, empty);
  await btn(page, "Annulla").click();
  expect(await records(page)).toEqual(before);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "annotations") throw new Error("Interruzione di prova");
      return original.apply(this, args);
    };
  });
  await upload(page, empty);
  await btn(page, "Sostituisci").click();
  await btn(page, "Conferma sostituzione").click();
  await expect(page.getByRole("alert")).toContainText("Interruzione di prova");
  expect(await records(page)).toEqual(before);
});
test("una modifica concorrente dopo l’anteprima blocca il ripristino", async ({
  page,
  context,
}) => {
  await page.goto("./#impostazioni");
  await upload(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  const other = await context.newPage();
  await other.goto("./#impostazioni");
  await other.getByRole("switch", { name: "PMC attuale" }).click();
  await expect
    .poll(async () => (await download(other)).preferences.chart.showPmc)
    .toBe(false);
  const before = await records(other);
  await btn(page, "Conferma unione").click();
  await expect(page.getByRole("alert")).toContainText("modificati dopo");
  expect(await records(page)).toEqual(before);
});
test("migrazione v1 conserva dati e preferenze e non reimporta le copie vecchie", async ({
  page,
}) => {
  await page.addInitScript((data) => {
    if (localStorage.getItem("legacy")) return;
    localStorage.setItem("legacy", "ok");
    localStorage.setItem(
      "charthub-chart-v1",
      JSON.stringify(data.preferences.chart),
    );
    for (const [name, store, key, value] of [
      [
        "charthub-ledger",
        "portfolio",
        "local",
        {
          revision: 14,
          trades: data.ledger,
          quotes: data.quoteSnapshots,
          instruments: data.instruments,
        },
      ],
      [
        "charthub-drawings",
        "annotations",
        "BTC/USD",
        {
          revision: 7,
          book: { items: data.annotations, hidden: false, defaults: {} },
        },
      ],
    ] as const) {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore(store).put(value, key);
      req.onsuccess = () => req.result.close();
    }
  }, sample);
  await page.goto("./#impostazioni");
  const data = await download(page);
  expect(data).toEqual({ ...sample, exportedAt: data.exportedAt });
  await upload(page, { ...data, annotations: [] });
  await confirm(page);
  expect((await download(page)).annotations).toEqual([]);
});
test("due cambi rapidi in una scheda obsoleta non sovrascrivono le preferenze importate", async ({
  page,
  context,
}) => {
  await page.goto("./#impostazioni");
  await expect(btn(page, "Chiaro")).toBeVisible();
  const other = await context.newPage();
  await other.goto("./#impostazioni");
  await upload(other);
  await confirm(other);
  const before = await records(other);
  await page.evaluate(() => {
    const switches =
      document.querySelectorAll<HTMLInputElement>('[role="switch"]');
    switches[0]!.click();
    switches[1]!.click();
  });
  await expect(page.getByRole("alert")).toContainText("Preferenze non salvate");
  expect(await records(page)).toEqual(before);
});

test("aggiornamento dalla PR 9 con dati v2 e copia preventiva già presenti", async ({
  page,
}) => {
  await page.addInitScript((data) => {
    const req = indexedDB.open("charthub-ledger", 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore("portfolio").put(
        {
          revision: 17,
          instruments: data.instruments,
          trades: data.ledger,
          quotes: data.quoteSnapshots,
        },
        "local",
      );
      db.createObjectStore("preferences").put(
        { revision: 5, options: data.preferences.chart },
        "local",
      );
      db.createObjectStore("annotations").put(
        {
          revision: 7,
          book: { items: data.annotations, hidden: false, defaults: {} },
        },
        "BTC/USD",
      );
      db.createObjectStore("recovery").put(data, "last");
    };
    req.onsuccess = () => req.result.close();
  }, sample);
  await page.goto("./#impostazioni");
  await expect(btn(page, "Recupera copia preventiva")).toBeVisible();
  const file = await download(page);
  expect(file).toEqual({ ...sample, exportedAt: file.exportedAt });
  await expect(page.locator(".sync-panel")).toContainText("Solo locale");
});
