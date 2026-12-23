import { expect, test } from "vitest";
import { checkContent, MAX_BYTES } from "./content";
import type { LiveActivityContent } from "./web";

const now = Date.now();

const full: LiveActivityContent = {
  lockScreen: {
    row: [
      { symbol: "mic.fill", color: { light: "#f00", dark: "#ff8080" }, size: 24 },
      {
        column: [
          { text: "Lecture 4", weight: "bold", lines: 1 },
          { progress: { from: now, to: now + 1000 }, color: "red" },
          { progress: 0.5, shape: "circle", width: 20 },
        ],
        gap: 2,
        align: "left",
        fill: true,
      },
      { spacer: true },
      { timer: { from: now, pausedAt: now }, design: "rounded" },
      { button: { text: "Stop", color: "white" }, id: "stop", look: "filled", color: "red" },
    ],
    padding: { x: 4 },
    align: "center",
  },
  background: "#102030",
  compactLeading: "🎙️",
  compactTrailing: { timer: { to: now }, background: "clear", radius: 4, opacity: 0.5 },
  minimal: { symbol: "mic.fill" },
  expanded: { leading: "a", center: "b", trailing: "c", bottom: { row: [] } },
};

test("accepts everything a site can describe", () => {
  expect(checkContent(full)).toBe(full);
});

test("ignores what it doesn't know", () => {
  const content = { lockScreen: { text: "Hi", sparkle: 3 }, somewhere: 1 };
  expect(checkContent(content)).toBe(content);
});

test.each([
  ["no content", undefined, "content has to be an object"],
  ["no lockScreen", {}, "content.lockScreen has to be a string or have exactly one of"],
  ["an unknown piece", { lockScreen: { video: "a" } }, "content.lockScreen has to be a string or"],
  ["two pieces in one", { lockScreen: { text: "a", symbol: "b" } }, "exactly one of"],
  ["a wrong size", { lockScreen: { text: "a", size: "12px" } }, "content.lockScreen.size has to"],
  ["a size that isn't one", { lockScreen: { text: "a", size: Number.NaN } }, "a number from 0"],
  ["a CSS color", { lockScreen: { text: "a", color: "rgb(0 0 0)" } }, "color has to be #rgb"],
  ["a color for light only", { lockScreen: "a", background: { light: "red" } }, "background.dark"],
  ["a color from Object", { lockScreen: { text: "a", color: "toString" } }, "has to be #rgb"],
  ["a piece from Object", { lockScreen: { toString: "a" } }, "has to be a string or have"],
  [
    "a deep mistake",
    { lockScreen: { row: ["a", { column: [1] }] } },
    "lockScreen.row[1].column[0]",
  ],
  ["a timer without a time", { lockScreen: { timer: {} } }, "needs either from or to"],
  ["a timer with both", { lockScreen: { timer: { from: 1, to: 2 } } }, "needs either from or to"],
  ["a timer beyond any date", { lockScreen: { timer: { from: 1e16 } } }, "timer.from has to be"],
  ["progress past 1", { lockScreen: { progress: 50 } }, "from 0 to 1"],
  ["progress backwards", { lockScreen: { progress: { from: 2, to: 1 } } }, "a from before its to"],
  ["a button without an id", { lockScreen: { button: "Stop" } }, "content.lockScreen.id has to be"],
  ["a mistake in the island", { lockScreen: "a", expanded: { bottom: 1 } }, "expanded.bottom"],
])("refuses %s", (_name, content, message) => {
  expect(() => checkContent(content)).toThrow(message);
});

test("refuses more than iOS takes, counted as it is sent", () => {
  const fits = { lockScreen: "a".repeat(MAX_BYTES - 50) };
  expect(checkContent(fits)).toBe(fits);
  expect(() => checkContent({ lockScreen: "a".repeat(MAX_BYTES) })).toThrow("too large");
  // Each of these takes up more than one byte.
  expect(() => checkContent({ lockScreen: "é".repeat(MAX_BYTES / 2) })).toThrow("too large");
  expect(() => checkContent({ lockScreen: '"'.repeat(MAX_BYTES / 3) })).toThrow("too large");
});
