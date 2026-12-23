import { expect, test, vi } from "vitest";
import { type Activities, type Activity, createLiveActivity } from "./plugin";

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
  const plugin = createLiveActivity(
    {
      start,
      getAll: () => showing,
      onPress: (listener) => {
        press = listener;
      },
    },
    (path) => `demo:///?page=${path}`,
  );
  const call = async (method: string, args?: unknown) => plugin.methods[method]?.(args);
  return {
    plugin,
    call,
    start,
    before,
    press: (...args: Parameters<typeof press>) => press(...args),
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
