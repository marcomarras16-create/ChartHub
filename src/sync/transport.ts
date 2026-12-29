import { AuthClient } from "@supabase/auth-js";
import { parseRemote, type Payload, type Remote } from "./merge";

export function configuration() {
  const [url, key] =
    document
      .querySelector<HTMLMetaElement>("meta[name=chart-sync]")
      ?.content.split(" ") ?? [];
  if (!url || !key) return;
  if (
    location.origin === "https://charthub.pages.dev" &&
    /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) &&
    /^sb_publishable_[\w-]{20,128}$/.test(key)
  )
    return { url, key };
  // Il trasporto di prova è riservato ad un dominio .invalid non risolvibile.
  if (
    location.hostname === "127.0.0.1" &&
    url === "https://chart.invalid" &&
    key === "test"
  )
    return { url, key };
}

export function client(config: { url: string; key: string }) {
  const { url, key } = config;
  const storageKey = "chart-session-" + new URL(url).hostname;
  const privateFetch: typeof fetch = (input, init) =>
    fetch(input, {
      ...init,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: init?.signal ?? AbortSignal.timeout(15000),
    });
  function authClient(persistSession: boolean) {
    return new AuthClient({
      url: url + "/auth/v1",
      headers: { apikey: key },
      storageKey: storageKey + (persistSession ? "" : "-recovery"),
      persistSession,
      autoRefreshToken: persistSession,
      detectSessionInUrl: false,
      fetch: privateFetch,
    });
  }
  const auth = authClient(true);
  async function recovery(email: string, token?: string, password?: string) {
    const ephemeral = authClient(false);
    if (!token) {
      const { error } = await ephemeral.resetPasswordForEmail(email);
      if (error) throw error;
      return;
    }
    const result = await ephemeral.verifyOtp({
      email,
      token,
      type: "recovery",
    });
    if (result.error || !result.data.session) throw new Error();
    try {
      const { error } = await ephemeral.updateUser({ password });
      if (error) throw error;
    } finally {
      await ephemeral.signOut();
    }
  }
  async function request(uid: string, query: string, init?: RequestInit) {
    const {
      data: { session },
    } = await auth.getSession();
    if (!session || session.user.id !== uid) throw new Error();
    const response = await privateFetch(
      url + "/rest/v1/chart_state?owner=eq." + encodeURIComponent(uid) + query,
      {
        ...init,
        headers: {
          apikey: key,
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
      },
    );
    if (!response.ok) throw new Error();
    const rows: unknown = await response.json();
    if (!Array.isArray(rows) || rows.length > 1) throw new Error();
    return rows;
  }
  async function pull(uid: string, base: Remote | null) {
    if (base) {
      const [head] = await request(uid, "&select=revision");
      if (!head || head.revision < base.revision) throw new Error();
      if (head.revision === base.revision) return base;
    }
    const [row] = await request(uid, "&select=revision,payload");
    if (!row && base) throw new Error();
    return row ? parseRemote(row) : null;
  }
  async function push(uid: string, base: Remote | null, payload: Payload) {
    const revision = (base?.revision ?? 0) + 1;
    const [row] = await request(
      uid,
      "&select=revision" + (base ? "&revision=eq." + base.revision : ""),
      {
        method: base ? "PATCH" : "POST",
        body: JSON.stringify({
          owner: base ? undefined : uid,
          revision,
          payload,
        }),
      },
    );
    if (row?.revision !== revision) throw new Error();
    return { revision, payload };
  }
  return { auth, pull, push, recovery };
}
