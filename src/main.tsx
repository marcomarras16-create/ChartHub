import {
  StrictMode,
  useState,
  useEffect,
  lazy,
  Suspense,
  useRef,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ChartNoAxesCombined,
  Wallet,
  Settings,
  SlidersHorizontal,
  Bitcoin,
  type LucideIcon,
} from "lucide-react";
import { route, pages } from "./routes";
import { MarketChart } from "./chart/MarketChart";
import { readOptions, type ChartProps, type Options } from "./chart/options";
import { periods } from "./market/kraken";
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

const BackupPanel = lazy(() => import("./local/BackupPanel"));
const navigation = {
  grafico: [ChartNoAxesCombined, "Grafico"],
  portafoglio: [Wallet, "Portafoglio"],
  impostazioni: [Settings, "Impostazioni"],
} as const;
function Panel({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <h2>
        <Icon />
        {title}
      </h2>
      {children}
    </section>
  );
}
const overlays = [
  ["showPmc", "PMC attuale"],
  ["showSimulation", "PMC simulato"],
  ["showMarkers", "Marcatori BUY e SELL"],
] as const;
function Preferences({ options, change }: ChartProps) {
  return (
    <div className="columns">
      <Panel icon={SlidersHorizontal} title="Grafico">
        <div className="row">
          Intervallo<b>{options.period}</b>
        </div>
        <label className="row">
          Fuso orario
          <select
            value={options.zone}
            onChange={(e) =>
              change({ zone: e.target.value === "UTC" ? "UTC" : "Europe/Rome" })
            }
          >
            <option value="Europe/Rome">Europa/Roma</option>
            <option>UTC</option>
          </select>
        </label>
        {overlays.map(([key, label]) => (
          <label key={key} className="row overlay-option">
            {label}
            <input
              type="checkbox"
              role="switch"
              checked={options[key]}
              onChange={(event) => change({ [key]: event.target.checked })}
            />
          </label>
        ))}
        <p>Intervalli rapidi su mobile · da 1 a 5</p>
        <div className="favorites">
          {periods.map((item) => {
            const chosen = options.quick.includes(item);
            return (
              <button
                key={item}
                aria-pressed={chosen}
                disabled={
                  chosen
                    ? options.quick.length === 1
                    : options.quick.length === 5
                }
                onClick={() =>
                  change({
                    quick: chosen
                      ? options.quick.filter((p) => p !== item)
                      : [...options.quick, item],
                  })
                }
              >
                {item}
              </button>
            );
          })}
        </div>
      </Panel>
      <Suspense fallback={<p>Caricamento backup…</p>}>
        <BackupPanel />
      </Suspense>
    </div>
  );
}
function App({ saved }: { saved?: SavedSettings }) {
  const library = useBook();
  const [options, setOptions] = useState(() => saved?.options ?? readOptions());
  const current = useRef(options);
  const revision = useRef(saved?.revision ?? 0);
  const [failed, setFailed] = useState(!saved);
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
          <Preferences options={options} change={change} />
        )}
      </main>
      <LedgerEditor account={account} />
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
void readSettings()
  .catch(() => undefined)
  .then((saved) =>
    root.render(
      <StrictMode>
        <App saved={saved} />
      </StrictMode>,
    ),
  );
