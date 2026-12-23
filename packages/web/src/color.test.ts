import { expect, test } from "vitest";
import { isDarkColor, toHex } from "./color";

test("a pixel becomes a hex color", () => {
  expect(toHex([255, 8, 0, 255])).toBe("#ff0800");
});

test.each([
  ["#000000", true],
  ["#1e1b4b", true],
  ["#0000ff", true],
  ["#ffffff", false],
  ["#ffe600", false],
])("%s is dark: %s", (color, isDark) => {
  expect(isDarkColor(color)).toBe(isDark);
});
