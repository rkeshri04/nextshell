import { expect, test } from "vitest";
import { parseNativeToWeb, parseWebToNative, toInjectedScript } from "./messages";

test("accepts valid messages as objects or JSON", () => {
  const message = { type: "navigate", path: "/orders/1", title: "Order 1" };
  expect(parseWebToNative(message)).toEqual(message);
  expect(parseWebToNative(JSON.stringify(message))).toEqual(message);
  expect(parseWebToNative({ type: "navigate", path: "/" })).not.toBeNull();
});

test("accepts a header with or without a title and icons", () => {
  const actions = [{ label: "Next" }, { label: "Share", icon: "square.and.arrow.up" }];
  expect(parseWebToNative({ type: "header", title: "Orders", actions })).not.toBeNull();
  expect(parseWebToNative({ type: "header", actions: [] })).not.toBeNull();
});

test("accepts messages without fields", () => {
  expect(parseWebToNative({ type: "back" })).toEqual({ type: "back" });
  expect(parseWebToNative({ type: "opened" })).toEqual({ type: "opened" });
});

test("a prefetch goes both ways, and only for the site's own pages", () => {
  const prefetch = { type: "prefetch", path: "/orders/1" };
  const elsewhere = { type: "prefetch", path: "https://evil.example" };
  for (const parse of [parseWebToNative, parseNativeToWeb]) {
    expect(parse(prefetch)).toEqual(prefetch);
    expect(parse(elsewhere)).toBeNull();
  }
});

test("a scroll position goes both ways", () => {
  for (const parse of [parseWebToNative, parseNativeToWeb]) {
    expect(parse({ type: "scroll", y: 420.5 })).not.toBeNull();
    expect(parse({ type: "scroll", y: "420" })).toBeNull();
  }
});

test("a broadcast goes both ways, with or without data", () => {
  for (const parse of [parseWebToNative, parseNativeToWeb]) {
    const message = { type: "broadcast", name: "orders", data: { id: "1" } };
    expect(parse(message)).toEqual(message);
    expect(parse({ type: "broadcast", name: "orders" })).not.toBeNull();
    expect(parse({ type: "broadcast", data: 1 })).toBeNull();
  }
});

test("a session is either signed in or signed out", () => {
  expect(parseWebToNative({ type: "session", signedIn: false })).not.toBeNull();
  expect(parseWebToNative({ type: "session" })).toBeNull();
  expect(parseWebToNative({ type: "session", signedIn: "yes" })).toBeNull();
});

test("a theme can leave colors out, but only has hex colors", () => {
  const theme = (colors: unknown) => parseWebToNative({ type: "theme", colors, isDark: true });
  expect(theme({ background: "#0f172a", tint: "#FF8800" })).not.toBeNull();
  expect(theme({})).not.toBeNull();
  expect(theme({ bar: "var(--bar)" })).toBeNull();
  expect(theme(null)).toBeNull();
});

test("a backdrop is between clear and black", () => {
  expect(parseWebToNative({ type: "backdrop", opacity: 0.8 })).not.toBeNull();
  for (const opacity of [-0.1, 1.1, Number.NaN, "0.8"]) {
    expect(parseWebToNative({ type: "backdrop", opacity })).toBeNull();
  }
});

test("only known haptics are accepted", () => {
  expect(parseWebToNative({ type: "haptic", style: "success" })).not.toBeNull();
  expect(parseWebToNative({ type: "haptic", style: "toString" })).toBeNull();
});

test("keeps unknown fields, so newer peers can add them", () => {
  expect(parseWebToNative({ type: "navigate", path: "/", extra: 1 })).not.toBeNull();
});

test.each([
  ["unknown type", { type: "nope" }],
  ["inherited key as type", { type: "toString" }],
  ["wrong direction", { type: "open", path: "/" }],
  ["missing field", { type: "navigate" }],
  ["wrong field type", { type: "navigate", path: "/", title: 1 }],
  ["absolute URL", { type: "navigate", path: "https://evil.example" }],
  ["protocol-relative URL", { type: "navigate", path: "//evil.example" }],
  ["backslash URL", { type: "navigate", path: "/\\evil.example" }],
  ["javascript URL", { type: "navigate", path: "javascript:alert(1)" }],
  ["header without actions", { type: "header" }],
  ["header action without a label", { type: "header", actions: [{ icon: "gear" }] }],
  ["empty header action", { type: "header", actions: [null] }],
  ["broken JSON", "{"],
  ["null", null],
])("rejects %s", (_name, input) => {
  expect(parseWebToNative(input)).toBeNull();
});

test("validates native messages", () => {
  const open = { type: "open", path: "/orders/1" };
  expect(parseNativeToWeb(open)).toEqual(open);
  expect(parseNativeToWeb({ type: "open", path: "https://evil.example" })).toBeNull();
  const action = { type: "action", label: "Next" };
  expect(parseNativeToWeb(action)).toEqual(action);
  expect(parseNativeToWeb({ type: "action" })).toBeNull();
});

test("injected scripts can't be broken out of", () => {
  const path = `/"});alert(1);//</script>\u2028`;
  const script = toInjectedScript({ type: "open", path });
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
  expect(detail).toEqual({ type: "open", path });
});
