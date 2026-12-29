import { AuthClient } from "@supabase/auth-js";
import { configuration, privateFetch } from "./transport";

const target = new URL("./?recovery=1", location.href);
type Route = { code?: string; invalid?: boolean };

// Il ritorno deve precedere anche la costruzione del client ordinario.
// Restare nella pagina isolata dopo reload, senza codice nella cronologia.
function capture(): Route | undefined {
  const query = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.slice(1));
  const unsafe = [
    "access_token",
    "refresh_token",
    "error",
    "error_code",
    "error_description",
    "token_hash",
  ].some((k) => query.has(k) || fragment.has(k));
  if (
    !unsafe &&
    !query.has("recovery") &&
    !query.has("code") &&
    !fragment.has("code") &&
    fragment.get("type") !== "recovery" &&
    query.get("type") !== "recovery"
  )
    return;
  const validPath = location.pathname === target.pathname;
  history.replaceState(null, "", target);
  const codes = query.getAll("code");
  if (unsafe || !validPath || fragment.has("code") || codes.length > 1)
    return { invalid: true };
  if (!codes.length)
    return query.get("recovery") === "1" ? {} : { invalid: true };
  const code = codes[0]!;
  return /^[a-zA-Z0-9._~-]{1,512}$/.test(code) ? { code } : { invalid: true };
}
export const recoveryRoute = capture();

// Auth JS usa lo slot fisso "-code-verifier" per i redirect esatti
// senza flow id. Solo questo valore può attraversare una navigazione.
// Sessione, token e canale SDK hanno una vita limitata alla singola pagina.
export function recoveryClient() {
  const config = configuration();
  if (
    !config ||
    !globalThis.crypto?.subtle ||
    typeof crypto.randomUUID !== "function" ||
    typeof crypto.getRandomValues !== "function" ||
    typeof TextEncoder === "undefined"
  )
    return;
  const storageKey = "chart-reset-" + crypto.randomUUID();
  const slot = storageKey + "-code-verifier";
  const pending = "chart-pkce-" + new URL(config.url).hostname;
  const memory = new Map<string, string>();
  window.addEventListener("pagehide", () => memory.clear(), { once: true });
  const client = new AuthClient({
    url: config.url + "/auth/v1",
    headers: { apikey: config.key },
    fetch: privateFetch,
    flowType: "pkce",
    detectSessionInUrl: false,
    autoRefreshToken: false,
    storageKey,
    // L’SDK richiede true per usare lo storage personalizzato in RAM.
    persistSession: true,
    storage: {
      getItem: (key) => memory.get(key) ?? null,
      setItem(key, value) {
        memory.set(key, value);
      },
      removeItem(key) {
        memory.delete(key);
      },
    },
  });
  function read() {
    const raw = localStorage.getItem(pending);
    if (!raw) return;
    let saved;
    try {
      saved = JSON.parse(raw);
    } catch {
      localStorage.removeItem(pending);
      return;
    }
    if (
      !Number.isFinite(saved?.expires) ||
      saved.expires <= Date.now() ||
      typeof saved.value !== "string" ||
      !saved.value.endsWith("/recovery")
    ) {
      localStorage.removeItem(pending);
      return;
    }
    return saved.value as string;
  }
  async function send(email: string) {
    // Verificare che il profilo consenta di conservare il verifier prima di inviare.
    localStorage.setItem(storageKey, "1");
    localStorage.removeItem(storageKey);
    const { error } = await client.resetPasswordForEmail(email, {
      redirectTo: target.href,
    });
    const serialized = memory.get(slot);
    memory.clear();
    if (error || !serialized) throw new Error();
    const value: unknown = JSON.parse(serialized);
    if (typeof value !== "string" || !value.endsWith("/recovery"))
      throw new Error();
    localStorage.setItem(
      pending,
      JSON.stringify({ value, expires: Date.now() + 3600000 }),
    );
  }
  async function exchange(code: string) {
    const value = read();
    if (!value) return false;
    memory.set(slot, JSON.stringify(value));
    const { data, error } = await client.exchangeCodeForSession(code);
    if (
      error ||
      !data.session ||
      !("redirectType" in data) ||
      data.redirectType !== "recovery"
    ) {
      memory.clear();
      throw new Error();
    }
    if (read() === value) localStorage.removeItem(pending);
    return true;
  }
  async function close() {
    try {
      await client.signOut({ scope: "local" });
    } finally {
      memory.clear();
    }
  }
  async function update(password: string) {
    const { error } = await client.updateUser({ password });
    if (error) throw error;
    await close().catch(() => {});
  }
  return { send, exchange, update, close };
}
