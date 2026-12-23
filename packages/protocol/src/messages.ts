/** Bump only for changes that older apps or sites can't safely ignore. */
export const PROTOCOL_VERSION = 1;

/** Appended to the webview's user agent, so pages can detect the shell before first paint. */
export const USER_AGENT_TOKEN = "NextShell";

export type WebToNative =
  /** The page has hydrated and can receive messages. */
  | { type: "ready"; protocol: number; path: string }
  /** A finger landed on a link. */
  | { type: "intent"; path: string }
  | { type: "navigate"; path: string; title?: string }
  /** A timing mark in epoch milliseconds, which are comparable across webviews on one device. */
  | { type: "mark"; name: string; path: string; at: number };

export type NativeToWeb =
  | {
      type: "init";
      protocol: number;
      platform: "ios" | "android";
      screenId: string;
      capabilities: string[];
    }
  | { type: "prefetch"; path: string }
  /** Go to a path with the page's own Next.js router. */
  | { type: "replace"; path: string };

type Check = (value: unknown) => boolean;

const string: Check = (v) => typeof v === "string";
const number: Check = (v) => typeof v === "number" && Number.isFinite(v);
const optionalString: Check = (v) => v === undefined || string(v);
const strings: Check = (v) => Array.isArray(v) && v.every(string);
const platform: Check = (v) => v === "ios" || v === "android";
/** A same-site path. `//host` and `/\host` are rejected because browsers read them as other origins. */
const path: Check = (v) => typeof v === "string" && /^\/(?![/\\])/.test(v);

type Schema<M extends { type: string }> = {
  [T in M["type"]]: Record<Exclude<keyof Extract<M, { type: T }>, "type">, Check>;
};

const webToNative: Schema<WebToNative> = {
  ready: { protocol: number, path },
  intent: { path },
  navigate: { path, title: optionalString },
  mark: { name: string, path, at: number },
};

const nativeToWeb: Schema<NativeToWeb> = {
  init: { protocol: number, platform, screenId: string, capabilities: strings },
  prefetch: { path },
  replace: { path },
};

function parse(schema: Record<string, Record<string, Check>>, input: unknown) {
  let value = input;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (typeof value !== "object" || value === null) return null;
  const message = value as Record<string, unknown>;
  if (typeof message.type !== "string" || !Object.hasOwn(schema, message.type)) return null;
  const fields = Object.entries(schema[message.type] ?? {});
  return fields.every(([key, check]) => check(message[key])) ? message : null;
}

/** Returns null for anything malformed or unknown, so newer peers don't break older ones. */
export const parseWebToNative = (input: unknown) => parse(webToNative, input) as WebToNative | null;
export const parseNativeToWeb = (input: unknown) => parse(nativeToWeb, input) as NativeToWeb | null;

/** The DOM event that carries native messages into the page. */
export const NATIVE_EVENT = "nextshell:message";

/** Builds the script that delivers a message. All data passes through JSON, never raw strings. */
export function toInjectedScript(message: NativeToWeb): string {
  const json = JSON.stringify(message)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return `window.dispatchEvent(new CustomEvent("${NATIVE_EVENT}",{detail:${json}}));true;`;
}
