import {
  palette,
  ratios,
  retracement,
  type Anchor,
  type Tool,
  type Style,
} from "./model";
export function StyleFields({
  style,
  type,
  setStyle,
  editing,
}: {
  editing?: boolean;
  style: Style;
  type: Tool;
  setStyle: (patch: Partial<Style>) => void;
}) {
  const level = type === "level";
  return (
    <>
      <div className="field">
        Colore
        <div className="swatches">
          {palette.map((color, i) => (
            <button
              type="button"
              key={color}
              aria-label={["Verde", "Rosso", "Blu", "Arancione", "Bianco"][i]}
              aria-pressed={style.color === color}
              onClick={() => setStyle({ color })}
            >
              <i style={{ background: color }} />
            </button>
          ))}
          <input
            aria-label="Colore personalizzato"
            type="color"
            value={style.color}
            onChange={(e) => setStyle({ color: e.target.value })}
          />
        </div>
      </div>
      {type !== "note" && (
        <>
          <div className="field">
            Spessore
            <div className="segments">
              {([1, 2, 3] as const).map((width) => (
                <button
                  type="button"
                  key={width}
                  aria-pressed={style.width === width}
                  onClick={() => setStyle({ width })}
                >
                  {width} px
                </button>
              ))}
            </div>
          </div>
          <div className="segments">
            {(["solid", "dashed", "dotted"] as const).map((dash, i) => (
              <button
                type="button"
                key={dash}
                aria-pressed={style.dash === dash}
                onClick={() => setStyle({ dash })}
              >
                <i
                  style={{ borderTopStyle: dash, borderTopColor: style.color }}
                />
                {["Continuo", "Tratteggiato", "Puntinato"][i]}
              </button>
            ))}
          </div>
        </>
      )}
      {type === "rectangle" && (
        <label className="field">
          Opacità · {style.opacity}%
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={style.opacity}
            onChange={(event) =>
              setStyle({ opacity: event.target.valueAsNumber })
            }
          />
        </label>
      )}
      {type === "fib" && !editing && (
        <FibLevels style={style} setStyle={setStyle} />
      )}
      {level && (
        <label className="field">
          Prezzo sull’asse
          <input
            type="checkbox"
            checked={style.showPrice}
            onChange={(e) => setStyle({ showPrice: e.target.checked })}
          />
        </label>
      )}
      {(level || type === "trend") && (
        <label className="field">
          Etichetta
          <input
            type="checkbox"
            checked={style.labelVisible}
            onChange={(e) => setStyle({ labelVisible: e.target.checked })}
          />
        </label>
      )}
    </>
  );
}
export function FibLevels({
  style,
  setStyle,
  anchors,
}: {
  style: Style;
  setStyle: (patch: Partial<Style>) => void;
  anchors?: Anchor[];
}) {
  return (
    <>
      {ratios.map((r) => {
        const chosen = style.levels!.includes(r);
        return (
          <label key={r} className="field">
            <span>{r.replace(".", ",")}%</span>
            <span>
              {anchors &&
                retracement(anchors[0]!, anchors[1]!, r).replace(".", ",") +
                  " USD"}
            </span>
            <input
              type="checkbox"
              aria-label={"Livello " + r.replace(".", ",") + "%"}
              checked={chosen}
              disabled={chosen && style.levels!.length === 1}
              onChange={() =>
                setStyle({
                  levels: ratios.filter((v) =>
                    v === r ? !chosen : style.levels!.includes(v),
                  ),
                })
              }
            />
          </label>
        );
      })}
    </>
  );
}
