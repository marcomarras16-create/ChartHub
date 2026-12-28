import { load, save, type Snapshot } from "./cache";
import {
  appendUpdate,
  fetchHistory,
  intervals,
  isCurrent,
  parseUpdates,
  subscription,
  type Period,
} from "./kraken";

export type Status =
  | "Connessione"
  | "Live"
  | "Riconnessione"
  | "Offline"
  | "Errore"
  | "In pausa"
  | "In ritardo";
export type Market = {
  period?: Period;
  snapshot?: Snapshot;
  source?: "Cache" | "REST" | "WS";
  status: Status;
  cacheError?: boolean;
  historyError?: boolean;
};

export function watchMarket(period: Period, publish: (next: Market) => void) {
  let state: Market = { period, status: "Connessione" };
  let disposed = false;
  let socket: WebSocket | undefined;
  let request: AbortController | undefined;
  let reconnect: number | undefined,
    watchdog: number | undefined,
    poll: number | undefined,
    write: number | undefined;
  let retries = 0,
    failures = 0;
  let lastTrade = 0;
  let synced = false;

  function emit(change: Partial<Market>) {
    if (disposed) return;
    state = { ...state, ...change };
    publish(state);
  }
  function persist() {
    window.clearTimeout(write);
    write = undefined;
    if (state.snapshot && state.source !== "Cache")
      void save(period, state.snapshot).catch(() => emit({ cacheError: true }));
  }
  function accept(snapshot: Snapshot, source: "REST" | "WS") {
    const current = isCurrent(snapshot.bars.at(-1)!, period, Date.now() / 1000);
    emit({
      snapshot,
      source,
      status: !current
        ? "In ritardo"
        : source === "WS"
          ? "Live"
          : "Riconnessione",
    });
    if (source === "REST") persist();
    else write ??= window.setTimeout(persist, 4000);
  }
  void load(period)
    .then((snapshot) => {
      if (!snapshot || disposed) return;
      if (!state.snapshot) emit({ snapshot, source: "Cache" });
      else if (!synced && state.source === "WS") {
        // Lo stream può anticipare la lettura locale in caso di rete REST lenta.
        const bars = state.snapshot.bars.reduce(appendUpdate, snapshot.bars);
        emit({ snapshot: { ...state.snapshot, bars } });
      }
    })
    .catch(() => emit({ cacheError: true }));

  function cancelPoll() {
    window.clearTimeout(poll);
    poll = undefined;
  }
  function planPoll() {
    if (poll !== undefined || request) return;
    if (synced && state.status === "Live") return;
    poll = window.setTimeout(
      () => {
        poll = undefined;
        void refresh();
      },
      Math.min(120000, failures ? 10000 * 2 ** (failures - 1) : 30000),
    );
  }

  async function refresh() {
    if (request || disposed) return;
    cancelPoll();
    const controller = new AbortController();
    request = controller;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      let bars = await fetchHistory(period, controller.signal);
      if (request !== controller) return;
      // Un aggiornamento arrivato durante la richiesta può essere più recente dello snapshot.
      const stream = state.source === "WS" ? state.snapshot : undefined;
      const latest = stream?.bars.at(-1);
      if (latest && latest.time >= bars.at(-1)!.time)
        bars = appendUpdate(bars, latest);
      failures = 0;
      synced = true;
      emit({ historyError: false });
      const streaming =
        state.status === "Live" && stream && bars.at(-1) === latest;
      accept(
        { bars, received: streaming ? stream.received : Date.now() },
        streaming ? "WS" : "REST",
      );
    } catch {
      if (request !== controller) return;
      synced = false;
      failures++;
      emit({
        historyError: true,
        status: state.status === "Live" ? "Live" : "Errore",
      });
    } finally {
      window.clearTimeout(timeout);
      if (request === controller) {
        request = undefined;
        planPoll();
      }
    }
  }

  function disconnect() {
    window.clearTimeout(watchdog);
    const old = socket;
    socket = undefined;
    old?.close();
  }
  function retry() {
    disconnect();
    if (state.status !== "Errore") emit({ status: "Riconnessione" });
    if (synced) planPoll();
    reconnect = window.setTimeout(
      connect,
      Math.min(60000, 5000 * 2 ** retries++),
    );
  }
  function connect() {
    let ws: WebSocket;
    try {
      ws = new WebSocket("wss://ws.kraken.com/v2");
    } catch {
      retry();
      return;
    }
    socket = ws;
    lastTrade = Date.now();
    const timeout = () => {
      window.clearTimeout(watchdog);
      watchdog = window.setTimeout(retry, 15000);
    };
    timeout();
    ws.onopen = () => {
      if (ws === socket) ws.send(subscription(period));
    };
    ws.onerror = ws.onclose = () => {
      if (ws === socket) retry();
    };
    ws.onmessage = (event) => {
      if (ws !== socket) return;
      timeout();
      try {
        const message = JSON.parse(event.data);
        if (message?.method === "subscribe" && message.success && retries > 0)
          void refresh();
        const updates = parseUpdates(message, period);
        if (!updates.length && Date.now() - lastTrade > 60000) {
          retry();
          return;
        }
        for (const update of updates) {
          const previous = state.snapshot?.bars ?? [];
          const bars = appendUpdate(previous, update);
          if (bars === previous) continue;
          const last = previous.at(-1);
          if (last && update.time - last.time > intervals[period] * 60)
            void refresh();
          retries = 0;
          lastTrade = Date.now();
          accept({ bars, received: lastTrade }, "WS");
          if (synced && state.status === "Live") cancelPoll();
        }
      } catch {
        retry();
      }
    };
  }

  function stop() {
    window.clearTimeout(reconnect);
    cancelPoll();
    request?.abort();
    request = undefined;
    disconnect();
    if (write !== undefined) persist();
  }
  const network = (
    navigator as Navigator & {
      connection?: EventTarget & { readonly type?: string };
    }
  ).connection;
  let transport: string | undefined;
  function networkChanged() {
    // Chromium emette change anche per semplici variazioni di latenza o
    // banda. Una riapertura in quel caso interromperebbe il socket sano.
    const next = network?.type;
    if (!next || next === transport || next === "none" || !navigator.onLine)
      return;
    if (state.status !== "Offline" && !document.hidden) resume();
  }
  function resume() {
    transport = network?.type;
    stop();
    synced = false;
    retries = failures = 0;
    if (document.hidden) {
      emit({ status: "In pausa" });
      return;
    }
    if (!navigator.onLine) {
      emit({ status: "Offline" });
      return;
    }
    emit({ status: state.snapshot ? "Riconnessione" : "Connessione" });
    void refresh();
    connect();
  }
  function suspend() {
    stop();
    emit({ status: "In pausa" });
  }
  function restore(event: PageTransitionEvent) {
    if (event.persisted) resume();
  }
  window.addEventListener("pageshow", restore);
  network?.addEventListener("change", networkChanged);
  const events = ["online", "offline"] as const;
  events.forEach((event) => window.addEventListener(event, resume));
  window.addEventListener("pagehide", suspend);
  document.addEventListener("visibilitychange", resume);
  resume();
  return () => {
    disposed = true;
    network?.removeEventListener("change", networkChanged);
    events.forEach((event) => window.removeEventListener(event, resume));
    window.removeEventListener("pageshow", restore);
    window.removeEventListener("pagehide", suspend);
    document.removeEventListener("visibilitychange", resume);
    stop();
  };
}
