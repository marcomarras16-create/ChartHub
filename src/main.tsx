import {
  StrictMode,
  useState,
  useEffect,
  useLayoutEffect,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ChartNoAxesCombined,
  Wallet,
  Settings,
  Database,
  SlidersHorizontal,
  Bitcoin,
  type LucideIcon,
} from "lucide-react";
import { route, pages } from "./routes";
import { MarketChart } from "./chart/MarketChart";
import {
  readOptions,
  storeOptions,
  type ChartProps,
  type Options,
} from "./chart/options";
import { periods } from "./market/kraken";
import { useBook } from "./drawing/useBook";
import "./style.css";
import "./drawing/drawing.css";
import "./ledger/ledger.css";
import "./simulation/simulation.css";
import { useSimulation } from "./simulation/useSimulation";
import { Portfolio } from "./ledger/Portfolio";
import { LedgerEditor } from "./ledger/Editor";
import { useLedger } from "./ledger/useLedger";
import { watchMarket, type Market } from "./market/feed";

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
      <Panel icon={Database} title="Dati di mercato">
        <p>
          Cache locale delle ultime 720 candele per intervallo Kraken. Per i
          mesi si usano i giorni UTC disponibili.
        </p>
        <p>
          Il portafoglio è salvato separatamente in questo browser. Cancellare i
          dati del sito elimina anche operazioni, strumenti e quotazioni
          manuali.
        </p>
      </Panel>
    </div>
  );
}
function App() {
  const library = useBook();
  const [options, setOptions] = useState(readOptions);
  function change(patch: Partial<Options>) {
    setOptions((prev) => ({ ...prev, ...patch }));
  }
  useLayoutEffect(() => storeOptions(options), [options]);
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
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
