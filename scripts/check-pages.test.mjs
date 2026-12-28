import { test } from "node:test";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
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
