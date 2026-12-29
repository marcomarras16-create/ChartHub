import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { createHash } from "node:crypto";

const server = createServer((req, res) => {
  const path = new URL(req.url!, "http://localhost").pathname;
  const file = path === "/" ? "index.html" : path.slice(1);
  const types: Record<string, string> = {
    ".html": "text/html",
    ".js": "application/javascript",
    ".css": "text/css",
    ".txt": "text/plain",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
  };
  const type = types[extname(file)];
  if (!type || !/^([\w-]+\/)?[\w.-]+$/.test(file)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const bytes = readFileSync("dist/" + file);
    const csp = readFileSync("dist/_headers", "utf8")
      .match(/Content-Security-Policy: (.*)/)![1]!
      .replace(
        "connect-src 'self'",
        "connect-src 'self' https://chart.invalid",
      );
    res.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": "no-cache",
      "Content-Security-Policy": csp,
    });
    res.end(
      file === "index.html"
        ? bytes
            .toString()
            .replace(
              'name="chart-sync" content=""',
              'name="chart-sync" content="https://chart.invalid test"',
            )
        : bytes,
    );
  } catch {
    res.writeHead(404).end();
  }
});
let root: string;
test.beforeAll(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const address = server.address();
  if (typeof address !== "object" || !address) throw new Error();
  root = "http://127.0.0.1:" + address.port + "/";
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const email = "recupero@example.invalid";
const code = () => crypto.randomUUID();
async function provider(context: BrowserContext) {
  const calls: string[] = [];
  let challenge = "",
    redirect = "";
  const user = {
    id: code(),
    email,
    role: "authenticated",
    aud: "authenticated",
  };
  const session = {
    user,
    access_token: code(),
    refresh_token: code(),
    expires_in: 3600,
    token_type: "bearer",
  };
  await context.route("https://chart.invalid/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    const action = req.method() + " " + url.pathname.split("/").pop();
    calls.push(action);
    const body = req.postDataJSON();
    expect(req.headers().apikey).toBe("test");
    if (action === "POST recover") {
      expect(body.code_challenge_method).toBe("s256");
      expect(body.email).toBe(email);
      challenge = body.code_challenge;
      redirect = url.searchParams.get("redirect_to")!;
      expect(redirect).toBe(root + "?recovery=1");
      return route.fulfill({ json: {} });
    }
    if (action === "POST token") {
      expect(url.searchParams.get("grant_type")).toBe("pkce");
      expect(
        createHash("sha256").update(body.code_verifier).digest("base64url"),
      ).toBe(challenge);
      if (body.auth_code === "expired")
        return route.fulfill({ status: 400, json: { message: "expired" } });
      return route.fulfill({ json: session });
    }
    if (action === "PUT user") {
      expect(req.headers().authorization).toBe(
        "Bearer " + session.access_token,
      );
      expect(body.password).toHaveLength(36);
      return route.fulfill({ json: user });
    }
    if (action === "POST logout") {
      expect(url.searchParams.get("scope")).toBe("local");
      return route.fulfill({ json: {} });
    }
    return route.abort();
  });
  return {
    calls,
    callback: (value: string = code()) => redirect + "&code=" + value,
  };
}
async function request(p: Page) {
  await p.getByLabel("Email", { exact: true }).fill(email);
  await button(p, "Invia link").click();
  await expect(p.getByRole("status")).toContainText("riceverai un link");
}
test("link standard PKCE in una nuova scheda, sessione isolata, nessuna sincronizzazione e nessun replay", async ({
  page,
  context,
}) => {
  const api = await provider(context);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(root + "#impostazioni");
  await button(page, "Recupera password").click();
  await request(page);
  const original = await page.evaluate(() => {
    const key = "chart-session-chart.invalid";
    const value = JSON.stringify({
      user: { id: crypto.randomUUID(), email: "precedente@example.invalid" },
      access_token: crypto.randomUUID(),
      refresh_token: crypto.randomUUID(),
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    localStorage.setItem(key, value);
    return value;
  });
  const callback = api.callback();
  const tab = await context.newPage();
  await tab.setViewportSize({ width: 390, height: 844 });
  await tab.goto(callback);
  await expect(tab.getByLabel("Nuova password")).toBeVisible();
  await expect(tab).toHaveURL(root + "?recovery=1");
  await tab.evaluate(() => {
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("pageshow"));
  });
  expect(await tab.evaluate(() => Object.keys(localStorage))).toEqual([
    "chart-session-chart.invalid",
  ]);
  if (process.env.SYNC_SCREENSHOTS) {
    await tab.addStyleTag({
      content:
        '.brand::after{content:"TEST · DATI SIMULATI";font:bold 10px system-ui;color:var(--orange)}',
    });
    await tab.screenshot({ path: "docs/screenshots/sync/390-recupero.png" });
  }
  const password = code();
  await tab.getByLabel("Nuova password").fill(password);
  await tab.getByLabel("Conferma password").fill(code());
  await button(tab, "Cambia password").click();
  await expect(tab.getByRole("alert")).toContainText("non coincidono");
  await tab.getByLabel("Conferma password").fill(password);
  await button(tab, "Cambia password").click();
  await expect(tab.getByRole("status")).toContainText("Password aggiornata");
  expect(
    await tab.evaluate(() =>
      localStorage.getItem("chart-session-chart.invalid"),
    ),
  ).toBe(original);
  await tab.goto(callback);
  await expect(tab.getByRole("alert")).toContainText("Richiesta non trovata");
  expect(api.calls).toEqual([
    "POST recover",
    "POST token",
    "PUT user",
    "POST logout",
  ]);
});
test("PWA attiva, ritorno offline, ripresa in rete e cache solo statica", async ({
  page,
  context,
}) => {
  const api = await provider(context);
  await page.goto(root + "#impostazioni");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await button(page, "Recupera password").click();
  await request(page);
  await context.setOffline(true);
  await page.goto(api.callback());
  await expect(page.getByRole("alert")).toContainText("offline");
  await expect(page).toHaveURL(root + "?recovery=1");
  expect(api.calls).toEqual(["POST recover"]);
  await context.setOffline(false);
  await expect(page.getByLabel("Nuova password")).toBeVisible();
  const urls = await page.evaluate(async () =>
    Promise.all(
      (await caches.keys()).map(async (key) =>
        (await (await caches.open(key)).keys()).map((r) => r.url),
      ),
    ),
  );
  expect(urls.flat().length).toBeGreaterThan(10);
  expect(
    urls.flat().every((url) => url.startsWith(root) && !url.includes("?")),
  ).toBe(true);
  await page.reload();
  await expect(button(page, "Invia link")).toBeVisible();
  expect(api.calls).toEqual(["POST recover", "POST token"]);
});
test("archivi Safari e Home separati, nuovo link locale e rifiuto di errori e token impliciti", async ({
  page,
  context,
  browser,
}) => {
  const app = await provider(context);
  await page.goto(root + "?recovery=1");
  await request(page);
  const safari = await browser.newContext();
  try {
    const api = await provider(safari);
    const tab = await safari.newPage();
    await tab.goto(app.callback());
    await expect(tab.getByRole("alert")).toContainText("Safari");
    expect(api.calls).toEqual([]);
    await request(tab);
    await tab.goto(api.callback("expired"));
    await expect(tab.getByRole("alert")).toContainText("scaduto");
    for (const suffix of [
      "#error=access_denied&error_description=PRIVATE",
      "?recovery=1&code=a&code=b",
      "#access_token=PRIVATE&refresh_token=PRIVATE&type=recovery",
    ]) {
      await tab.goto(root + suffix);
      await expect(tab.getByRole("alert")).toContainText("Link non valido");
      await expect(tab).toHaveURL(root + "?recovery=1");
      await expect(tab.locator("body")).not.toContainText("PRIVATE");
    }
    expect(api.calls).toEqual(["POST recover", "POST token"]);
  } finally {
    await safari.close();
  }
});

test("verifier scaduto, link senza marcatore e ritorno esplicito al login", async ({
  context,
  page,
}) => {
  const api = await provider(context);
  await page.goto(root + "?recovery=1");
  await request(page);
  await page.evaluate(() => {
    const key = "chart-pkce-chart.invalid";
    const data = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(
      key,
      JSON.stringify({ ...data, expires: Date.now() - 1 }),
    );
  });
  await page.goto(root + "?code=" + code());
  await expect(page.getByRole("alert")).toContainText("Richiesta non trovata");
  expect(
    await page.evaluate(() => localStorage.getItem("chart-pkce-chart.invalid")),
  ).toBeNull();
  await request(page);
  await page.goto(root + "?code=" + code());
  await expect(page.getByLabel("Nuova password")).toBeVisible();
  await button(page, "Torna all’accesso").click();
  await expect(button(page, "Accedi")).toBeVisible();
  expect(api.calls).toEqual([
    "POST recover",
    "POST recover",
    "POST token",
    "POST logout",
  ]);
});
