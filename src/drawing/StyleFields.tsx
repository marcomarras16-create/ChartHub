import { palette, type Tool, type Style } from "./model";
export function StyleFields({
  style,
  type,
  setStyle,
}: {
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
