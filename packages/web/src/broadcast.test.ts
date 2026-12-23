import { afterEach, expect, test, vi } from "vitest";
import { onNativeMessage } from "./bridge";
import { broadcast } from "./broadcast";

afterEach(() => vi.unstubAllGlobals());

test("a broadcast reaches the page that sent it, unless it asks not to", () => {
  const postMessage = vi.fn();
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { ReactNativeWebView: { postMessage } }),
  );
  vi.stubGlobal("navigator", { userAgent: "Test NextShell/1" });
  const received = vi.fn();
  onNativeMessage(received);

  broadcast("orders", 1);
  expect(received).toHaveBeenCalledWith({ type: "broadcast", name: "orders", data: 1 });
  broadcast("orders", 2, { skipSelf: true });
  expect(received).toHaveBeenCalledTimes(1);
  // The app passes on both, and never to the page they came from.
  expect(postMessage).toHaveBeenCalledTimes(2);
});
