// Sagoma illustrativa, senza quotazioni né timestamp di mercato.
const profile = [
  37, 31, 45, 43, 59, 48, 55, 76, 69, 82, 63, 59, 43, 51, 36, 25, 19, 32, 28,
  40, 44, 33, 30,
];
export const candles = profile.slice(1).flatMap((end, i) => {
  const start = profile[i]!;
  const point = (j: number) =>
    start +
    ((end - start) * j) / 6 +
    (j % 6 === 0 ? 0 : Math.sin(i * 42 + j * 17) * 3.8);
  return Array.from({ length: 6 }, (_, j) => ({
    from: point(j),
    to: point(j + 1),
  }));
});
export const pages = ["grafico", "portafoglio", "impostazioni"] as const;
export function route(hash: string) {
  return pages.find((page) => "#" + page === hash) ?? "grafico";
}
