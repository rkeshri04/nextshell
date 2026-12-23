import type { NativeToWeb } from "@nextshell/protocol";
import { expect, test, vi } from "vitest";
import {
  callPlugin,
  definePlugin,
  handlePluginMessage,
  MAX_KEPT_EVENTS,
  type ShellPlugin,
} from "./plugins";

type Battery = {
  methods: { get(): number; fail(): void; echo(args: unknown): unknown };
  events: { change: number; tick: number };
};

const createBattery = () =>
  definePlugin<Battery>({
    name: "battery",
    methods: {
      get: async () => 0.5,
      fail: () => {
        throw new Error("No battery");
      },
      echo: (args) => args,
    },
  });

const call = (plugin: ShellPlugin, method: string, args?: unknown, name = plugin.name) =>
  new Promise<NativeToWeb>((reply) => {
    const message = { type: "call", key: "k", plugin: name, id: "1", method, args } as const;
    handlePluginMessage([plugin], message, reply, false);
  });

/** What a page gets when it starts to listen. */
function listen(plugin: ShellPlugin, isSpare = false) {
  const reply = vi.fn();
  const message = { type: "listen", key: "k", plugin: plugin.name, event: "change" } as const;
  handlePluginMessage([plugin], message, reply, isSpare);
  return reply.mock.calls.map(([event]) => event.data);
}

test("answers a call with the method's result", async () => {
  const battery = createBattery();
  const result = { type: "result", plugin: "battery", id: "1" };
  expect(await call(battery, "get")).toEqual({ ...result, value: 0.5 });
  expect(await call(battery, "echo", { a: 1 })).toEqual({ ...result, value: { a: 1 } });
});

test.each([
  ["an unknown plugin", "get", "speech", "unknown-plugin"],
  ["an unknown method", "start", "battery", "unknown-method"],
  ["an inherited key as method", "toString", "battery", "unknown-method"],
  ["a method that throws", "fail", "battery", "failed"],
])("answers %s with an error", async (_name, method, plugin, code) => {
  const answer = await call(createBattery(), method, undefined, plugin);
  expect(answer).toMatchObject({ type: "error", plugin, id: "1", code });
});

test("a result that can't be sent is an error", async () => {
  const answer = await call(createBattery(), "echo", 1n);
  expect(answer).toMatchObject({ type: "error", code: "failed" });
});

test("the app can call a plugin without a page", async () => {
  createBattery();
  expect(await callPlugin("battery", "echo", { a: 1 })).toEqual({ a: 1 });
  await expect(callPlugin("battery", "fail")).rejects.toThrow("No battery");
  await expect(callPlugin("battery", "toString")).rejects.toThrow("no method");
  await expect(callPlugin("speech", "stop")).rejects.toThrow('no plugin "speech"');
});

test("sends events while connected, with a number only for kept ones", () => {
  const battery = createBattery();
  const send = vi.fn();
  const disconnect = battery.connect(send);
  battery.emit("change", 1);
  battery.emit("change", 2, { keep: true });
  disconnect();
  battery.emit("change", 3);
  expect(send.mock.calls).toEqual([
    [{ type: "event", plugin: "battery", event: "change", data: 1 }],
    [{ type: "event", plugin: "battery", event: "change", data: 2, seq: 1 }],
  ]);
});

test("keeps events until a page confirms them, for any page that asks", () => {
  const battery = createBattery();
  // Before the app has connected, as when a plugin starts early.
  battery.emit("change", 1, { keep: true });
  battery.emit("change", 2, { keep: true });
  battery.emit("change", 3);
  battery.emit("tick", 4, { keep: true });
  // Two pages, or one that iOS ended and that loads again.
  expect(listen(battery)).toEqual([1, 2]);
  expect(listen(battery)).toEqual([1, 2]);
  handlePluginMessage(
    [battery],
    { type: "confirm", key: "k", plugin: "battery", seq: 1 },
    vi.fn(),
    false,
  );
  expect(listen(battery)).toEqual([2]);
  battery.signOut();
  expect(listen(battery)).toEqual([]);
});

test("tells the plugin once about each confirmed event, and about signing out", () => {
  const onConfirm = vi.fn();
  const onSignOut = vi.fn();
  const battery = definePlugin<Battery>({
    name: "battery",
    methods: { get: () => 1, fail: () => {}, echo: (args) => args },
    onConfirm,
    onSignOut,
  });
  battery.emit("change", 0.5, { keep: true });
  battery.confirm(1);
  battery.confirm(1);
  expect(onConfirm.mock.calls).toEqual([["change", 0.5]]);
  battery.signOut();
  expect(onSignOut).toHaveBeenCalledOnce();
});

test("the spare gets no kept events", () => {
  const battery = createBattery();
  battery.emit("change", 1, { keep: true });
  expect(listen(battery, true)).toEqual([]);
});

test("drops the oldest event past the limit", () => {
  const battery = createBattery();
  for (let i = 0; i <= MAX_KEPT_EVENTS; i++) battery.emit("change", i, { keep: true });
  const kept = listen(battery);
  expect(kept).toHaveLength(MAX_KEPT_EVENTS);
  expect(kept[0]).toBe(1);
});

test("rejects a name that wouldn't fit in the user agent", () => {
  expect(() => definePlugin({ name: "my plugin", methods: {} })).toThrow("Invalid plugin name");
});
