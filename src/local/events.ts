// Solo segnali, nessun dato personale nel canale fra schede.
export const localChange = "charthub-saved";
export const refreshed = "charthub-received";
export function notify(name: string) {
  window.dispatchEvent(new Event(name));
}
