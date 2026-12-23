import { expect, test } from "vitest";
import { defineShell, isSameSite, resolveRoute } from "./config";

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
    { path: "/orders/:id/edit", open: "sheet" },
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
  expect(resolveRoute(shell, href)).toMatchObject({ type });
});

test.each([
  ["/orders/7/map", "native"],
  ["/orders/7/edit", "sheet"],
  ["/orders/map", "push"],
  ["/orders/7/map/full", "push"],
])("a parameter in %s matches exactly one segment", (href, type) => {
  expect(resolveRoute(shell, href)).toMatchObject({ type });
});

test.each([
  ["a page without a rule", "/orders/7"],
  ["a page below a tab's path", "/settings/profile"],
  ["the page above a wildcard", "/help"],
])("%s is pushed", (_name, href) => {
  expect(resolveRoute(shell, href)).toMatchObject({ type: "push" });
});

test("another page is on the same site", () => {
  expect(isSameSite(shell.url, "https://shop.example/orders/7")).toBe(true);
});

test.each([
  "https://other.example/settings",
  "http://shop.example/settings",
  "https://shop.example.evil.example/",
  "about:blank",
  "mailto:help@shop.example",
  "",
])("'%s' is not on the site", (url) => {
  expect(isSameSite(shell.url, url)).toBe(false);
});

test("a rule decides about the bars, and otherwise the config does", () => {
  const bars = defineShell({
    ...shell,
    header: false,
    rules: [
      { path: "/orders/:id", header: true },
      { path: "/chat/:id", fullScreen: true },
      { path: "/new", open: "sheet", fullScreen: true },
    ],
  });
  const at = (path: string) => resolveRoute(bars, path);
  expect(at("/other")).toEqual({ type: "push", isHeaderHidden: true, isFullScreen: false });
  expect(at("/orders/7")).toEqual({ type: "push", isHeaderHidden: false, isFullScreen: false });
  expect(at("/chat/7")).toMatchObject({ type: "push", isFullScreen: true });
  // A sheet covers the tabs anyway.
  expect(at("/new")).toMatchObject({ type: "sheet", isFullScreen: false });
  expect(resolveRoute(shell, "/orders/7")).toMatchObject({ isHeaderHidden: false });
});
