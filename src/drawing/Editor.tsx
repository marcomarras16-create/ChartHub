import { StyleFields } from "./StyleFields";
import { useLayoutEffect, useRef, useState } from "react";
import { Check, Eye, EyeOff, Lock, LockOpen, Trash2, X } from "lucide-react";
import { dates } from "../chart/engine";
import {
  names,
  ratios,
  retracement,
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
      {(type === "rectangle" || type === "fib") && !valid && (
        <p role="alert">Scegli due date e due prezzi distinti.</p>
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
      {type === "fib" && (
        <fieldset>
          <legend>Ritracciamento da B (0%) verso A (100%)</legend>
          <button
            className="visibility"
            type="button"
            onClick={() =>
              setDraft({ ...draft, anchors: [...anchors].reverse() })
            }
          >
            Inverti A e B
          </button>
          {ratios.map((r) => {
            const chosen = style.levels!.includes(r);
            return (
              <label key={r} className="field">
                <span>{r.replace(".", ",")}%</span>
                <span>
                  {valid &&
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
        </fieldset>
      )}
      <StyleFields style={style} type={type} setStyle={setStyle} />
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
