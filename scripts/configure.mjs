// Solo dopo la verifica della build generica. Nessun input libero in HTML/CSP.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
export function settings(env) {
  const url = env.CHARTHUB_SUPABASE_URL,
    key = env.CHARTHUB_PUBLISHABLE_KEY;
  if (!url && !key) return;
  if (
    (env.CF_PAGES && env.CF_PAGES_BRANCH !== "main") ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url ?? "") ||
    !/^sb_publishable_[a-zA-Z0-9_-]{20,128}$/.test(key ?? "")
  )
    throw new Error("Configurazione pubblica non valida o build di anteprima");
  return { url, key };
}
export function substitutions(env) {
  const config = settings(env);
  if (!config) return {};
  const { url, key } = config;
  const stamp = createHash("sha256")
    .update(url + key)
    .digest("hex");
  return {
    "dist/index.html": [
      'name="chart-sync" content=""',
      'name="chart-sync" content="' + url + " " + key + '"',
    ],
    "dist/_headers": ["connect-src 'self'", "connect-src 'self' " + url],
    "dist/sw.js": [
      "const prefix =",
      "// Config " + stamp + "\nconst prefix =",
      "const version = prefix +",
      'const version = prefix + "' + stamp + '" +',
    ],
  };
}
export function configure() {
  for (const [path, pairs] of Object.entries(substitutions(process.env))) {
    let value = readFileSync(path, "utf8");
    for (let i = 0; i < pairs.length; i += 2) {
      if (value.split(pairs[i]).length !== 2)
        throw new Error("Segnaposto non valido");
      value = value.replace(pairs[i], pairs[i + 1]);
    }
    writeFileSync(path, value);
  }
}
