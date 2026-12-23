import { expect, test } from "vitest";
import { closesAt, follow } from "./sheet";

test("a sheet stays with the finger on the way down, and resists on the way up", () => {
  expect(follow(120)).toBe(120);
  expect(follow(-10)).toBeGreaterThan(-10);
  expect(follow(-10)).toBeLessThan(0);
  expect(follow(-5000)).toBeGreaterThan(-60);
});

test("a sheet closes after a flick or a long drag, but not when it is moving back up", () => {
  expect(closesAt(30, 0.8, 400)).toBe(true);
  expect(closesAt(200, 0, 400)).toBe(true);
  expect(closesAt(60, 0.1, 400)).toBe(false);
  expect(closesAt(200, -0.5, 400)).toBe(false);
  expect(closesAt(-20, 1, 400)).toBe(false);
});
