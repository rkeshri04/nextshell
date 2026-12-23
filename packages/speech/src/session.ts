import type { Engine, EngineListener, EngineRun } from "./engine";
import type { FinalText, PartialText, SpeechGap, SpeechProblem, SpeechSession } from "./web";

/** Before trying again after an error. */
export const RETRY_MS = 2000;

type Output = {
  onText(text: PartialText | FinalText): void;
  onGap(gap: SpeechGap): void;
  onLevel(level: number): void;
  onProblem(problem: SpeechProblem | null): void;
};

/**
 * Keeps an engine listening until told otherwise. Every change, by the user or by the phone, ends the
 * engine's run, and `settle` starts another one if it should be listening.
 */
export function createSession(engine: Engine, firstLanguage: string, output: Output) {
  const startedAt = Date.now();
  const id = `${startedAt}-${Math.random().toString(36).slice(2, 8)}`;
  let language = firstLanguage;
  let isMuted = false;
  /** Muted, but still holding the microphone, so iOS keeps the app running. */
  let keepsMicrophone = false;
  let isOver = false;
  let isCancelled = false;
  let count = 0;

  let run: (EngineRun & { language: string; isMuted: boolean; hasEnded: boolean }) | undefined;
  /** Since when nothing is heard, although it should be. */
  let lost: { at: number; reason: SpeechGap["reason"] } | undefined;
  let problem: SpeechProblem | null = null;
  /** Starting again has no use yet. */
  let isBlocked = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let settled: Promise<void> = Promise.resolve();

  const needsMicrophone = () => !isOver && (!isMuted || keepsMicrophone);

  const seconds = (time: number) => Math.max(0, (time - startedAt) / 1000);

  function setProblem(next: SpeechProblem | null) {
    if (problem === next || isCancelled) return;
    problem = next;
    output.onProblem(next);
  }

  function lose(reason: SpeechProblem) {
    if (!needsMicrophone()) return;
    // While muted nothing is missing, but the microphone has to come back all the same.
    if (!isMuted) {
      lost ??= { at: Date.now(), reason };
      // Trying again during a call fails, but the call is still the reason.
      setProblem(lost.reason === "language" ? reason : lost.reason);
    }
    // After a call, the engine says when. A device change can be handled right away.
    isBlocked = reason !== "device";
    clearTimeout(retry);
    if (reason === "failed") retry = setTimeout(unblock, RETRY_MS);
  }

  /** Nothing is missing anymore, or on purpose. */
  function endGap(at: number) {
    if (lost && !isCancelled) {
      const { at: start, reason } = lost;
      output.onGap({
        session: id,
        index: count++,
        start: seconds(start),
        end: seconds(at),
        reason,
      });
    }
    lost = undefined;
    setProblem(null);
  }

  async function listen() {
    const current = { language, isMuted, hasEnded: false };
    const listener: EngineListener = {
      onText({ text, start, end, isFinal }) {
        const trimmed = text.trim();
        if (isCancelled || !trimmed) return;
        const words = {
          session: id,
          start: seconds(start),
          end: seconds(end),
          text: trimmed,
          language: current.language,
        };
        output.onText(
          isFinal ? { ...words, isFinal, index: count++ } : { ...words, isFinal: false },
        );
      },
      onLevel(level) {
        if (!isCancelled) output.onLevel(level);
      },
      onEnd(reason) {
        current.hasEnded = true;
        lose(reason);
        settle();
      },
    };
    const started = await engine.start(language, listener, isMuted);
    run = Object.assign(current, started);
    // Signed out in the meantime.
    if (isCancelled) return cancel();
    if (!current.hasEnded) endGap(started.startedAt);
  }

  async function step() {
    if (run && (run.hasEnded || !needsMicrophone() || run.language !== language)) {
      const last = run;
      if (needsMicrophone() && !isMuted && !last.hasEnded) {
        lost ??= { at: Date.now(), reason: "language" };
      }
      run = undefined;
      await last.stop().catch(() => {});
    }
    if (!needsMicrophone()) return engine.release().catch(() => {});
    if (run && run.isMuted !== isMuted) {
      run.isMuted = isMuted;
      await run.setMuted(isMuted).catch(() => {});
    }
    if (run || isBlocked) return;
    try {
      await listen();
    } catch {
      lose("failed");
    }
  }

  /** One step at a time, so there are never two runs. */
  function settle() {
    settled = settled.then(step);
    return settled;
  }

  function unblock() {
    isBlocked = false;
    clearTimeout(retry);
    return settle();
  }

  function cancel() {
    isOver = true;
    isCancelled = true;
    clearTimeout(retry);
    const last = run;
    run = undefined;
    return (last?.cancel() ?? Promise.resolve()).catch(() => {}).then(() => engine.release());
  }

  return {
    id,
    /** Rejects if it can't listen. The session is then of no use. */
    start() {
      const first = listen();
      settled = first.catch(() => {});
      return first;
    },
    setMuted(next: boolean, keepMicrophone = false) {
      isMuted = next;
      keepsMicrophone = next && keepMicrophone;
      if (isMuted) endGap(Date.now());
      return unblock();
    },
    setLanguage(next: string) {
      language = next;
      return unblock();
    },
    /** Resolves after the last words. */
    stop() {
      isOver = true;
      endGap(Date.now());
      return unblock();
    },
    /** Lets go of the microphone at once. Nothing more comes out of this session. */
    cancel,
    /** For when starting again may work now. */
    unblock,
    describe: (): SpeechSession => ({
      session: id,
      language,
      isMuted,
      elapsed: seconds(Date.now()),
      problem,
    }),
  };
}

export type Session = ReturnType<typeof createSession>;
