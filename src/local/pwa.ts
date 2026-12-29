/// <reference types="vite/client" />
import { flushSettings } from "./database";
import { useSyncExternalStore } from "react";

type Install = Event & { prompt: () => Promise<unknown> };
type State = {
  status: "waiting" | "ready" | "unavailable" | "preparing";
  install?: Install;
  checking?: boolean;
  message?: string;
};
let state: State = { status: "preparing" };
const listeners = new Set<() => void>();
function publish(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function usePwa() {
  return useSyncExternalStore(subscribe, () => state);
}
let current: ServiceWorkerRegistration | undefined;
export async function checkUpdates() {
  if (!current) return;
  publish({ checking: true, message: undefined });
  try {
    await current.update();
    if (!current.installing && !current.waiting)
      publish({ message: "Versione aggiornata." });
  } catch {
    publish({ message: "Verifica non disponibile. Riprova in rete." });
  } finally {
    publish({ checking: false });
  }
}
function track(registration: ServiceWorkerRegistration) {
  current = registration;
  function update() {
    if (registration.waiting && registration.active)
      publish({ status: "waiting", message: undefined });
    else if (registration.active) publish({ status: "ready" });
    else if (!registration.installing && !registration.waiting)
      publish({ status: "unavailable" });
  }
  function watch() {
    const worker = registration.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "redundant" && registration.active)
        publish({
          message: "Aggiornamento incompleto. Mantieni la versione attuale.",
        });
      update();
    });
    update();
  }
  registration.addEventListener("updatefound", watch);
  watch();
  void navigator.serviceWorker.ready.then(update);
}
export function startPwa() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
    publish({ status: "unavailable" });
    return;
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    publish({ install: event as Install });
  });
  window.addEventListener("appinstalled", () =>
    publish({ install: undefined }),
  );
  void navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .then(track)
    .catch(() => publish({ status: "unavailable" }));
}
export async function install() {
  const event = state.install;
  publish({ install: undefined });
  try {
    await event?.prompt();
  } catch {
    publish({ message: "Usa il menu di installazione del browser." });
  }
}

export async function activateUpdate() {
  const worker = current?.waiting;
  if (
    !worker ||
    !confirm(
      "Hai salvato tutte le modifiche? ChartHub verrà riaperto. Le simulazioni temporanee andranno perse.",
    )
  )
    return;
  await flushSettings();
  function stop() {
    navigator.serviceWorker.removeEventListener("controllerchange", reload);
    navigator.serviceWorker.removeEventListener("message", message);
  }
  function reload() {
    stop();
    location.reload();
  }
  function message(event: MessageEvent) {
    if (event.data === "other-tabs") {
      stop();
      publish({ message: "Chiudi le altre schede di ChartHub e riprova." });
    }
  }
  navigator.serviceWorker.addEventListener("message", message);
  navigator.serviceWorker.addEventListener("controllerchange", reload);
  worker.postMessage("apply-update");
}
