import { StrictMode, useState, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ChartNoAxesCombined,
  Wallet,
  Settings,
  Layers,
  TrendingUp,
  MessageSquare,
  Ruler,
  Ellipsis,
  Undo2,
  ChevronDown,
  Calculator,
  List,
  Database,
  SlidersHorizontal,
  Bitcoin,
  type LucideIcon,
} from "lucide-react";
import { route, pages, candles } from "./demo";
import "./style.css";

const navigation = {
  grafico: [ChartNoAxesCombined, "Grafico"],
  portafoglio: [Wallet, "Portafoglio"],
  impostazioni: [Settings, "Impostazioni"],
} as const;
const tools: [LucideIcon, string][] = [
  [Layers, "Livello"],
  [TrendingUp, "Trend"],
  [MessageSquare, "Nota"],
  [Ruler, "Misura"],
  [Ellipsis, "Altro"],
  [Undo2, "Annulla"],
];

function Figure() {
  return (
    <figure aria-label="Anteprima statica BTC/USD con dati dimostrativi">
      <div className="plot">
        <svg
          viewBox="0 0 136 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {candles.map(({ from, to }, i) => (
            <g key={i} stroke={to < from ? "var(--mint)" : "var(--red)"}>
              <path
                strokeWidth=".13"
                d={`M${i + 1} ${Math.min(from, to) - 1 - (i % 3)} V${Math.max(from, to) + 1 + (i % 3)}`}
              />
              <path strokeWidth=".68" d={`M${i + 1} ${from} V${to}`} />
            </g>
          ))}
        </svg>
        {[
          "82.000",
          "80.000",
          "78.000",
          "76.000",
          "74.000",
          "72.000",
          "70.000",
          "68.000",
          "66.000",
          "64.000",
          "62.000",
        ].map((price, i) => (
          <span key={price} style={{ top: i * 10 + "%" }}>
            {price}
          </span>
        ))}
        <div className="guide">
          <b>76.000</b>
        </div>
      </div>
      <figcaption>
        {["1 Ott", "15 Ott", "29 Ott", "12 Nov", "26 Nov", "10 Dic"].map(
          (date) => (
            <span key={date}>{date}</span>
          ),
        )}
      </figcaption>
    </figure>
  );
}
function Metrics() {
  return (
    <div className="metrics">
      {["PMC BTC", "Valore posizione", "P/L"].map((label) => (
        <div key={label}>
          {label}
          <strong>—</strong>
        </div>
      ))}
    </div>
  );
}
function Chart() {
  return (
    <section className="chart" aria-label="Grafico">
      <div className="periods">
        {["15m", "1h", "4h", "1D", "1W", "1M"].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <Figure />
      <div className="tools" aria-label="Strumenti in anteprima">
        {tools.map(([Icon, label]) => (
          <button key={label} disabled>
            <Icon />
            {label}
          </button>
        ))}
      </div>
      <details open>
        <summary>
          <Wallet />
          Portafoglio
          <ChevronDown />
        </summary>
        <div className="strip">
          <Metrics />
          <a href="#portafoglio">Apri portafoglio</a>
        </div>
      </details>
    </section>
  );
}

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
function Portfolio() {
  return (
    <div className="columns">
      <Panel icon={Wallet} title="Riepilogo">
        <Metrics />
        <p>Nessuna posizione registrata.</p>
      </Panel>
      <Panel icon={Calculator} title="Simula acquisto">
        <p>Simulatore non disponibile in questa anteprima.</p>
        <div className="row">
          PMC BTC stimato<strong>—</strong>
        </div>
      </Panel>
      <Panel icon={List} title="Operazioni">
        <p>Nessuna operazione da mostrare.</p>
      </Panel>
    </div>
  );
}
function Preferences() {
  return (
    <div className="columns">
      <Panel icon={SlidersHorizontal} title="Grafico">
        {["Tema", "Intervallo", "Fuso orario"].map((name, i) => (
          <div className="row" key={name}>
            {name}
            <b>{["Scuro", "1D", "Europa/Roma"][i]}</b>
          </div>
        ))}
      </Panel>
      <Panel icon={Database} title="Dati e backup">
        <p>
          Solo dati dimostrativi. Salvataggio locale e backup non ancora
          disponibili.
        </p>
      </Panel>
    </div>
  );
}
function App() {
  const [page, setPage] = useState(() => route(location.hash));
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
      <main>
        <div className="heading">
          <h1>
            {page === "grafico" ? (
              <>
                <span>$76.000</span>
                <small>+2,14%</small>
              </>
            ) : (
              navigation[page][1]
            )}
          </h1>
          <span className="badge">Dati dimostrativi</span>
        </div>
        {page === "grafico" ? (
          <Chart />
        ) : page === "portafoglio" ? (
          <Portfolio />
        ) : (
          <Preferences />
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
