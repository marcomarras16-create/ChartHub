import { useState } from "react";
import {
  Check,
  Ellipsis,
  RectangleHorizontal,
  ChartNoAxesGantt,
  ArrowLeft,
  Eye,
  Layers,
  List,
  Lock,
  LockOpen,
  MessageSquare,
  MousePointer2,
  Pencil,
  Redo2,
  Ruler,
  Trash2,
  TrendingUp,
  Undo2,
  X,
} from "lucide-react";
import { names } from "./model";
import type { DrawingUI } from "./useDrawings";

const tools = [
  ["level", Layers],
  ["trend", TrendingUp],
  ["note", MessageSquare],
  ["measure", Ruler],
] as const;

export function Toolbar({ ui, ready }: { ui: DrawingUI; ready: boolean }) {
  const {
    mode,
    book,
    selected,
    library: { commit },
  } = ui;
  const [more, setMore] = useState(false);
  const disabled = !ready || !book || book.hidden;
  return (
    <div role="group" aria-label="Disegni" className="tools draw-tools">
      {selected ? (
        <>
          <button onClick={() => ui.cancel()}>
            <Check />
            Fine
          </button>
          <button disabled={selected.locked} onClick={() => ui.edit(selected)}>
            <Pencil />
            Modifica
          </button>
          <button onClick={() => ui.toggle(selected, "locked")}>
            {selected.locked ? (
              <>
                <LockOpen />
                Sblocca
              </>
            ) : (
              <>
                <Lock />
                Blocca
              </>
            )}
          </button>
          <button
            disabled={selected.locked}
            onClick={() => ui.remove(selected)}
          >
            <Trash2 />
            Elimina
          </button>
        </>
      ) : mode ? (
        <>
          <button onClick={ui.cancel}>
            <X />
            Annulla
          </button>
          <span>
            {mode === "select"
              ? "Seleziona un disegno"
              : names[mode] + (ui.first ? " · Punto B" : "")}
          </span>
        </>
      ) : more ? (
        <>
          <button onClick={() => setMore(false)}>
            <ArrowLeft />
            Indietro
          </button>
          <button
            disabled={disabled}
            onClick={() => {
              setMore(false);
              ui.choose("rectangle");
            }}
          >
            <RectangleHorizontal />
            Rettangolo
          </button>
          <button
            disabled={disabled}
            onClick={() => {
              setMore(false);
              ui.choose("fib");
            }}
          >
            <ChartNoAxesGantt />
            Fibonacci
          </button>
        </>
      ) : (
        <>
          {book?.hidden ? (
            <button onClick={() => commit({ ...book, hidden: false })}>
              <Eye />
              Mostra disegni
            </button>
          ) : (
            <>
              <button
                disabled={disabled || !ui.visible.length}
                aria-label="Seleziona disegno"
                onClick={() => ui.choose("select")}
              >
                <MousePointer2 />
                Seleziona
              </button>
              {tools.map(([tool, Icon]) => (
                <button
                  key={tool}
                  disabled={disabled}
                  onClick={() => ui.choose(tool)}
                >
                  <Icon />
                  {names[tool]}
                </button>
              ))}
              <button disabled={disabled} onClick={() => setMore(true)}>
                <Ellipsis />
                Altro
              </button>
            </>
          )}
          <button
            disabled={!book}
            aria-label="Elenco disegni"
            onClick={() => ui.edit("list")}
          >
            <List />
            Elenco
          </button>
        </>
      )}
    </div>
  );
}
export function HistoryButtons({ ui }: { ui: DrawingUI }) {
  const { history, commit } = ui.library;
  return (
    <>
      <button
        aria-label="Annulla modifica"
        title="Annulla modifica"
        disabled={!history?.past.length || !!ui.mode}
        onClick={() => commit("undo")}
      >
        <Undo2 />
      </button>
      <button
        aria-label="Ripristina modifica"
        title="Ripristina modifica"
        disabled={!history?.future.length || !!ui.mode}
        onClick={() => commit("redo")}
      >
        <Redo2 />
      </button>
    </>
  );
}
