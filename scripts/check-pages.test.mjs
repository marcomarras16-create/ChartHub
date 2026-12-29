import { test } from "node:test";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  readFileSync,
  cpSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./check-pages.mjs", import.meta.url));
test("la build verificata passa, file extra, modificati e link bloccano Pages", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "charthub-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dist = join(cwd, "dist");
  cpSync("dist", dist, { recursive: true });
  const check = () =>
    execFileSync(process.execPath, [script], { cwd, stdio: "pipe" });
  check();
  for (const name of [".env", "backup.json", "assets/history.csv"]) {
    const file = join(dist, name);
    appendFileSync(file, "test");
    assert.throws(check, /Build diversa/);
    rmSync(file);
  }
  appendFileSync(join(dist, "index.html"), "test");
  assert.throws(check, /Build diversa/);
  symlinkSync("index.html", join(dist, "alias"));
  assert.throws(check, /Elemento non consentito/);
});

test("configurazione vincolata a main, CSP precisa e ricontrollo SHA dopo l'iniezione", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "charthub-config-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync("dist", join(cwd, "dist"), { recursive: true });
  const url = "https://aaaaaaaaaaaaaaaaaaaa.supabase.co";
  const env = {
    CF_PAGES: "1",
    CF_PAGES_BRANCH: "main",
    CHARTHUB_SUPABASE_URL: url,
    CHARTHUB_PUBLISHABLE_KEY: "sb_publishable_" + "a".repeat(26),
  };
  const run = (mode, patch) =>
    execFileSync(process.execPath, [script, mode], {
      cwd,
      env: { ...env, ...patch },
      stdio: "pipe",
    });
  for (const patch of [
    { CF_PAGES_BRANCH: "preview" },
    { CHARTHUB_SUPABASE_URL: url + ".invalid" },
    { CHARTHUB_PUBLISHABLE_KEY: "private" },
    { CHARTHUB_PUBLISHABLE_KEY: "" },
  ])
    assert.throws(() => run("--configure", patch));
  run("--configure");
  run("--configured");
  assert.ok(
    readFileSync(join(cwd, "dist/_headers"), "utf8").includes(
      "connect-src 'self' " + url,
    ),
  );
  assert.throws(() =>
    run("--configured", {
      CHARTHUB_PUBLISHABLE_KEY: "sb_publishable_" + "b".repeat(26),
    }),
  );
  appendFileSync(join(cwd, "dist/index.html"), "test");
  assert.throws(() => run("--configured"), /Build diversa/);
});
