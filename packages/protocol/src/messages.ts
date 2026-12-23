/** Bump only for changes that older apps or sites can't safely ignore. */
export const PROTOCOL_VERSION = 1;

/** Appended to the webview's user agent, so pages can detect the shell before first paint. */
export const USER_AGENT_TOKEN = "NextShell";

export type HeaderAction = {
  label: string;
  /** SF Symbol name. iOS only. Android shows the label. */
  icon?: string;
};

/** Colors as `#rrggbb`. The app uses its own for those the site leaves out. */
export type SiteColors = { background?: string; bar?: string; text?: string; tint?: string };

const HAPTIC_STYLES = [
  "selection",
  "light",
  "medium",
  "heavy",
  "success",
  "warning",
  "error",
] as const;
export type HapticStyle = (typeof HAPTIC_STYLES)[number];

/** Lists the app's plugins in the user agent, so pages know them before first paint. */
export const PLUGINS_TOKEN = "NextShellPlugins";

/** What a plugin can do, shared by its native half and the site. */
export type PluginType = {
  /** Each takes at most one argument, and its argument and result must survive `JSON.stringify`. */
  methods: Record<string, (args: never) => unknown>;
  /** The data each event carries. */
  events: Record<string, unknown>;
};

/** A plugin whose types aren't known. */
export type AnyPluginType = {
  methods: Record<string, (args?: unknown) => unknown>;
  events: Record<string, unknown>;
};

const PLUGIN_ERRORS = ["unknown-plugin", "unknown-method", "failed"] as const;
/** Why the app couldn't answer a call. */
export type PluginErrorCode = (typeof PLUGIN_ERRORS)[number];

/** `key` shows that the page itself sent this, and not a frame inside it. */
type FromPlugin = { key: string; plugin: string };

export type WebToNative =
  /** The page has hydrated and can receive messages. */
  | { type: "ready"; protocol: number }
  /** A link to another page was followed. The app decides how to open it. */
  | { type: "navigate"; path: string; title?: string }
  /** A finger landed on a link, so the app can get the page ready. */
  | { type: "prefetch"; path: string }
  /** The page asked for with `open`, or the position asked for with `scroll`, has painted. */
  | { type: "opened" }
  /** The page has scrolled and come to rest, so the app can return here if it reloads the page. */
  | { type: "scroll"; y: number }
  /** `router.back()` was called. The app decides what to go back to. */
  | { type: "back" }
  /** What the page's native header shows. Without a title, it shows the link's or the tab's. */
  | { type: "header"; title?: string; actions: HeaderAction[] }
  /** Whether someone is signed in to the site. */
  | { type: "session"; signedIn: boolean }
  /** The site's colors, for the app's bars. `isDark` is missing when the site didn't say. */
  | { type: "theme"; colors: SiteColors; isDark?: boolean }
  /** The page wants the whole screen, without the app's bars, or no longer does. */
  | { type: "fullScreen"; isFullScreen: boolean }
  /** How dark the backdrop of the page's dialog is, from 0 to 1. 0 when no dialog is open. */
  | { type: "backdrop"; opacity: number }
  /** Something changed that other open pages may show. The app passes it on to them. */
  | { type: "broadcast"; name: string; data?: unknown }
  | { type: "haptic"; style: HapticStyle }
  /** Runs a plugin's method. The app answers with `result` or `error` and the same `id`. */
  | (FromPlugin & { type: "call"; id: string; method: string; args?: unknown })
  /** The page wants a plugin's events of this name, starting with those the app has kept. */
  | (FromPlugin & { type: "listen"; event: string })
  /** The page has handled a kept event, so the app can drop it. */
  | (FromPlugin & { type: "confirm"; seq: number });

export type NativeToWeb =
  /** Show another page in place of this one, with the page's own Next.js router. */
  | { type: "open"; path: string }
  /** Get another page ready to open. */
  | { type: "prefetch"; path: string }
  /** Go back to where the page was before the app reloaded it. */
  | { type: "scroll"; y: number }
  /** Whether `back` would do something now. */
  | { type: "screen"; canGoBack: boolean }
  /** A header action was tapped. */
  | { type: "action"; label: string }
  /** Another page called `broadcast()`. */
  | { type: "broadcast"; name: string; data?: unknown }
  | { type: "result"; plugin: string; id: string; value?: unknown }
  | { type: "error"; plugin: string; id: string; code: PluginErrorCode; message: string }
  /** Something a plugin reports. Only a kept event has a `seq`, to confirm it with. */
  | { type: "event"; plugin: string; event: string; data?: unknown; seq?: number };

type Check = (value: unknown) => boolean;

const string: Check = (v) => typeof v === "string";
const number: Check = (v) => typeof v === "number" && Number.isFinite(v);
const fraction: Check = (v) => typeof v === "number" && v >= 0 && v <= 1;
const boolean: Check = (v) => typeof v === "boolean";
const anything: Check = () => true;
const hapticStyle: Check = (v) => HAPTIC_STYLES.includes(v as HapticStyle);
const pluginError: Check = (v) => PLUGIN_ERRORS.includes(v as PluginErrorCode);
const optionalNumber: Check = (v) => v === undefined || number(v);
const optionalString: Check = (v) => v === undefined || string(v);
const optionalBoolean: Check = (v) => v === undefined || boolean(v);
const optionalHex: Check = (v) =>
  v === undefined || (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v));
const siteColors: Check = (v) => {
  if (typeof v !== "object" || v === null) return false;
  const { background, bar, text, tint } = v as SiteColors;
  return [background, bar, text, tint].every(optionalHex);
};
/** A same-site path. `//host` and `/\host` are rejected because browsers read them as other origins. */
const path: Check = (v) => typeof v === "string" && /^\/(?![/\\])/.test(v);
const headerActions: Check = (v) =>
  Array.isArray(v) && v.every((action) => string(action?.label) && optionalString(action.icon));

type Schema<M extends { type: string }> = {
  [T in M["type"]]: Record<Exclude<keyof Extract<M, { type: T }>, "type">, Check>;
};

const webToNative: Schema<WebToNative> = {
  ready: { protocol: number },
  navigate: { path, title: optionalString },
  prefetch: { path },
  opened: {},
  scroll: { y: number },
  back: {},
  header: { title: optionalString, actions: headerActions },
  session: { signedIn: boolean },
  theme: { colors: siteColors, isDark: optionalBoolean },
  fullScreen: { isFullScreen: boolean },
  backdrop: { opacity: fraction },
  broadcast: { name: string, data: anything },
  haptic: { style: hapticStyle },
  call: { key: string, plugin: string, id: string, method: string, args: anything },
  listen: { key: string, plugin: string, event: string },
  confirm: { key: string, plugin: string, seq: number },
};

const nativeToWeb: Schema<NativeToWeb> = {
  open: { path },
  prefetch: { path },
  scroll: { y: number },
  screen: { canGoBack: boolean },
  action: { label: string },
  broadcast: { name: string, data: anything },
  result: { plugin: string, id: string, value: anything },
  error: { plugin: string, id: string, code: pluginError, message: string },
  event: { plugin: string, event: string, data: anything, seq: optionalNumber },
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
