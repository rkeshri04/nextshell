import { definePlugin } from "@nextshell/native";
import type { Engine } from "./engine";
import { createSession, type Session } from "./session";
import type { Piece, Store } from "./store";
import type { SpeechPlugin } from "./web";

/** A long day of speech. More than that is still on the phone, and comes when the app opens again. */
const MAX_KEPT = 10_000;

/** Arguments come from a website. */
function getLanguage(args: unknown) {
  const language = (args as { language?: unknown } | undefined)?.language;
  if (typeof language !== "string" || !language) throw new Error("Needs a language, like en-US");
  return language;
}

export function createSpeech(engine: Engine, store: Store) {
  let session: Session | undefined;
  const downloads = new Set<string>();

  const plugin = definePlugin<SpeechPlugin>({
    name: "speech",
    maxKept: MAX_KEPT,
    methods: {
      async isSupported(args) {
        const support = await engine.getSupport(getLanguage(args));
        return {
          isSupported: support !== "unsupported",
          needsDownload: support === "downloadable",
        };
      },
      download(args) {
        const language = getLanguage(args);
        if (!downloads.has(language)) download(language);
      },
      async start(args) {
        const language = getLanguage(args);
        if (session) throw new Error("A session is already running");
        const next = createSession(engine, language, {
          onText: (text) => (text.isFinal ? keep("text", text) : plugin.emit("text", text)),
          onGap: (gap) => keep("gap", gap),
          onLevel: (level) => plugin.emit("level", { level }),
          onProblem: (problem) => plugin.emit("problem", { session: next.id, problem }),
        });
        // Before waiting, so a second call or signing out finds it.
        session = next;
        try {
          await next.start();
        } catch (error) {
          if (session === next) session = undefined;
          await next.cancel();
          throw error;
        }
        if (session !== next) throw new Error("Signed out");
        return { session: next.id };
      },
      async setMuted(args) {
        const { isMuted, keepMicrophone = false } = (args ?? {}) as Record<string, unknown>;
        if (typeof isMuted !== "boolean") throw new Error("setMuted() needs isMuted");
        if (typeof keepMicrophone !== "boolean") {
          throw new Error("keepMicrophone has to be true or false");
        }
        await getRunning().setMuted(isMuted, keepMicrophone);
      },
      async setLanguage(args) {
        const language = getLanguage(args);
        if ((await engine.getSupport(language)) !== "installed") {
          throw new Error(`${language} isn't on this phone`);
        }
        await getRunning().setLanguage(language);
      },
      async stop() {
        const last = session;
        await last?.stop();
        if (session === last) session = undefined;
      },
      getSession: () => session?.describe() ?? null,
    },
    onConfirm: (_event, piece) => store.remove(piece as Piece),
    onSignOut() {
      session?.cancel();
      session = undefined;
      store.clear();
    },
  });

  function getRunning() {
    if (!session) throw new Error("No session is running");
    return session;
  }

  /** Stored first, so it survives iOS ending the app right after. */
  function keep<E extends "text" | "gap">(event: E, piece: SpeechPlugin["events"][E] & Piece) {
    try {
      store.add(piece);
    } catch (error) {
      console.warn("Couldn't store speech", error);
    }
    plugin.emit(event, piece, { keep: true });
  }

  async function download(language: string) {
    downloads.add(language);
    let progress = 0;
    try {
      await engine.download(language, (next) => {
        // 1 means that it can be used, which is only so once it is installed.
        const rounded = Math.min(Math.floor(next * 100) / 100, 0.99);
        if (rounded <= progress) return;
        progress = rounded;
        plugin.emit("download", { language, progress });
      });
      plugin.emit("download", { language, progress: 1 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      plugin.emit("download", { language, progress, error: message });
    } finally {
      downloads.delete(language);
    }
  }

  engine.onAvailable(() => session?.unblock());
  // From before the app was closed.
  for (const piece of store.load()) {
    if ("reason" in piece) plugin.emit("gap", piece, { keep: true });
    else plugin.emit("text", piece, { keep: true });
  }
  return plugin;
}
