import { expect, test } from "vitest";
import { route } from "./routes";
test("apertura e fallback sul grafico", () => {
  expect(route("")).toBe("grafico");
  expect(route("#sconosciuto")).toBe("grafico");
  expect(route("#portafoglio")).toBe("portafoglio");
  expect(route("#impostazioni")).toBe("impostazioni");
});
