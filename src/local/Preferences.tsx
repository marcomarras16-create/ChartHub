import { AccountPanel } from "../sync/AccountPanel";
import { ArchivePanel } from "./ArchivePanel";
import { Offline } from "./Offline";
import { useState, type ReactNode } from "react";
import {
  Clock,
  SlidersHorizontal,
  Minus,
  Check,
  type LucideIcon,
} from "lucide-react";
import { periods } from "../market/kraken";
import {
  defaultStyle,
  names,
  type Tool,
  type Book,
  type Style,
} from "../drawing/model";
import type { Library } from "../drawing/useBook";
import { StyleFields } from "../drawing/StyleFields";
import type { ChartProps } from "../chart/options";
import BackupPanel from "./BackupPanel";

function LineSettings({ library, book }: { library: Library; book: Book }) {
  const [type, choose] = useState<Tool>("level");
  const [draft, setDraft] = useState<Style>();
  const [done, saved] = useState(false);
  const style = draft ?? book.defaults[type] ?? defaultStyle(type);
  function setStyle(patch: Partial<Style>) {
    setDraft({ ...style, ...patch });
    saved(false);
  }
  async function save() {
    if (
      await library.commit({
        ...book,
        defaults: { ...book.defaults, [type]: style },
      })
    ) {
      saved(true);
      setDraft(undefined);
    }
  }
  return (
    <Panel icon={Minus} title="Stile predefinito">
      <div className="style-fields">
        <div className="segments">
          {(Object.keys(names) as Tool[]).map((key) => (
            <button
              key={key}
              aria-pressed={type === key}
              onClick={() => {
                choose(key);
                setDraft(undefined);
                saved(false);
              }}
            >
              {key === "level" ? "Linea orizzontale" : names[key]}
            </button>
          ))}
        </div>
        <div className="sample-line" aria-label="Anteprima dello stile">
          <i
            style={{
              borderTop: style.width + "px " + style.dash + " " + style.color,
              transform: type === "trend" ? "rotate(-8deg)" : undefined,
            }}
          />
          {style.labelVisible && <span>Etichetta</span>}
          {type === "level" && style.showPrice && (
            <b style={{ borderColor: style.color }}>USD</b>
          )}
        </div>
        <StyleFields style={style} type={type} setStyle={setStyle} />
        <p>Lo stile si applica ai nuovi disegni di questo tipo.</p>
        <div className="dialog-actions">
          <button className="save" onClick={save}>
            <Check />
            Salva stile
          </button>
          <button onClick={() => setStyle(defaultStyle(type))}>
            Ripristina stile
          </button>
        </div>
        {done && <span role="status">Stile salvato</span>}
      </div>
    </Panel>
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
const overlays = [
  ["grid", "Griglia"],
  ["volume", "Volume"],
  ["showPmc", "PMC attuale"],
  ["showSimulation", "PMC simulato"],
  ["showMarkers", "Marcatori BUY e SELL"],
  ["expanded", "Riepilogo portafoglio"],
] as const;
export default function Preferences({
  options,
  change,
  library,
}: ChartProps & { library: Library }) {
  const book = library.history?.current;
  return (
    <div className="columns preferences">
      <div className="settings-stack">
        <Panel icon={SlidersHorizontal} title="Grafico">
          <div className="row">
            Tema
            <div className="segments" role="group" aria-label="Tema">
              {(["dark", "light", "system"] as const).map((theme, i) => (
                <button
                  key={theme}
                  aria-pressed={options.theme === theme}
                  onClick={() => change({ theme })}
                >
                  {["Scuro", "Chiaro", "Sistema"][i]}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            Scala prezzi
            <div className="segments" role="group" aria-label="Scala prezzi">
              <button
                aria-pressed={!options.log}
                onClick={() => change({ log: false })}
              >
                Lineare
              </button>
              <button
                aria-pressed={options.log}
                onClick={() => change({ log: true })}
              >
                Logaritmica
              </button>
            </div>
          </div>
          <label className="row">
            Fuso orario
            <select
              value={options.zone}
              onChange={(e) =>
                change({
                  zone: e.target.value === "UTC" ? "UTC" : "Europe/Rome",
                })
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
          <label className="row overlay-option">
            Disegni
            <input
              type="checkbox"
              role="switch"
              checked={!!book && !book.hidden}
              disabled={!book}
              onChange={() =>
                book && void library.commit({ ...book, hidden: !book.hidden })
              }
            />
          </label>
        </Panel>
        <BackupPanel />
        <ArchivePanel />
      </div>
      <div className="settings-stack">
        {book && <LineSettings library={library} book={book} />}
        {library.error && <p role="alert">{library.error}</p>}
        <Panel icon={Clock} title="Intervalli rapidi">
          <p>Scegli da 1 a 5 intervalli per gli schermi piccoli.</p>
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
        <AccountPanel />
        <Offline />
      </div>
    </div>
  );
}
