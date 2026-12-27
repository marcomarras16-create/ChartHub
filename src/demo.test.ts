import { expect, test } from "vitest";
import { candles, route } from "./demo";
test("apertura e fallback sul grafico", () => {
  expect(route("")).toBe("grafico");
  expect(route("#sconosciuto")).toBe("grafico");
  expect(route("#portafoglio")).toBe("portafoglio");
  expect(route("#impostazioni")).toBe("impostazioni");
});
test("figura demo continua entro il riquadro", () => {
  expect(candles.length).toBeGreaterThan(0);
  candles.forEach(({ from, to }, i) => {
    if (i) expect(from).toBe(candles[i - 1]?.to);
    expect(Math.min(from, to)).toBeGreaterThan(4);
    expect(Math.max(from, to)).toBeLessThan(96);
  });
});
