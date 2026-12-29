import { recoveryRoute } from "./sync/recovery";
import { Recovery } from "./sync/RecoveryPage";
import { startSync } from "./sync/engine";
import { refreshed } from "./local/events";
import { startPwa, usePwa, activateUpdate } from "./local/pwa";
import {
  StrictMode,
  useState,
  useEffect,
  lazy,
  Suspense,
  useRef,
  useLayoutEffect,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import { ChartNoAxesCombined, Wallet, Settings, Bitcoin } from "lucide-react";
import { route, pages } from "./routes";
import { useFullscreen } from "./chart/useFullscreen";
import { MarketChart } from "./chart/MarketChart";
import { readOptions, type Options } from "./chart/options";

import { useBook } from "./drawing/useBook";
import {
  readSettings,
  writeSettings,
  type Settings as SavedSettings,
} from "./local/database";
import "./style.css";
import "./drawing/drawing.css";
import "./ledger/ledger.css";
import "./simulation/simulation.css";
import "./local/local.css";
import { useSimulation } from "./simulation/useSimulation";
import { Portfolio } from "./ledger/Portfolio";
import { LedgerEditor } from "./ledger/Editor";
import { useLedger } from "./ledger/useLedger";
import { watchMarket, type Market } from "./market/feed";

const Preferences = lazy(() => import("./local/Preferences"));
const systemTheme = window.matchMedia("(prefers-color-scheme: light)");
function subscribe(callback: () => void) {
  systemTheme.addEventListener("change", callback);
  return () => systemTheme.removeEventListener("change", callback);
}
const navigation = {
  grafico: [ChartNoAxesCombined, "Grafico"],
  portafoglio: [Wallet, "Portafoglio"],
  impostazioni: [Settings, "Impostazioni"],
} as const;
function App({ saved }: { saved?: SavedSettings }) {
  const library = useBook();
  const pwa = usePwa();
  const [options, setOptions] = useState(() => saved?.options ?? readOptions());
  const systemLight = useSyncExternalStore(
    subscribe,
    () => systemTheme.matches,
  );
  const light =
    options.theme === "system" ? systemLight : options.theme === "light";
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", light ? "#f3f7fa" : "#060f18");
  }, [light]);
  const current = useRef(options);
  const revision = useRef(saved?.revision ?? 0);
  const [failed, setFailed] = useState(!saved);
  useEffect(() => {
    function reload() {
      void readSettings()
        .then((saved) => {
          if (saved.revision > revision.current) {
            revision.current = saved.revision;
            current.current = saved.options;
            setOptions(saved.options);
          }
        })
        .catch(() => setFailed(true));
    }
    window.addEventListener(refreshed, reload);
    return () => window.removeEventListener(refreshed, reload);
  }, []);
  function change(patch: Partial<Options>) {
    const next = { ...current.current, ...patch };
    current.current = next;
    setOptions(next);
    if (!failed)
      void writeSettings({ options: next, revision: revision.current++ }).catch(
        () => setFailed(true),
      );
  }
  const [page, setPage] = useState(() => route(location.hash));
  const fullscreen = useFullscreen(page === "grafico");
  const [feed, setFeed] = useState<{
    period: Options["period"];
    market: Market;
  }>();
  const [attempt, retry] = useState(0);
  const period = options.period;
  const enabled = page !== "impostazioni";
  useEffect(() => {
    if (enabled)
      return watchMarket(period, (market) => setFeed({ period, market }));
  }, [period, attempt, enabled]);
  const account = useLedger(
    feed?.period === period ? feed.market : { status: "Connessione" },
    options.zone,
  );
  const simulation = useSimulation(account.instrument, account.position);
  useEffect(() => {
    function navigate() {
      setPage(route(location.hash));
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  return (
    <>
      <header>
        <div className="brand">
          <img src="./icon.svg" alt="" />
          ChartHub
        </div>
        <div className="pair">
          <Bitcoin />
          BTC/USD
        </div>
        <nav aria-label="Principale">
          {pages.map((key) => {
            const [Icon, label] = navigation[key];
            return (
              <a
                key={key}
                href={"#" + key}
                aria-current={page === key ? "page" : undefined}
              >
                <Icon />
                {label}
              </a>
            );
          })}
        </nav>
      </header>
      {pwa.status === "waiting" && (
        <div className="update-ready">
          Nuova versione disponibile. Salva le modifiche.{" "}
          <button onClick={activateUpdate}>Aggiorna e riapri</button>
          {pwa.message}
        </div>
      )}
      <main key={page}>
        {failed && (
          <p role="alert">
            Preferenze non salvate. Controlla lo spazio e ricarica se hai
            modificato i dati in un’altra scheda.
          </p>
        )}
        {page !== "grafico" && (
          <div className="heading">
            <h1>{navigation[page][1]}</h1>
          </div>
        )}
        {page === "grafico" ? (
          <MarketChart
            key={options.period}
            fullscreen={fullscreen}
            light={light}
            account={account}
            simulation={simulation}
            retry={() => retry((n) => n + 1)}
            library={library}
            options={options}
            change={change}
          />
        ) : page === "portafoglio" ? (
          <Portfolio
            account={account}
            simulation={simulation}
            show={() => {
              change({ showSimulation: true });
              location.hash = "grafico";
            }}
          />
        ) : (
          <Suspense fallback={<p>Caricamento…</p>}>
            <Preferences options={options} change={change} library={library} />
          </Suspense>
        )}
      </main>
      <LedgerEditor account={account} />
    </>
  );
}
startPwa();
const root = createRoot(document.getElementById("root")!);
if (recoveryRoute) root.render(<Recovery route={recoveryRoute} />);
else {
  startSync();
  void readSettings()
    .catch(() => undefined)
    .then((saved) =>
      root.render(
        <StrictMode>
          <App saved={saved} />
        </StrictMode>,
      ),
    );
}
