import { expect, test } from "vitest";
import { describeBaking } from "../../../apps/demo-web/lib/live-activity";
import { checkContent } from "./content";

test("the demo's design is accepted", () => {
  const content = describeBaking({ from: Date.now(), to: Date.now() + 1000, count: 6 });
  expect(checkContent(content)).toBe(content);
});
