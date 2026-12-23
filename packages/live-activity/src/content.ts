import type { ButtonAction, LiveActivityContent, LiveActivityViews, Piece } from "./web";

/**
 * iOS allows 4096 bytes for everything about an activity. The rest is for what `expo-widgets` adds
 * around the content.
 */
export const MAX_BYTES = 3900;
/** iOS removes an ended activity from the Lock Screen after this many seconds. */
const MAX_STAY = 4 * 60 * 60;

/** Content whose images are names of files in `folder`, which would take up more in each of them. */
export type ReadyContent = (LiveActivityContent | LiveActivityViews) & { folder?: string };
/** What the layout puts in a button, as JSON, and the app gets back when it is tapped. */
export type Target = Omit<ButtonAction, "content" | "view"> & {
  id: string;
  content?: ReadyContent;
};

const COLOR_NAMES =
  "primary secondary white black gray red orange yellow green mint teal cyan blue indigo purple pink brown clear";
const COLORS = new Set(COLOR_NAMES.split(" "));

type Check = (value: unknown, at: string) => void;
type Fields = Record<string, Check>;

function fail(at: string, problem: string): never {
  throw new Error(`${at} ${problem}`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text: Check = (value, at) => {
  if (typeof value !== "string") fail(at, "has to be a string");
};
const name: Check = (value, at) => {
  if (typeof value !== "string" || !value) fail(at, "has to be a string that isn't empty");
};
const address: Check = (value, at) => {
  if (typeof value !== "string" || !/^https?:\/\/\S+$/i.test(value)) {
    fail(at, "has to be a full address, like https://shop.example/logo.png");
  }
};
const pagePath: Check = (value, at) => {
  if (typeof value !== "string" || !value.startsWith("/")) {
    fail(at, "has to be a page's path, like /orders/7");
  }
};
const boolean: Check = (value, at) => {
  if (typeof value !== "boolean") fail(at, "has to be true or false");
};
const between =
  (min: number, max: number): Check =>
  (value, at) => {
    if (typeof value !== "number" || !(value >= min && value <= max)) {
      fail(at, `has to be a number from ${min} to ${max}`);
    }
  };
const size = between(0, 1000);
const fraction = between(0, 1);
/** The latest moment a `Date` can hold. */
const time = between(0, 8.64e15);
const oneOf =
  (...allowed: string[]): Check =>
  (value, at) => {
    if (!allowed.includes(value as string)) fail(at, `has to be one of ${allowed.join(", ")}`);
  };
const color: Check = (value, at) => {
  if (typeof value === "string") {
    if (!COLORS.has(value) && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
      fail(at, "has to be #rgb, #rrggbb or the name of a color");
    }
  } else {
    object(value, at, { light: color, dark: color });
  }
};

/** Leaves out what it doesn't know, so an app can show what a newer site sends. */
function object(value: unknown, at: string, required: Fields, optional: Fields = {}) {
  if (!isObject(value)) fail(at, "has to be an object");
  for (const [key, check] of Object.entries(required)) check(value[key], `${at}.${key}`);
  for (const [key, check] of Object.entries(optional)) {
    if (value[key] !== undefined) check(value[key], `${at}.${key}`);
  }
}

const padding: Check = (value, at) =>
  isObject(value) ? object(value, at, {}, { x: size, y: size }) : size(value, at);
const box: Fields = {
  padding,
  width: size,
  height: size,
  fill: boolean,
  background: color,
  radius: size,
  opacity: fraction,
};
const font: Fields = {
  size,
  weight: oneOf("light", "regular", "medium", "semibold", "bold", "heavy"),
  design: oneOf("default", "rounded", "serif", "monospaced"),
  color,
};

const timer: Check = (value, at) => {
  if (!isObject(value) || (value.from === undefined) === (value.to === undefined)) {
    fail(at, "needs either from or to");
  }
  object(value, at, {}, { from: time, to: time, pausedAt: time });
};
const progress: Check = (value, at) => {
  if (!isObject(value)) return fraction(value, at);
  object(value, at, { from: time, to: time });
  // iOS ends the drawing process for a range that runs backwards.
  if ((value.from as number) >= (value.to as number)) fail(at, "needs a from before its to");
};
const pieces: Check = (value, at) => {
  if (!Array.isArray(value)) fail(at, "has to be a list");
  value.forEach((item, i) => {
    piece(item, `${at}[${i}]`);
  });
};
const spacer: Check = (value, at) => {
  if (value !== true) fail(at, "has to be true");
};

/** Each kind of piece, by the key that tells it apart. */
const KINDS: Record<string, { required: Fields; optional: Fields }> = {
  text: { required: { text }, optional: { ...box, ...font, lines: between(1, 20) } },
  image: { required: { image: address, width: size, height: size }, optional: box },
  symbol: { required: { symbol: name }, optional: { ...box, ...font } },
  timer: { required: { timer }, optional: { ...box, ...font } },
  progress: { required: { progress }, optional: { ...box, shape: oneOf("bar", "circle"), color } },
  button: {
    required: { button: (value, at) => piece(value, at), id: name },
    optional: { ...box, opens: pagePath, look: oneOf("plain", "tinted", "filled"), color },
  },
  row: {
    required: { row: pieces },
    optional: { ...box, gap: size, align: oneOf("top", "center", "bottom") },
  },
  column: {
    required: { column: pieces },
    optional: { ...box, gap: size, align: oneOf("left", "center", "right") },
  },
  spacer: { required: { spacer }, optional: {} },
};

function piece(value: unknown, at: string) {
  if (typeof value === "string") return;
  const kinds = isObject(value) ? Object.keys(KINDS).filter((kind) => kind in value) : [];
  const kind = KINDS[kinds[0] ?? ""];
  if (!kind || kinds.length > 1) {
    fail(at, `has to be a string or have exactly one of ${Object.keys(KINDS).join(", ")}`);
  }
  object(value, at, kind.required, kind.optional);
}

const expanded: Check = (value, at) =>
  object(value, at, {}, { leading: piece, center: piece, trailing: piece, bottom: piece });

/** Whether an ended activity can stay on the Lock Screen for this long. */
export const checkStay = between(0, MAX_STAY);

const call: Check = (value, at) => object(value, at, { plugin: name, method: name });
/** `views` are the names a button can switch to. */
const actions =
  (views: string[]): Check =>
  (value, at) => {
    if (!isObject(value)) fail(at, "has to be an object");
    const view: Check =
      views.length > 0
        ? oneOf(...views)
        : (_value, place) => fail(place, "needs content with views");
    for (const [id, action] of Object.entries(value)) {
      object(action, `${at}.${id}`, {}, { call, content, view, stayFor: checkStay });
      const { content: next, view: other } = action as ButtonAction;
      if (next && other !== undefined) fail(`${at}.${id}`, "can't have both content and view");
    }
  };

const content: Check = (value, at) => contentWith([])(value, at);

const contentWith =
  (views: string[]): Check =>
  (value, at) => {
    object(
      value,
      at,
      { lockScreen: piece },
      {
        background: color,
        compactLeading: piece,
        compactTrailing: piece,
        minimal: piece,
        expanded,
        actions: actions(views),
      },
    );
    const checked = value as LiveActivityContent;
    const buttons = getPieces(checked).filter((part) => "button" in part);
    for (const id of Object.keys(checked.actions ?? {})) {
      const own = buttons.filter((button) => button.id === id);
      if (own.length === 0) fail(`${at}.actions.${id}`, "has no button with this id");
      if (own.some(({ opens }) => opens !== undefined)) {
        fail(`${at}.actions.${id}`, "never runs, because its button opens a page");
      }
    }
  };

const viewed: Check = (value, at) => {
  object(value, at, {
    view: name,
    views: (views, place) => isObject(views) || fail(place, "has to be an object"),
  });
  const { view, views } = value as { view: string; views: Record<string, unknown> };
  const names = Object.keys(views);
  oneOf(...names)(view, `${at}.view`);
  for (const key of names) contentWith(names)(views[key], `${at}.views.${key}`);
};

/** A piece and all those inside it, without plain strings. */
function unfold(part?: Piece): Exclude<Piece, string>[] {
  if (part === undefined || typeof part === "string") return [];
  let inside: Piece[] = [];
  if ("button" in part) inside = [part.button];
  else if ("row" in part) inside = part.row;
  else if ("column" in part) inside = part.column;
  return [part, ...inside.flatMap(unfold)];
}

function getPieces({ expanded: held = {}, ...places }: LiveActivityContent) {
  return [
    places.lockScreen,
    places.compactLeading,
    places.compactTrailing,
    places.minimal,
    held.leading,
    held.center,
    held.trailing,
    held.bottom,
  ].flatMap(unfold);
}

/** Also those that a button shows next. */
function getAllPieces(from: LiveActivityContent | LiveActivityViews): Exclude<Piece, string>[] {
  if ("views" in from) return Object.values(from.views).flatMap(getAllPieces);
  return [
    ...getPieces(from),
    ...Object.values(from.actions ?? {}).flatMap((next) =>
      next.content ? getAllPieces(next.content) : [],
    ),
  ];
}

export const getImages = (from: LiveActivityContent | LiveActivityViews) =>
  getAllPieces(from).filter((part) => "image" in part);

/**
 * A copy whose buttons that open a page have the whole link instead of its path. Without any, the content
 * itself.
 */
export function addLinks(from: ReadyContent, getLink: (path: string, button: string) => string) {
  const hasLink = (part: Exclude<Piece, string>) => "button" in part && part.opens !== undefined;
  if (!getAllPieces(from).some(hasLink)) return from;
  const copy: ReadyContent = JSON.parse(JSON.stringify(from));
  for (const part of getAllPieces(copy)) {
    if ("button" in part && part.opens !== undefined) part.opens = getLink(part.opens, part.id);
  }
  return copy;
}

/** Content comes from a website, and a mistake in it would otherwise only show as an empty island. */
export function checkContent(value: unknown): LiveActivityContent | LiveActivityViews {
  const check = isObject(value) && "views" in value ? viewed : content;
  check(value, "content");
  return value as LiveActivityContent | LiveActivityViews;
}

/** `expo-widgets` puts the content's JSON in a string, so its quotes and slashes take up more. */
export function checkSize(value: ReadyContent) {
  const json = JSON.stringify(JSON.stringify(value)).replaceAll("/", "\\/");
  const bytes = new TextEncoder().encode(json).length;
  if (bytes > MAX_BYTES) fail("content", `is too large: ${bytes} bytes, and at most ${MAX_BYTES}`);
}
