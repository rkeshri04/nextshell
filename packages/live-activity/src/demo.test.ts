import { expect, test } from "vitest";
import { describeBaking, describeRecording } from "../../../apps/demo-web/lib/live-activity";
import { checkContent, checkSize } from "./content";

test.each([
  describeBaking({ from: Date.now(), to: Date.now() + 1000, count: 6 }, "https://shop.example"),
  describeRecording(Date.now()),
])("the demo's designs are accepted", (content) => {
  expect(checkContent(content)).toBe(content);
  expect(() => checkSize(content)).not.toThrow();
});
