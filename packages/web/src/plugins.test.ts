import { NATIVE_EVENT, type NativeToWeb } from "@nextshell/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  ANSWER_TIMEOUT_MS,
  getPlugin,
  listenAgain,
  PluginError,
  type PluginHandle,
} from "./plugins";

type Battery = {
  methods: { get(args?: { unit: string }): number };
  events: { change: number };
};

let sent: { type: string; [key: string]: unknown }[];
const receive = (detail: NativeToWeb) =>
  window.dispatchEvent(new CustomEvent(NATIVE_EVENT, { detail }));
const event = (data: number, seq?: number) =>
  receive({ type: "event", plugin: "battery", event: "change", data, seq });
const battery = () => getPlugin("battery") as unknown as PluginHandle<Battery>;

beforeEach(() => {
  sent = [];
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      nextshellKey: "k",
      ReactNativeWebView: { postMessage: (m: string) => sent.push(JSON.parse(m)) },
    }),
  );
  vi.stubGlobal("navigator", { userAgent: "Test NextShell/1 NextShellPlugins/speech,battery" });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("there is a plugin only in an app that has it", () => {
  expect(battery()).not.toBeNull();
  expect(battery()).toBe(battery());
  expect(getPlugin("camera")).toBeNull();
  vi.stubGlobal("navigator", { userAgent: "Test NextShell/1" });
  expect(getPlugin("battery")).toBeNull();
  vi.stubGlobal("navigator", { userAgent: "Test NextShellPlugins/battery" });
  expect(getPlugin("battery")).toBeNull();
});

test("a call settles with the answer that has its id", async () => {
  const first = battery().call("get", { unit: "percent" });
  const second = battery().call("get");
  const [one, two] = sent;
  expect(one).toMatchObject({ type: "call", key: "k", plugin: "battery", method: "get" });
  expect(one?.args).toEqual({ unit: "percent" });
  expect(one?.id).not.toBe(two?.id);

  const id = String(two?.id);
  receive({ type: "error", plugin: "battery", id, code: "failed", message: "No battery" });
  receive({ type: "result", plugin: "battery", id: String(one?.id), value: 0.5 });
  await expect(first).resolves.toBe(0.5);
  await expect(second).rejects.toEqual(new PluginError("failed", "No battery"));
});

test("a call that gets no answer fails", async () => {
  vi.useFakeTimers();
  const answer = expect(battery().call("get")).rejects.toMatchObject({ code: "no-answer" });
  await vi.advanceTimersByTimeAsync(ANSWER_TIMEOUT_MS);
  await answer;
});

test("a kept event is handled once and confirmed afterwards", async () => {
  const received: number[] = [];
  let finish = () => {};
  const stop = battery().on("change", (level) => {
    received.push(level);
    return new Promise<void>((resolve) => {
      finish = resolve;
    });
  });
  expect(sent).toEqual([{ type: "listen", key: "k", plugin: "battery", event: "change" }]);

  event(1, 7);
  event(1, 7);
  expect(received).toEqual([1]);
  expect(sent).toHaveLength(1);
  finish();
  await vi.waitFor(() =>
    expect(sent).toContainEqual({ type: "confirm", key: "k", plugin: "battery", seq: 7 }),
  );
  stop();
  event(2, 8);
  expect(received).toEqual([1]);
});

test("an event the handler failed on isn't confirmed, and can come again", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const handler = vi.fn().mockRejectedValueOnce(new Error("offline"));
  const stop = battery().on("change", handler);

  event(1, 7);
  await vi.waitFor(() => expect(log).toHaveBeenCalled());
  expect(sent.map(({ type }) => type)).toEqual(["listen"]);
  event(1, 7);
  await vi.waitFor(() => expect(sent.map(({ type }) => type)).toContain("confirm"));
  expect(handler).toHaveBeenCalledTimes(2);
  stop();
  log.mockRestore();
});

test("other events are passed on and not confirmed", () => {
  const handler = vi.fn();
  const stop = battery().on("change", handler);
  event(1);
  event(1);
  receive({ type: "event", plugin: "speech", event: "change", data: 2 });
  expect(handler.mock.calls).toEqual([[1], [1]]);
  expect(sent).toHaveLength(1);
  stop();
});

test("asks again for kept events, until it stops listening", () => {
  const stop = battery().on("change", () => {});
  listenAgain();
  stop();
  listenAgain();
  expect(sent.map(({ type }) => type)).toEqual(["listen", "listen"]);
});
