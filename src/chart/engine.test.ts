import { expect, test } from "vitest";
import { dates } from "./engine";
test("fuso Roma e cambio dell’ora legale mantengono lo stesso istante UTC", () => {
  const utc = dates("UTC"),
    rome = dates("Europe/Rome");
  const before = Date.UTC(2024, 2, 31, 0, 59);
  expect(rome.clock.format(before)).toBe("01:59");
  expect(rome.clock.format(before + 60000)).toBe("03:00");
  expect(utc.clock.format(before + 60000)).toBe("01:00");
});
