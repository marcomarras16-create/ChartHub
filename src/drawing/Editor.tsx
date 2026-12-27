import { useLayoutEffect, useRef, useState } from "react";
import { Check, Eye, EyeOff, Lock, LockOpen, Trash2, X } from "lucide-react";
import { dates } from "../chart/engine";
import {
  names,
  palette,
  measurement,
  validDrawing,
  validPrice,
  type Drawing,
  type Style,
  type Anchor,
} from "./model";
import type { DrawingUI } from "./useDrawings";

function List({ ui }: { ui: DrawingUI }) {
  const book = ui.book!;
  return (
    <>
      <button
        className="visibility"
        onClick={() => {
          ui.cancel();
          void ui.library.commit({ ...book, hidden: !book.hidden });
        }}
      >
        {book.hidden ? <Eye /> : <EyeOff />}
        {book.hidden ? "Mostra tutti i disegni" : "Nascondi tutti i disegni"}
      </button>
      {!book.items.length && (
        <p>
          Nessun disegno. Scegli uno strumento sotto il grafico per iniziare.
        </p>
      )}
      {book.items.map((item) => (
        <div key={item.id} className="drawing-entry">
          <button disabled={item.locked} onClick={() => ui.edit(item)}>
            <i style={{ background: item.style.color }} />
            {names[item.type]} · {item.anchors[0]!.priceUsd} USD
            {item.text && <span>{item.text}</span>}
          </button>
          <button
            aria-label={item.hidden ? "Mostra disegno" : "Nascondi disegno"}
            onClick={() => ui.toggle(item, "hidden")}
          >
            {item.hidden ? <EyeOff /> : <Eye />}
          </button>
          <button
            aria-label={item.locked ? "Sblocca" : "Blocca"}
            onClick={() => ui.toggle(item, "locked")}
          >
            {item.locked ? <Lock /> : <LockOpen />}
          </button>
        </div>
      ))}
    </>
  );
}

function Form({
  ui,
  original,
  zone,
}: {
  ui: DrawingUI;
  original: Drawing;
  zone: string;
}) {
  const [draft, setDraft] = useState(original);
  const [asDefault, setDefault] = useState(false);
  const { type, style, anchors } = draft;
  const level = type === "level";
  const valid = validDrawing(draft);
  function setStyle(patch: Partial<Style>) {
    setDraft({ ...draft, style: { ...style, ...patch } });
  }
  function setPoint(index: number, patch: Partial<Anchor>) {
    setDraft({
      ...draft,
      anchors: anchors.map((a, i) => (i === index ? { ...a, ...patch } : a)),
    });
  }
  const existing = ui.book!.items.some((d) => d.id === draft.id);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) void ui.save(draft, asDefault);
      }}
    >
      {type === "note" && (
        <label className="stack">
          Testo della nota
          <textarea
            value={draft.text}
            required
            rows={3}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          />
        </label>
      )}
      {anchors.map((a, i) => {
        const suffix = anchors.length === 1 ? "" : i === 0 ? " A" : " B";
        return (
          <fieldset key={i}>
            {!level && (
              <label className="field">
                Data{suffix} UTC
                <input
                  type="datetime-local"
                  step="1"
                  required
                  value={a.timeUtc.slice(0, 19)}
                  onChange={(e) => {
                    const t = e.target.valueAsNumber;
                    setPoint(i, {
                      timeUtc: Number.isFinite(t)
                        ? new Date(t).toISOString()
                        : "",
                    });
                  }}
                />
              </label>
            )}
            {!level && a.timeUtc && zone !== "UTC" && (
              <small>
                {dates(zone).full.format(Date.parse(a.timeUtc))} · Roma
              </small>
            )}
            <label className="field">
              Prezzo{suffix} USD
              <input
                required
                inputMode="decimal"
                aria-invalid={!validPrice(a.priceUsd)}
                value={a.priceUsd}
                onChange={(e) =>
                  setPoint(i, { priceUsd: e.target.value.replace(",", ".") })
                }
              />
            </label>
            {!validPrice(a.priceUsd) && (
              <small>Prezzo positivo, fino a 8 decimali.</small>
            )}
          </fieldset>
        );
      })}
      {type === "measure" && valid && (
        <p className="result">{measurement(anchors[0]!, anchors[1]!)}</p>
      )}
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
      {type === "trend" && (
        <label className="field">
          Estendi oltre B
          <input
            type="checkbox"
            checked={draft.extend}
            onChange={(e) => setDraft({ ...draft, extend: e.target.checked })}
          />
        </label>
      )}
      {(level || type === "trend") && (
        <>
          <label className="field">
            Etichetta
            <input
              type="checkbox"
              checked={style.labelVisible}
              onChange={(e) => setStyle({ labelVisible: e.target.checked })}
            />
          </label>
          {style.labelVisible && (
            <label className="field">
              Testo
              <input
                value={draft.text}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              />
            </label>
          )}
        </>
      )}
      <label className="field">
        Usa come stile predefinito
        <input
          type="checkbox"
          checked={asDefault}
          onChange={(e) => setDefault(e.target.checked)}
        />
      </label>
      <div className="dialog-actions">
        <button className="save" type="submit" disabled={!valid}>
          <Check />
          Salva
        </button>
        {existing ? (
          <button
            className="delete"
            type="button"
            onClick={() => ui.remove(original)}
          >
            <Trash2 />
            Elimina
          </button>
        ) : (
          <button type="button" onClick={ui.cancel}>
            Annulla
          </button>
        )}
      </div>
    </form>
  );
}

export function Editor({ ui, zone }: { ui: DrawingUI; zone: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const item = ui.editor!;
  return (
    <dialog
      className="drawing-dialog"
      ref={ref}
      aria-labelledby="drawing-title"
      onCancel={ui.cancel}
    >
      <div className="dialog-header">
        <h2 id="drawing-title">
          {item === "list" ? "Disegni" : names[item.type]}
        </h2>
        <button aria-label="Chiudi" onClick={ui.cancel}>
          <X />
        </button>
      </div>
      {ui.library.error && <p role="alert">{ui.library.error}</p>}
      {item === "list" ? (
        <List ui={ui} />
      ) : (
        <Form ui={ui} original={item} zone={zone} />
      )}
    </dialog>
  );
}
