import type { SpeechProblem } from "./web";

export type EngineListener = {
  /** `start` and `end` are in milliseconds since 1970. */
  onText(text: { text: string; start: number; end: number; isFinal: boolean }): void;
  onLevel(level: number): void;
  /** It stopped listening by itself. `stop()` still gives the last words. */
  onEnd(reason: SpeechProblem): void;
};

/** Listens in one language, without a pause. */
export type EngineRun = {
  /** When it started to listen, in milliseconds since 1970. */
  startedAt: number;
  /** Replaces what the microphone hears with silence, without letting go of it. */
  setMuted(isMuted: boolean): Promise<void>;
  /** Stops listening at once, and resolves after the last words. */
  stop(): Promise<void>;
  /** Stops at once and drops what isn't transcribed yet. */
  cancel(): Promise<void>;
};

/** What turns speech into text. The rest of the plugin doesn't know which one it is. */
export type Engine = {
  getSupport(language: string): Promise<"installed" | "downloadable" | "unsupported">;
  download(language: string, onProgress: (progress: number) => void): Promise<void>;
  /** Asks for permission first, if needed. Only one run at a time. */
  start(language: string, listener: EngineListener, isMuted: boolean): Promise<EngineRun>;
  /** Lets other apps use the audio again. Between two runs it stays reserved. */
  release(): Promise<void>;
  /** Calls back when starting again may work, such as after a call. */
  onAvailable(callback: () => void): void;
};
