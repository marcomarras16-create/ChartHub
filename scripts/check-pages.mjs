// Confronta anche i file nascosti. L'azione Pages segue i link durante l'archiviazione.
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
      const digest = createHash("sha256")
        .update(readFileSync(path))
        .digest("hex");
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
  console.log("Contenuto di dist verificato.");
}
