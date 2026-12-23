/** `#rgb`, `#rrggbb` or one of these names. `primary` and `secondary` suit light and dark. */
export type Color =
  | `#${string}`
  | "primary"
  | "secondary"
  | "white"
  | "black"
  | "gray"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "mint"
  | "teal"
  | "cyan"
  | "blue"
  | "indigo"
  | "purple"
  | "pink"
  | "brown"
  | "clear";

/** One color, or one for each appearance. The island is always black, so it takes `dark`. */
export type Colors = Color | { light: Color; dark: Color };

/** The space around any piece. Sizes are in points, like CSS pixels. */
export type Box = {
  padding?: number | { x?: number; y?: number };
  width?: number;
  height?: number;
  /** Takes all the width there is. */
  fill?: boolean;
  background?: Colors;
  /** Rounds the corners. */
  radius?: number;
  /** From 0 to 1. */
  opacity?: number;
};

export type Font = {
  size?: number;
  weight?: "light" | "regular" | "medium" | "semibold" | "bold" | "heavy";
  design?: "default" | "rounded" | "serif" | "monospaced";
  color?: Colors;
};

/** A moment, as in `Date.now()`. */
type Time = number;

export type Piece =
  /** The same as `{ text }`. */
  | string
  | (Box & Font & { text: string; lines?: number })
  /** An icon, by its SF Symbols name. */
  | (Box & Font & { symbol: string })
  /** Counts up `from` a moment, or down `to` one, also while the app is asleep. */
  | (Box & Font & { timer: { from: Time; pausedAt?: Time } | { to: Time; pausedAt?: Time } })
  /** From 0 to 1, or filling up by itself between two moments. */
  | (Box & {
      progress: number | { from: Time; to: Time };
      shape?: "bar" | "circle";
      color?: Colors;
    })
  /** Sends a `press` event with this `id`. */
  | (Box & {
      button: Piece;
      id: string;
      look?: "plain" | "tinted" | "filled";
      color?: Colors;
    })
  | (Box & { row: Piece[]; gap?: number; align?: "top" | "center" | "bottom" })
  | (Box & { column: Piece[]; gap?: number; align?: "left" | "center" | "right" })
  /** Pushes the pieces around it apart. */
  | { spacer: true };

/** What an activity shows in each place. Without a piece, that place is empty. */
export type LiveActivityContent = {
  /** On the Lock Screen, and briefly at the top on an iPhone without an island. */
  lockScreen: Piece;
  /** Behind `lockScreen`. */
  background?: Colors;
  /** The two sides of the island. */
  compactLeading?: Piece;
  compactTrailing?: Piece;
  /** When the island is shared with another app. `compactLeading` by default. */
  minimal?: Piece;
  /** The island when held. `leading` and `trailing` are beside the camera. */
  expanded?: { leading?: Piece; center?: Piece; trailing?: Piece; bottom?: Piece };
};

/** For `usePlugin<LiveActivityPlugin>("live-activity")`. */
export type LiveActivityPlugin = {
  methods: {
    /**
     * Fails if the user has turned Live Activities off for the app. `path` is the page a tap opens.
     * Without it, a tap only opens the app.
     */
    start(args: { content: LiveActivityContent; path?: string }): { id: string };
    /** Replaces everything it shows. Fails if the activity has ended. */
    update(args: { id: string; content: LiveActivityContent }): void;
    /**
     * Takes it away. With `stayFor`, it stays on the Lock Screen for that many seconds, at most 4 hours,
     * and shows `content` there.
     */
    end(args: { id: string; content?: LiveActivityContent; stayFor?: number }): void;
    /** Those still showing, also from before the app was closed. */
    getActive(): { ids: string[] };
  };
  events: {
    /** Someone tapped a button. Kept until a page has handled it. */
    press: { activity: string; button: string; at: number };
  };
};
