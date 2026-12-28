import { useEffect, useState } from "react";

// Lo stato appartiene alla pagina: il cambio di timeframe ricrea solo il motore.
export function useFullscreen(onChart: boolean) {
  const [active, setActive] = useState(false);
  function exit() {
    setActive(false);
    if (document.fullscreenElement === document.documentElement)
      void document.exitFullscreen().catch(() => {});
  }
  useEffect(() => {
    if (!active) return;
    if (!onChart) {
      exit();
      return;
    }
    function changed() {
      if (!document.fullscreenElement) setActive(false);
    }
    function key(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        !document.querySelector("dialog[open], .drawing-active, .trade-picker")
      )
        exit();
    }
    document.addEventListener("fullscreenchange", changed);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      window.removeEventListener("keydown", key);
    };
  }, [active, onChart]);
  function toggle() {
    if (active) return exit();
    setActive(true);
    // Rimane la vista interna anche se il browser rifiuta la richiesta nativa.
    if (
      document.fullscreenEnabled &&
      document.documentElement.requestFullscreen
    )
      void document.documentElement.requestFullscreen().catch(() => {});
  }
  return { active, toggle };
}
