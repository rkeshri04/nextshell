import { expect, test } from "vitest";
import { pathToOtherPage } from "./navigate";

const current = "https://shop.example/orders?page=2#top";

test.each([
  ["/settings", "/settings"],
  ["/orders/1?tab=items#total", "/orders/1?tab=items#total"],
  ["https://shop.example/about", "/about"],
])("%s is another page", (href, path) => {
  expect(pathToOtherPage(href, current)).toBe(path);
});

test.each([
  ["a query change", "?page=3"],
  ["a hash change", "#bottom"],
  ["the same path without its query", "/orders"],
  ["another site", "https://other.example/orders/1"],
  ["another port", "https://shop.example:8080/orders/1"],
  ["an email link", "mailto:help@shop.example"],
])("%s is left to Next.js and the browser", (_name, href) => {
  expect(pathToOtherPage(href, current)).toBeNull();
});
