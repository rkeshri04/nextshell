/** Why nothing was heard: a call or another app, a microphone that came or went, or an error. */
export type SpeechProblem = "interrupted" | "device" | "failed";

/** Times are in seconds from the start of the session, also after the engine has started again. */
type Stretch = { session: string; start: number; end: number };

/** Words that may still change. The next `text` event replaces them. */
export type PartialText = Stretch & { isFinal: false; text: string; language: string };

/** Together, `session` and `index` tell final texts and gaps apart, to save each only once. */
export type FinalText = Stretch & { isFinal: true; index: number; text: string; language: string };

/** A stretch that wasn't heard. Changing the language also leaves a short one. */
export type SpeechGap = Stretch & { index: number; reason: SpeechProblem | "language" };

export type SpeechSession = {
  session: string;
  language: string;
  isMuted: boolean;
  /** Seconds since the session started. */
  elapsed: number;
  /** Why nothing is being heard now. */
  problem: SpeechProblem | null;
};

/** For `usePlugin<SpeechPlugin>("speech")`. */
export type SpeechPlugin = {
  methods: {
    /** Whether this phone can transcribe a language, such as `en-US`, and has to download it first. */
    isSupported(args: { language: string }): { isSupported: boolean; needsDownload: boolean };
    /** Answers at once. `download` events tell how it goes. */
    download(args: { language: string }): void;
    /** Starts a session. Fails if one is running, or if the language isn't on the phone. */
    start(args: { language: string }): { session: string };
    /**
     * Lets go of the microphone within the session, or listens again. With `keepMicrophone`, the app hears
     * silence instead, so iOS doesn't suspend it and it can listen again while the phone is locked.
     */
    setMuted(args: { isMuted: boolean; keepMicrophone?: boolean }): void;
    setLanguage(args: { language: string }): void;
    /** Lets go of the microphone, and answers once the last words are in. */
    stop(): void;
    /** The running session, for a page that has just loaded or was asleep. */
    getSession(): SpeechSession | null;
  };
  events: {
    /** Final text is kept until a page has handled it. */
    text: PartialText | FinalText;
    /** Kept until a page has handled it. */
    gap: SpeechGap;
    /** How loud it is, from 0 to 1. */
    level: { level: number };
    /** Why nothing is being heard now, or null once it works again. */
    problem: { session: string; problem: SpeechProblem | null };
    /** `progress` is 1 once the language can be used. With an `error`, the download has stopped. */
    download: { language: string; progress: number; error?: string };
  };
};
