import { expect, test } from "vitest";
import { parseNativeToWeb, parseWebToNative, toInjectedScript } from "./messages";

test("accepts valid messages as objects or JSON", () => {
  const message = { type: "navigate", path: "/orders/1", title: "Order 1" };
  expect(parseWebToNative(message)).toEqual(message);
  expect(parseWebToNative(JSON.stringify(message))).toEqual(message);
  expect(parseWebToNative({ type: "navigate", path: "/" })).not.toBeNull();
});

test("keeps unknown fields, so newer peers can add them", () => {
  expect(parseWebToNative({ type: "intent", path: "/", extra: 1 })).not.toBeNull();
});

test.each([
  ["unknown type", { type: "nope" }],
  ["inherited key as type", { type: "toString" }],
  ["wrong direction", { type: "prefetch", path: "/" }],
  ["missing field", { type: "navigate" }],
  ["wrong field type", { type: "navigate", path: "/", title: 1 }],
  ["absolute URL", { type: "navigate", path: "https://evil.example" }],
  ["protocol-relative URL", { type: "navigate", path: "//evil.example" }],
  ["backslash URL", { type: "navigate", path: "/\\evil.example" }],
  ["javascript URL", { type: "navigate", path: "javascript:alert(1)" }],
  ["broken JSON", "{"],
  ["null", null],
])("rejects %s", (_name, input) => {
  expect(parseWebToNative(input)).toBeNull();
});

test("validates native messages", () => {
  const init = { type: "init", protocol: 1, platform: "ios", screenId: "a", capabilities: ["x"] };
  expect(parseNativeToWeb(init)).toEqual(init);
  expect(parseNativeToWeb({ ...init, capabilities: [1] })).toBeNull();
});

test("injected scripts can't be broken out of", () => {
  const path = `/"});alert(1);//</script>\u2028`;
  const script = toInjectedScript({ type: "replace", path });
  expect(script).not.toMatch(/<|\u2028/);
  let detail: unknown;
  const window = { dispatchEvent: (e: { detail: unknown }) => (detail = e.detail) };
  class CustomEvent {
    detail: unknown;
    constructor(_type: string, init: { detail: unknown }) {
      this.detail = init.detail;
    }
  }
  new Function("window", "CustomEvent", script)(window, CustomEvent);
  expect(detail).toEqual({ type: "replace", path });
});
