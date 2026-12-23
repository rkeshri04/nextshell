import { expect, test } from "vitest";
import { getLinkedPage } from "./page-url";

const site = "https://shop.example";
const link = (page: string) => `shop:///?page=${encodeURIComponent(page)}`;

test.each(["/orders/5", "/", "/orders?status=open&page=2#last"])("'%s' opens", (path) => {
  expect(getLinkedPage(site, link(path))).toBe(path);
});

test.each([
  "https://evil.example/",
  "//evil.example/",
  "/\\evil.example/",
  "/\t/evil.example/",
  "javascript:alert(1)",
  "orders/5",
  "",
])("'%s' is refused", (path) => {
  expect(getLinkedPage(site, link(path))).toBeNull();
});

test.each(["shop:///", "shop://about?other=1", "shop:///#?page=/orders"])(
  "'%s' asks for no page",
  (url) => {
    expect(getLinkedPage(site, url)).toBeNull();
  },
);
