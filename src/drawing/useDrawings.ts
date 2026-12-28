import { useEffect, useMemo, useState } from "react";
import {
  createDrawing,
  put,
  validDrawing,
  type Anchor,
  type Drawing,
  type Tool,
} from "./model";
import type { Library } from "./useBook";

export function useDrawings(library: Library) {
  const { history, commit } = library;
  const book = history?.current;
  const [mode, setMode] = useState<Tool | "select" | null>(null);
  const [first, setFirst] = useState<Anchor>();
  const [selection, select] = useState<string>();
  const [editor, edit] = useState<Drawing | "list">();
  const selected = book?.items.find((d) => d.id === selection);
  const visible = useMemo(
    () =>
      !book || book.hidden ? [] : book.items.filter((item) => !item.hidden),
    [book],
  );
  function cancel() {
    setMode(null);
    setFirst(undefined);
    select(undefined);
    edit(undefined);
  }
  function choose(tool: typeof mode) {
    cancel();
    if (mode !== tool) setMode(tool);
  }
  function place(a: Anchor) {
    if (!book || !mode || mode === "select") return;
    if (mode !== "level" && mode !== "note" && !first) {
      setFirst(a);
      return;
    }
    edit(createDrawing(mode, first ? [first, a] : [a], book.defaults));
    setFirst(undefined);
  }
  async function save(item: Drawing, asDefault = false) {
    if (!validDrawing(item)) {
      cancel();
      return;
    }
    if (book && (await commit(put(book, item, asDefault)))) cancel();
  }
  async function remove(item: Drawing) {
    if (
      book &&
      !item.locked &&
      (await commit({
        ...book,
        items: book.items.filter((d) => d.id !== item.id),
      }))
    )
      cancel();
  }
  async function toggle(item: Drawing, key: "hidden" | "locked") {
    if (book) await commit(put(book, { ...item, [key]: !item[key] }));
  }
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (editor || document.querySelector("dialog[open]")) return;
      if (event.key === "Escape") cancel();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        cancel();
        void commit(event.shiftKey ? "redo" : "undo");
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  return {
    library,
    book,
    mode,
    first,
    editor,
    selected,
    visible,
    cancel,
    choose,
    place,
    select,
    edit,
    save,
    remove,
    toggle,
  };
}
export type DrawingUI = ReturnType<typeof useDrawings>;
