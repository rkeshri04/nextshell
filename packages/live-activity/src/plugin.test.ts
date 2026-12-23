import { definePlugin } from "@nextshell/native";
import { expect, test, vi } from "vitest";
import { type Activities, type Activity, createLiveActivity } from "./plugin";
import type { ButtonAction } from "./web";

// Its index also loads React Native, which can't run here.
vi.mock("@nextshell/native", () => import("../../native/src/plugins"));

const content = { lockScreen: "Hello" };

function setUp(ids: string[] = []) {
  let press: Parameters<Activities["onPress"]>[0] = () => {};
  let showing: (Activity & { getId(): string })[] = [];
  const add = (id: string) => {
    const activity = {
      getId: () => id,
      update: vi.fn(async () => {}),
      end: vi.fn(async () => {
        showing = showing.filter((other) => other !== activity);
      }),
    };
    showing.push(activity);
    return activity;
  };
  const before = ids.map(add);
  const start = vi.fn<Activities["start"]>(() => add(`new-${showing.length}`));
  const download = vi.fn(async (_url: string, _name: string) => {});
  const clear = vi.fn();
  const plugin = createLiveActivity(
    {
      start,
      getAll: () => showing,
      onPress: (listener) => {
        press = listener;
      },
      onOpen: () => {},
    },
    { folder: "file:///shared/", download, clear },
    (path) => `demo:///?page=${path}`,
    (path, activity, button) => `demo:///?page=${path}&activity=${activity}&button=${button}`,
  );
  const call = async (method: string, args?: unknown) => plugin.methods[method]?.(args);
  return {
    plugin,
    call,
    start,
    before,
    download,
    clear,
    /** Taps a button that has this action. */
    press: (activity: string, id: string, at: number, action?: ButtonAction) =>
      press(activity, JSON.stringify({ id, ...action }), at),
  };
}

test("starts an activity, with a link to the page a tap opens", async () => {
  const { call, start } = setUp();
  expect(await call("start", { content, path: "/speech" })).toEqual({ id: "new-0" });
  expect(start).toHaveBeenLastCalledWith(content, "demo:///?page=/speech");
  await call("start", { content });
  expect(start).toHaveBeenLastCalledWith(content, undefined);
  expect(await call("getActive")).toEqual({ ids: ["new-0", "new-1"] });
});

test("changes and ends activities from before the app was closed", async () => {
  const { call, before } = setUp(["a", "b"]);
  await call("update", { id: "b", content });
  expect(before[0]?.update).not.toHaveBeenCalled();
  expect(before[1]?.update).toHaveBeenCalledWith(content);
  await call("end", { id: "b" });
  expect(before[1]?.end).toHaveBeenCalledWith(undefined, undefined);
  expect(await call("getActive")).toEqual({ ids: ["a"] });
});

test("leaves an ended activity on the Lock Screen for a while", async () => {
  vi.useFakeTimers({ now: 1000 });
  const { call, before } = setUp(["a"]);
  await call("end", { id: "a", content, stayFor: 60 });
  expect(before[0]?.end).toHaveBeenCalledWith(new Date(61_000), content);
  vi.useRealTimers();
});

test("an activity that is gone can be ended, but not changed", async () => {
  const { call } = setUp();
  await expect(call("end", { id: "gone" })).resolves.toBeUndefined();
  await expect(call("update", { id: "gone", content })).rejects.toThrow("has ended");
});

test.each([
  ["start", undefined, "content has to be an object"],
  ["start", { content, path: 5 }, "path has to be a string"],
  ["update", { content }, "Needs the id"],
  ["update", { id: "a", content: {} }, "content.lockScreen"],
  ["end", { id: "a", stayFor: 1e9 }, "stayFor has to be"],
  ["end", { id: "a", content: {} }, "content.lockScreen"],
])("%s refuses %j", async (method, args, message) => {
  const { call, start, before } = setUp(["a"]);
  await expect(call(method, args)).rejects.toThrow(message);
  expect(start).not.toHaveBeenCalled();
  expect(before[0]?.update).not.toHaveBeenCalled();
  expect(before[0]?.end).not.toHaveBeenCalled();
});

test("keeps a button's press until a page has handled it", () => {
  const { plugin, press } = setUp(["a"]);
  press("a", "stop", 5);
  // Another widget of the app.
  press("other", "stop", 6);
  const data = { activity: "a", button: "stop", at: 5 };
  expect(plugin.kept("press").map((event) => event.data)).toEqual([data]);
});

test("signing out ends all of them", () => {
  const { plugin, before, press } = setUp(["a", "b"]);
  press("a", "stop", 5);
  plugin.signOut();
  for (const activity of before) expect(activity.end).toHaveBeenCalledWith();
  expect(plugin.kept("press")).toEqual([]);
});

/** The plugin a button calls. Each call waits until the test lets it go on. */
function setUpSpeech() {
  const calls: { args: unknown; finish(): void; fail(error: Error): void }[] = [];
  definePlugin({
    name: "speech",
    methods: {
      stop: (args) =>
        new Promise<void>((finish, fail) => {
          calls.push({ args, finish, fail });
        }),
    },
  });
  return calls;
}
const stop = { plugin: "speech", method: "stop" };
const flush = () => new Promise((resolve) => setTimeout(resolve));

test("a button calls another plugin, then shows what's next and tells the page", async () => {
  const calls = setUpSpeech();
  const { plugin, before, press } = setUp(["a"]);
  press("a", "stop", 5, { call: { ...stop, args: { now: true } }, content });
  // Tapped again while it runs.
  press("a", "stop", 6, { call: stop, content });
  await flush();
  expect(calls.map(({ args }) => args)).toEqual([{ now: true }]);
  expect(before[0]?.update).not.toHaveBeenCalled();
  expect(plugin.kept("press")).toEqual([]);

  calls[0]?.finish();
  await flush();
  expect(before[0]?.update).toHaveBeenCalledExactlyOnceWith(content);
  const data = { activity: "a", button: "stop", at: 5 };
  expect(plugin.kept("press").map((event) => event.data)).toEqual([data]);

  press("a", "stop", 7, { call: stop });
  await flush();
  expect(calls).toHaveLength(2);
});

test("a button can end the activity, with or without a call", async () => {
  const { before, press } = setUp(["a", "b"]);
  press("a", "close", 5, { stayFor: 0 });
  expect(before[0]?.end).toHaveBeenCalledWith(undefined, undefined);
  press("b", "close", 5, { stayFor: 60, content });
  expect(before[1]?.end).toHaveBeenCalledWith(expect.any(Date), content);
  expect(before[1]?.update).not.toHaveBeenCalled();
});

test("a failed call leaves the activity as it is, and the page hears why", async () => {
  const calls = setUpSpeech();
  const { plugin, before, press } = setUp(["a"]);
  press("a", "stop", 5, { call: stop, content, stayFor: 0 });
  calls[0]?.fail(new Error("Busy"));
  await flush();
  press("a", "other", 6, { call: { plugin: "gone", method: "stop" }, content });
  await flush();
  expect(plugin.kept("press").map((event) => event.data)).toEqual([
    { activity: "a", button: "stop", at: 5, error: "Busy" },
    { activity: "a", button: "other", at: 6, error: 'The app has no plugin "gone"' },
  ]);
  expect(before[0]?.update).not.toHaveBeenCalled();
  expect(before[0]?.end).not.toHaveBeenCalled();
});

test("signing out during a button's call drops the rest", async () => {
  const calls = setUpSpeech();
  const { plugin, before, press } = setUp(["a"]);
  press("a", "stop", 5, { call: stop, content });
  plugin.signOut();
  calls[0]?.finish();
  await flush();
  expect(plugin.kept("press")).toEqual([]);
  expect(before[0]?.update).not.toHaveBeenCalled();
});

test("a tap that can't be read only warns", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  let tap: Parameters<Activities["onPress"]>[0] = () => {};
  const activity = { getId: () => "a", update: async () => {}, end: async () => {} };
  createLiveActivity(
    {
      start: () => activity,
      getAll: () => [activity],
      onPress: (listener) => {
        tap = listener;
      },
      onOpen: () => {},
    },
    { folder: "", download: async () => {}, clear: () => {} },
    (path) => path,
    (path) => path,
  );
  tap("a", "from an older version", 5);
  await flush();
  expect(warn).toHaveBeenCalledOnce();
  warn.mockRestore();
});

const picture = (name: string) => ({
  lockScreen: { image: `https://a.b/${name}`, width: 9, height: 9 },
});

test("starts once the images are there, and not after a failed download", async () => {
  const { call, start, download } = setUp();
  await call("start", { content: picture("1") });
  const name = download.mock.calls[0]?.[1];
  expect(start).toHaveBeenCalledExactlyOnceWith(
    { lockScreen: { image: name, width: 9, height: 9 }, folder: "file:///shared/" },
    undefined,
  );
  download.mockRejectedValueOnce(new Error("404"));
  await expect(call("start", { content: picture("2") })).rejects.toThrow("404");
  expect(start).toHaveBeenCalledOnce();
});

test("refuses content that is still too large with short names", async () => {
  const { call, start } = setUp();
  await expect(call("start", { content: { lockScreen: "a".repeat(5000) } })).rejects.toThrow(
    "too large",
  );
  // Only the address is long.
  await call("start", { content: picture("a".repeat(5000)) });
  expect(start).toHaveBeenCalledOnce();
});

test("a slow image can't bring back something older", async () => {
  const { call, before, download } = setUp(["a"]);
  let finish = () => {};
  download.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const slow = call("update", { id: "a", content: picture("slow") });
  await call("update", { id: "a", content });
  finish();
  await slow;
  expect(before[0]?.update).toHaveBeenCalledExactlyOnceWith(content);
});

test("signing out during a download starts nothing", async () => {
  const { plugin, call, start, download } = setUp();
  let finish = () => {};
  download.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const starting = call("start", { content: picture("1") });
  plugin.signOut();
  finish();
  await expect(starting).rejects.toThrow("Signed out");
  expect(start).not.toHaveBeenCalled();
});

test("deletes old images when nothing shows them, and on sign-out", () => {
  expect(setUp().clear).toHaveBeenCalledOnce();
  const { plugin, clear } = setUp(["a"]);
  expect(clear).not.toHaveBeenCalled();
  plugin.signOut();
  expect(clear).toHaveBeenCalledOnce();
});
