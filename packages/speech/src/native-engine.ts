import { type NativeModule, requireOptionalNativeModule } from "expo";
import type { Engine } from "./engine";
import type { SpeechProblem } from "./web";

/** `run` says which one an event belongs to. */
type Events = {
  text(event: { run: number; text: string; start: number; end: number; isFinal: boolean }): void;
  level(event: { run: number; level: number }): void;
  ended(event: { run: number; reason: SpeechProblem }): void;
  download(event: { language: string; progress: number }): void;
  available(): void;
};

declare class SpeechModule extends NativeModule<Events> {
  getSupport(language: string): Promise<"installed" | "downloadable" | "unsupported">;
  download(language: string): Promise<void>;
  /** Returns when it started to listen. */
  start(run: number, language: string, isMuted: boolean): Promise<number>;
  setMuted(run: number, isMuted: boolean): Promise<void>;
  stop(run: number): Promise<void>;
  cancel(run: number): Promise<void>;
  release(): Promise<void>;
}

/** Null on Android. */
const module = requireOptionalNativeModule<SpeechModule>("NextshellSpeech");

function getModule() {
  if (!module) throw new Error("Speech isn't available on this device");
  return module;
}

let runs = 0;

/** Apple's `SpeechAnalyzer`, on the device. Needs iOS 26. */
export const nativeEngine: Engine = {
  getSupport: async (language) => module?.getSupport(language) ?? "unsupported",
  async download(language, onProgress) {
    const subscription = getModule().addListener("download", (event) => {
      if (event.language === language) onProgress(event.progress);
    });
    try {
      await getModule().download(language);
    } finally {
      subscription.remove();
    }
  },
  async start(language, listener, isMuted) {
    const native = getModule();
    const run = ++runs;
    const subscriptions = [
      native.addListener("text", (event) => event.run === run && listener.onText(event)),
      native.addListener("level", (event) => event.run === run && listener.onLevel(event.level)),
      native.addListener("ended", (event) => event.run === run && listener.onEnd(event.reason)),
    ];
    const end = (ending: Promise<void>) =>
      ending.finally(() => {
        for (const subscription of subscriptions) subscription.remove();
      });
    try {
      const startedAt = await native.start(run, language, isMuted);
      return {
        startedAt,
        setMuted: (next) => native.setMuted(run, next),
        stop: () => end(native.stop(run)),
        cancel: () => end(native.cancel(run)),
      };
    } catch (error) {
      await end(Promise.resolve());
      throw error;
    }
  },
  release: async () => module?.release(),
  onAvailable(callback) {
    module?.addListener("available", callback);
  },
};
