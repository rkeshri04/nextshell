import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Engine, EngineListener } from "./engine";
import { createSpeech } from "./plugin";
import { RETRY_MS } from "./session";
import type { Piece, Store } from "./store";

// Its index also loads React Native, which can't run here.
vi.mock("@nextshell/native", () => import("../../native/src/plugins"));

const START = new Date("2026-12-23T10:00:00Z").getTime();

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});
afterEach(() => {
  vi.useRealTimers();
});

const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

function createStore(pieces: Piece[] = []) {
  let stored = pieces;
  return {
    load: () => stored,
    add: (piece) => {
      stored = [...stored, piece];
    },
    remove: ({ session, index }) => {
      stored = stored.filter((piece) => piece.session !== session || piece.index !== index);
    },
    clear: () => {
      stored = [];
    },
  } satisfies Store;
}

type FakeRun = {
  language: string;
  isListening: boolean;
  isMuted: boolean;
  /** Said when the run is stopped, like the words the engine was still working on. */
  lastWords?: string;
  say(text: string, isFinal?: boolean): void;
  end: EngineListener["onEnd"];
  level: EngineListener["onLevel"];
};

function setUp(store = createStore()) {
  const runs: FakeRun[] = [];
  let available = () => {};
  const engine = {
    getSupport: vi.fn<Engine["getSupport"]>(async (language) =>
      language === "xx" ? "unsupported" : language === "de-DE" ? "downloadable" : "installed",
    ),
    download: vi.fn<Engine["download"]>(async () => {}),
    start: vi.fn<Engine["start"]>(async (language, listener, isMuted) => {
      expect(runs.some(({ isListening }) => isListening)).toBe(false);
      const run: FakeRun = {
        language,
        isListening: true,
        isMuted,
        say: (text, isFinal = true) =>
          listener.onText({ text, isFinal, start: Date.now() - 1000, end: Date.now() }),
        end(reason) {
          run.isListening = false;
          listener.onEnd(reason);
        },
        level: listener.onLevel,
      };
      runs.push(run);
      return {
        startedAt: Date.now(),
        async setMuted(next) {
          run.isMuted = next;
        },
        async stop() {
          run.isListening = false;
          if (run.lastWords) run.say(run.lastWords);
        },
        async cancel() {
          run.isListening = false;
        },
      };
    }),
    release: vi.fn(async () => {}),
    onAvailable: (callback: () => void) => {
      available = callback;
    },
  } satisfies Engine;

  const speech = createSpeech(engine, store);
  // biome-ignore lint/suspicious/noExplicitAny: Any event's data, compared with `toEqual`.
  const events: [name: string, data: any][] = [];
  speech.connect(({ event, data }) => events.push([event, data]));
  const call = async (method: string, args?: unknown) => speech.methods[method]?.(args);
  return {
    engine,
    runs,
    store,
    speech,
    call,
    available: () => available(),
    run: () => runs.at(-1) as FakeRun,
    /** The data of the events with this name. */
    got: (name: string) => events.filter(([event]) => event === name).map(([, data]) => data),
    start: () => call("start", { language: "en-US" }),
  };
}

test("sends words with their time in the session, and keeps the final ones", async () => {
  const { start, run, got, speech, store } = setUp();
  const { session } = (await start()) as { session: string };
  await wait(5);
  run().say(" Hel", false);
  run().say(" Hello. ");
  run().say("  ");
  run().level(0.4);
  const words = { session, start: 4, end: 5, language: "en-US" };
  const final = { ...words, text: "Hello.", isFinal: true, index: 0 };
  expect(got("text")).toEqual([{ ...words, text: "Hel", isFinal: false }, final]);
  expect(got("level")).toEqual([{ level: 0.4 }]);
  expect(speech.kept("text").map(({ data }) => data)).toEqual([final]);
  expect(store.load()).toEqual([final]);
});

test("a late confirmation removes the text from the phone, and only that text", async () => {
  const { start, run, speech, store } = setUp();
  await start();
  run().say("One.");
  run().say("Two.");
  await wait(3600);
  speech.confirm(speech.kept("text")[0]?.seq ?? 0);
  expect(store.load()).toMatchObject([{ text: "Two." }]);
});

test("text from before the app was closed waits for a page", () => {
  const text = { session: "a", start: 0, end: 1, text: "Old.", language: "en-US" };
  const stored: Piece[] = [
    { ...text, index: 0, isFinal: true },
    { session: "a", index: 1, start: 1, end: 2, reason: "device" },
  ];
  const { speech, store } = setUp(createStore(stored));
  expect(speech.kept("text")).toMatchObject([{ data: stored[0] }]);
  expect(speech.kept("gap")).toMatchObject([{ data: stored[1] }]);
  speech.confirm(speech.kept("text")[0]?.seq ?? 0);
  expect(store.load()).toEqual([stored[1]]);
});

test("still sends the text when it can't be stored", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const store = createStore();
  store.add = () => {
    throw new Error("Disk full");
  };
  const { start, run, got } = setUp(store);
  await start();
  run().say("Hello.");
  expect(got("text")).toHaveLength(1);
  expect(warn).toHaveBeenCalled();
});

test("only one session runs at a time", async () => {
  const { start, call, runs } = setUp();
  const first = start();
  await expect(start()).rejects.toThrow("already running");
  await first;
  await expect(start()).rejects.toThrow("already running");
  await call("stop");
  await start();
  expect(runs).toHaveLength(2);
});

test("a session that can't start leaves nothing behind", async () => {
  const { start, engine, call, got } = setUp();
  engine.start.mockRejectedValueOnce(new Error("No microphone"));
  await expect(start()).rejects.toThrow("No microphone");
  expect(await call("getSession")).toBeNull();
  expect(got("problem")).toEqual([]);
  expect(engine.release).toHaveBeenCalled();
  await start();
});

test("a device change starts again at once, and the times go on", async () => {
  const { start, run, runs, got } = setUp();
  await start();
  await wait(10);
  run().lastWords = "Before.";
  run().end("device");
  await wait(0);
  expect(runs).toHaveLength(2);
  await wait(10);
  run().say("After.");
  expect(got("text")).toMatchObject([
    { text: "Before.", index: 0, end: 10 },
    { text: "After.", index: 2, end: 20 },
  ]);
  expect(got("gap")).toMatchObject([{ index: 1, start: 10, end: 10, reason: "device" }]);
  expect(got("problem")).toMatchObject([{ problem: "device" }, { problem: null }]);
});

test("after a call, it waits until the engine says it can start again", async () => {
  const { start, run, runs, got, available, call, engine } = setUp();
  await start();
  await wait(10);
  run().end("interrupted");
  await wait(60);
  expect(runs).toHaveLength(1);
  expect(await call("getSession")).toMatchObject({ problem: "interrupted", elapsed: 70 });

  // iOS isn't ready yet. It tries again, and the call stays the reason.
  engine.start.mockRejectedValueOnce(new Error("Busy"));
  available();
  await wait(0);
  expect(runs).toHaveLength(1);
  expect(await call("getSession")).toMatchObject({ problem: "interrupted" });
  await wait(RETRY_MS / 1000);
  expect(runs).toHaveLength(2);
  expect(got("gap")).toMatchObject([{ start: 10, end: 72, reason: "interrupted" }]);
  expect(await call("getSession")).toMatchObject({ problem: null });
});

test("an engine that keeps failing is started again, with a pause", async () => {
  const { start, run, runs } = setUp();
  await start();
  run().end("failed");
  await wait(0);
  expect(runs).toHaveLength(1);
  await wait(RETRY_MS / 1000);
  expect(runs).toHaveLength(2);
});

test("an engine that ends while it is still starting is started again", async () => {
  const { start, runs, engine } = setUp();
  const real = engine.start.getMockImplementation() as Engine["start"];
  engine.start.mockImplementationOnce(async (language, listener, isMuted) => {
    const started = await real(language, listener, isMuted);
    runs[0]?.end("device");
    return started;
  });
  await start();
  await wait(0);
  expect(runs.map(({ isListening }) => isListening)).toEqual([false, true]);
});

test("muting lets go of the microphone and is no gap", async () => {
  const { start, run, runs, call, got, engine } = setUp();
  await start();
  run().lastWords = "Bye.";
  await call("setMuted", { isMuted: true });
  expect(run().isListening).toBe(false);
  expect(engine.release).toHaveBeenCalledOnce();
  expect(got("text")).toMatchObject([{ text: "Bye." }]);
  expect(await call("getSession")).toMatchObject({ isMuted: true });
  await wait(30);
  await call("setMuted", { isMuted: false });
  expect(runs).toHaveLength(2);
  expect(got("gap")).toEqual([]);
});

test("muting during a call ends the gap there", async () => {
  const { start, run, runs, call, got, available } = setUp();
  await start();
  run().end("interrupted");
  await wait(5);
  await call("setMuted", { isMuted: true });
  await wait(5);
  available();
  await wait(0);
  expect(runs).toHaveLength(1);
  expect(got("gap")).toMatchObject([{ start: 0, end: 5 }]);
});

test("changes the language within the session", async () => {
  const { start, runs, call, got } = setUp();
  await start();
  await call("setLanguage", { language: "fr-FR" });
  expect(runs.map(({ language }) => language)).toEqual(["en-US", "fr-FR"]);
  expect(got("gap")).toMatchObject([{ reason: "language" }]);
  expect(got("problem")).toEqual([]);
  await expect(call("setLanguage", { language: "de-DE" })).rejects.toThrow("isn't on this phone");
});

test("stopping gives the last words first", async () => {
  const { start, run, call, got, engine } = setUp();
  await start();
  run().lastWords = "The end.";
  await call("stop");
  expect(got("text")).toMatchObject([{ text: "The end." }]);
  expect(run().isListening).toBe(false);
  expect(engine.release).toHaveBeenCalledOnce();
  expect(await call("getSession")).toBeNull();
});

test("stopping during a call reports the gap and doesn't start again", async () => {
  const { start, run, runs, call, got } = setUp();
  await start();
  run().end("failed");
  await wait(1);
  await call("stop");
  await wait(60);
  expect(got("gap")).toMatchObject([{ start: 0, end: 1 }]);
  expect(runs).toHaveLength(1);
});

test("signing out drops everything and lets go of the microphone", async () => {
  const { start, run, runs, speech, store, call, got } = setUp();
  await start();
  run().say("Secret.");
  speech.signOut();
  expect(run().isListening).toBe(false);
  run().say("Late.");
  run().end("device");
  await wait(60);
  expect(runs).toHaveLength(1);
  expect(got("text")).toHaveLength(1);
  expect(speech.kept("text")).toEqual([]);
  expect(store.load()).toEqual([]);
  expect(await call("getSession")).toBeNull();
});

test("signing out while a session starts stops it", async () => {
  const { start, run, speech, call } = setUp();
  const starting = start();
  speech.signOut();
  await expect(starting).rejects.toThrow("Signed out");
  expect(run().isListening).toBe(false);
  expect(await call("getSession")).toBeNull();
});

test("signing out while the last words come in drops them", async () => {
  const { start, run, speech, call, got } = setUp();
  await start();
  run().lastWords = "Secret.";
  const stopping = call("stop");
  speech.signOut();
  await stopping;
  expect(got("text")).toEqual([]);
});

test("says what a language needs", async () => {
  const { call } = setUp();
  const ask = (language: string) => call("isSupported", { language });
  expect(await ask("en-US")).toEqual({ isSupported: true, needsDownload: false });
  expect(await ask("de-DE")).toEqual({ isSupported: true, needsDownload: true });
  expect(await ask("xx")).toEqual({ isSupported: false, needsDownload: false });
});

test("reports a download, and says 1 only once it is installed", async () => {
  const { call, got, engine } = setUp();
  const language = "de-DE";
  engine.download.mockImplementationOnce(async (_language, onProgress) => {
    for (const progress of [0, 0.501, 0.502, 1]) onProgress(progress);
  });
  await Promise.all([call("download", { language }), call("download", { language })]);
  await wait(0);
  expect(engine.download).toHaveBeenCalledOnce();
  expect(got("download").map(({ progress }) => progress)).toEqual([0.5, 0.99, 1]);

  engine.download.mockRejectedValueOnce(new Error("Offline"));
  await call("download", { language });
  await wait(0);
  expect(got("download").at(-1)).toEqual({ language, progress: 0, error: "Offline" });
});

test.each([
  ["start", undefined],
  ["start", { language: 1 }],
  ["isSupported", {}],
  ["setMuted", { isMuted: "yes" }],
  ["setMuted", { isMuted: true }],
])("%s refuses %j", async (method, args) => {
  await expect(setUp().call(method, args)).rejects.toThrow();
});
