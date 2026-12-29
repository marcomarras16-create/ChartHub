import { recoveryRoute } from "./recovery";
import { useSyncExternalStore } from "react";
import { type Session } from "@supabase/auth-js";
import { snapshot, restore, type Snapshot } from "../local/restore";
import { database } from "../local/database";
import { localChange, refreshed, notify } from "../local/events";
import {
  changes,
  combine,
  type Remote,
  type Choice,
  type Payload,
} from "./merge";
import { client, configuration } from "./transport";

type Review = {
  before: Snapshot;
  remote: Remote | null;
  first: boolean;
  base: Remote | null;
};
type Status =
  | "Solo locale"
  | "Da attivare"
  | "Sincronizzato"
  | "Sincronizzazione in corso"
  | "Offline"
  | "Conflitto"
  | "Errore"
  | "Anteprima"
  | "In attesa";
type State = {
  status: Status;
  email?: string;
  last?: number;
  pending: number;
  review?: Review;
  detail?: string;
  blocked?: boolean;
  linked?: boolean;
};
const config = recoveryRoute ? undefined : configuration();
export const cloud = config && client(config);
let state: State = { status: "Solo locale", pending: 0 };
const listeners = new Set<() => void>();
function watch(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useSync() {
  return useSyncExternalStore(watch, () => state);
}
function publish(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
let session: Session | null = null;
let timer: number | undefined,
  running = false,
  repeat = false,
  failures = 0,
  generation = 0;
let channel: BroadcastChannel | undefined;
function schedule(ms = 20000) {
  window.clearTimeout(timer);
  if (session && !document.hidden)
    timer = window.setTimeout(() => void run(), ms);
}
function identify(next: Session | null) {
  if (next?.user.id === session?.user.id) {
    session = next;
    return;
  }
  session = next;
  generation++;
  failures = 0;
  window.clearTimeout(timer);
  publish({
    email: next?.user.email,
    status: next ? "Da attivare" : "Solo locale",
    pending: 0,
    review: undefined,
    detail: undefined,
    blocked: false,
    last: undefined,
    linked: false,
  });
  if (next) schedule(10);
}
export async function logout() {
  if (!cloud) return;
  identify(null);
  await cloud.auth.signOut({ scope: "local" });
}
type Decision = { review: Review; choice?: Choice; prefs: Choice };
export function cancelReview() {
  publish({
    review: undefined,
    status: state.linked ? "In attesa" : "Da attivare",
  });
}
function sameVersion(a: Snapshot, b: Snapshot) {
  return (
    a.link?.tag === b.link?.tag &&
    a.revisions.every((x, i) => x === b.revisions[i])
  );
}
async function cycle(
  manual: boolean,
  decision: Decision | undefined,
  epoch: number,
) {
  if (!session || !cloud || !config || epoch !== generation) return;
  const uid = session.user.id;
  const owner = config.url + "/" + uid;
  const active = () => {
    if (epoch !== generation) throw new Error();
  };
  const before = await snapshot();
  active();
  const { link, data } = before;
  if (link && link.owner !== owner) {
    publish({
      status: "Errore",
      blocked: true,
      detail:
        "Archivio associato a un altro account. Esci e usa un profilo del browser separato.",
      review: undefined,
    });
    return;
  }
  const pending =
    link && before.queued ? changes(link.base?.payload.data, data) : 0;
  publish({ pending, last: link?.last, linked: !!link });
  if (!navigator.onLine) {
    publish({ status: "Offline" });
    return;
  }
  if (!link && !manual && !state.review) {
    publish({ status: "Da attivare" });
    return;
  }
  if (state.review && !manual) {
    publish({ status: state.review.first ? "Anteprima" : "Conflitto" });
    return;
  }
  if (document.querySelector("dialog[open],.drawing-active,.trade-picker")) {
    publish({ status: "In attesa" });
    schedule(2000);
    return;
  }
  if (manual || pending)
    publish({ status: "Sincronizzazione in corso", detail: undefined });
  // Verifica l'identità sul server prima di legare l'archivio a una sessione.
  if (!link) {
    const {
      data: { user },
      error,
    } = await cloud.auth.getUser();
    if (error || user?.id !== uid) throw new Error();
  }
  active();
  let base = link?.base ?? null;
  const remote = await cloud.pull(uid, base);
  active();
  // Una risposta PATCH/POST può andare persa dopo il commit. Riconoscere
  // la propria scrittura anche se nel frattempo è cambiato un altro record.
  if (link?.flight && remote) {
    const id = link.flight.payload.receipts![0]!;
    if (remote.payload.receipts?.includes(id)) base = link.flight;
    else if (remote.revision - link.flight.revision >= 64) {
      publish({
        status: "Conflitto",
        detail:
          "Conferma remota incerta dopo molte revisioni. Esporta il backup e verifica gli archivi prima del ripristino.",
      });
      return;
    }
  }
  const first = !base;
  const review = { before, remote, first, base };
  const confirmed =
    decision &&
    sameVersion(before, decision.review.before) &&
    remote?.revision === decision.review.remote?.revision;
  const plan = combine(
    data,
    remote,
    base,
    confirmed ? decision.choice : undefined,
    confirmed ? decision.prefs : undefined,
  );
  if (
    (!confirmed && (!link || (first && remote) || decision)) ||
    (!confirmed && plan.duplicates.length) ||
    (plan.conflicts.length && !(confirmed && decision.choice)) ||
    !plan.payload
  ) {
    publish({
      review,
      status:
        plan.error || plan.conflicts.length || plan.duplicates.length
          ? "Conflitto"
          : "Anteprima",
      detail:
        decision && !confirmed
          ? "I dati sono cambiati. Ricontrolla l’anteprima."
          : plan.error,
    });
    return;
  }
  const payload: Payload = plan.payload;
  const send = !remote || changes(remote.payload.data, payload.data) > 0;
  const apply =
    changes(data, payload.data) > 0 ||
    data.ledger.some(
      (t, i) =>
        t.stableSequence !== payload.data.ledger[i]?.stableSequence ||
        t.id !== payload.data.ledger[i]?.id,
    );
  const backup = !!confirmed;
  if (document.querySelector("dialog[open],.drawing-active,.trade-picker")) {
    publish({ status: "In attesa" });
    schedule(1500);
    return;
  }
  if (send)
    payload.receipts = [
      crypto.randomUUID(),
      ...(remote?.payload.receipts ?? []),
    ].slice(0, 64);
  const flight = send
    ? { revision: (remote?.revision ?? 0) + 1, payload }
    : undefined;
  const tag = crypto.randomUUID();
  const last = send ? link?.last : Date.now();
  await restore(before, payload.data, {
    link: { owner, base: remote, flight, last, tag },
    pending: send,
    backup,
    remote: remote?.payload.data,
    apply,
  });
  if (apply) channel?.postMessage("received");
  active();
  publish({
    review: undefined,
    linked: true,
    detail: undefined,
    pending: send ? changes(remote?.payload.data, payload.data) : 0,
  });
  if (send) {
    const written = await cloud.push(uid, remote, payload);
    active();
    const after = await snapshot();
    active();
    if (after.link?.tag !== tag) throw new Error();
    const remaining = changes(written.payload.data, after.data);
    await restore(after, after.data, {
      link: {
        owner,
        base: written,
        tag: crypto.randomUUID(),
        last: Date.now(),
      },
      pending: remaining > 0,
      apply: false,
    });
    if (remaining) repeat = true;
  }
  active();
  failures = 0;
  publish({
    status: repeat ? "In attesa" : "Sincronizzato",
    pending: repeat ? state.pending : 0,
    last: Date.now(),
  });
  schedule();
}
export async function run(manual = false, decision?: Decision) {
  if (!session) return;
  if (running) {
    repeat = true;
    return;
  }
  running = true;
  const epoch = generation;
  try {
    const task = () => cycle(manual, decision, epoch);
    if (navigator.locks) await navigator.locks.request("chart-sync", task);
    else await task();
  } catch {
    if (epoch === generation) {
      publish({
        status: navigator.onLine ? "Errore" : "Offline",
        detail:
          "Sincronizzazione sospesa. I dati locali restano disponibili. Nuovo tentativo automatico.",
        review: undefined,
      });
      schedule(Math.min(180000, 2000 * 2 ** failures++));
    }
  } finally {
    running = false;
    if (repeat) {
      repeat = false;
      schedule(300);
    }
  }
}
export function startSync() {
  if (!cloud) return;
  cloud.auth.onAuthStateChange((_event, next) => identify(next));
  const wake = () => {
    if (!document.hidden) schedule(30);
  };
  window.addEventListener("online", wake);
  window.addEventListener("pageshow", wake);
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("offline", () => {
    if (session) publish({ status: "Offline" });
  });
  window.addEventListener(localChange, () => {
    if (!session) return;
    if (running) repeat = true;
    if (state.review) cancelReview();
    if (state.linked)
      publish({ status: navigator.onLine ? "In attesa" : "Offline" });
    schedule(400);
  });
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel("chart-sync");
    channel.onmessage = () => {
      notify(refreshed);
      wake();
    };
  }
}
export async function copyBefore(key: string) {
  const db = await database();
  return db.get("recovery", key);
}
