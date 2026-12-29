import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function shell(): Plugin {
  return {
    name: "charthub-offline",
    apply: "build",
    writeBundle(output, bundle) {
      const dir = output.dir!;
      const assets = [
        "index.html",
        "icon.svg",
        "icon-180.png",
        "icon-192.png",
        "icon-512.png",
        "manifest.webmanifest",
        "NOTICE.txt",
        "lightweight-charts-LICENSE.txt",
        "lightweight-charts-NOTICE.txt",
        ...Object.keys(bundle)
          .filter(
            (file) => file.startsWith("assets/") && /\.(css|js)$/.test(file),
          )
          .sort(),
      ];
      const worker = readFileSync("pwa/worker.js", "utf8");
      const hash = createHash("sha256").update(worker);
      for (const asset of assets)
        hash.update(asset).update(readFileSync(join(dir, asset)));
      writeFileSync(
        join(dir, "sw.js"),
        worker
          .replace("__VERSION__", hash.digest("hex"))
          .replace("__ASSETS__", JSON.stringify(assets)),
      );
    },
  };
}
export default defineConfig({
  base: "./",
  plugins: [react(), shell()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "auth", test: /node_modules\/@supabase\// },
            { name: "schema", test: /node_modules\/zod\// },
            {
              name: "chart",
              test: /node_modules\/(lightweight-charts|fancy-canvas)\//,
            },
          ],
        },
      },
    },
  },
});
