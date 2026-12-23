import { expect, test } from "vitest";
import { NativeScript } from "./script";

test("the script carries the page's nonce, for a strict Content Security Policy", () => {
  expect(NativeScript({ nonce: "abc123" }).props.nonce).toBe("abc123");
  expect(NativeScript({}).props.nonce).toBeUndefined();
});
