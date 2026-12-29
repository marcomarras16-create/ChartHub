import { configure, substitutions } from "./configure.mjs";
const patches =
  process.argv[2] === "--configured" ? substitutions(process.env) : {};
// Confronta anche i file nascosti. Non seguire link fuori da dist.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { strict as assert } from "node:assert";
import { join } from "node:path";

function inventory(dir) {
  assert(lstatSync(dir).isDirectory(), "Directory di build non valida");
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const path = join(dir, name);
      const stat = lstatSync(path);
      if (path === join("dist", "assets")) return inventory(path);
      assert(
        stat.isFile() && stat.nlink === 1,
        "Elemento non consentito in dist",
      );
      let bytes = readFileSync(path);
      const pairs = patches[path.replaceAll("\\", "/")];
      if (pairs) {
        let value = bytes.toString();
        for (let i = 0; i < pairs.length; i += 2) {
          assert.equal(
            value.split(pairs[i + 1]).length,
            2,
            "Configurazione assente o duplicata",
          );
          value = value.replace(pairs[i + 1], pairs[i]);
        }
        bytes = Buffer.from(value);
      }
      const digest = createHash("sha256").update(bytes).digest("hex");
      return [digest + "  " + path.replaceAll("\\", "/")];
    });
}

const result = inventory("dist").join("\n") + "\n";
if (process.argv[2] === "--print") process.stdout.write(result);
else {
  const expected = readFileSync(
    new URL("./pages.sha256", import.meta.url),
    "utf8",
  );
  if (result !== expected.replaceAll("\r\n", "\n"))
    throw new Error(
      "Build diversa da quella verificata. Riesaminare dist prima del rilascio.",
    );
  if (process.argv[2] === "--configure") configure();
  console.log("Contenuto di dist verificato.");
}
