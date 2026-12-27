export const pages = ["grafico", "portafoglio", "impostazioni"] as const;
export function route(hash: string) {
  return pages.find((page) => "#" + page === hash) ?? "grafico";
}
