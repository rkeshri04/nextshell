import { expect, test } from "vitest";
import { defineShell, resolveRoute } from "./config";

const shell = defineShell({
  name: "Shop",
  url: "https://shop.example",
  tabs: [
    { title: "Orders", path: "/", icon: "list.bullet" },
    { title: "Settings", path: "/settings", icon: "gear" },
  ],
  rules: [
    { path: "/settings", open: "native" },
    { path: "/help/contact", open: "push" },
    { path: "/help/*", open: "native" },
    { path: "/orders/:id/map", open: "native" },
  ],
});

test.each([
  ["/", { type: "tab", index: 0 }],
  ["/settings", { type: "tab", index: 1 }],
  ["/settings/", { type: "tab", index: 1 }],
  ["/settings?from=orders#theme", { type: "tab", index: 1 }],
])("%s switches tab, even when a rule also matches", (href, destination) => {
  expect(resolveRoute(shell, href)).toEqual(destination);
});

test.each([
  ["/help/contact", "push"],
  ["/help/billing", "native"],
  ["/help/billing/refunds", "native"],
])("%s uses the first matching rule", (href, type) => {
  expect(resolveRoute(shell, href)).toEqual({ type });
});

test.each([
  ["/orders/7/map", "native"],
  ["/orders/map", "push"],
  ["/orders/7/map/full", "push"],
])("a parameter in %s matches exactly one segment", (href, type) => {
  expect(resolveRoute(shell, href)).toEqual({ type });
});

test.each([
  ["a page without a rule", "/orders/7"],
  ["a page below a tab's path", "/settings/profile"],
  ["the page above a wildcard", "/help"],
  ["a full URL on the same site", "https://shop.example/orders/7"],
])("%s is pushed", (_name, href) => {
  expect(resolveRoute(shell, href)).toEqual({ type: "push" });
});

test.each([
  "https://other.example/settings",
  "http://shop.example/settings",
  "https://shop.example.evil.example/",
  "//evil.example/settings",
  "mailto:help@shop.example",
])("%s opens in the browser", (href) => {
  expect(resolveRoute(shell, href)).toEqual({ type: "browser" });
});
