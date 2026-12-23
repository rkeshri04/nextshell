import type {
  AnyPluginType,
  NativeToWeb,
  PluginErrorCode,
  PluginType,
  WebToNative,
} from "@nextshell/protocol";

/** Past this the oldest goes, so events nobody asks for can't fill the memory. */
export const MAX_KEPT_EVENTS = 1000;

type PluginEvent = Extract<NativeToWeb, { type: "event" }>;
type PluginMessage = Extract<WebToNative, { type: "call" | "listen" | "confirm" }>;

/** What `<Shell>` needs of a plugin, whatever its types are. */
export type ShellPlugin = {
  name: string;
  methods: Record<string, (args: unknown) => unknown>;
  /** Passes on events as they happen. Returns a function that stops that. */
  connect(send: (event: PluginEvent) => void): () => void;
  /** The events of this name that no page has confirmed yet, oldest first. */
  kept(event: string): PluginEvent[];
  confirm(seq: number): void;
  /** Drops the kept events, which may belong to the account that has signed out. */
  signOut(): void;
};

export type Plugin<T extends PluginType = AnyPluginType> = ShellPlugin & {
  /**
   * Sends an event to the pages that listen for it. With `keep`, it also waits until a page has
   * handled it, for pages that are asleep or not open. `data` must survive `JSON.stringify`.
   */
  emit<E extends keyof T["events"] & string>(
    event: E,
    data: T["events"][E],
    options?: { keep?: boolean },
  ): void;
};

type Definition<T extends PluginType> = {
  /** Lowercase letters, digits and dashes. */
  name: string;
  /** Arguments come from a website, so each method has to check its own. */
  methods: {
    [M in keyof T["methods"]]: (
      args: unknown,
    ) => ReturnType<T["methods"][M]> | Promise<Awaited<ReturnType<T["methods"][M]>>>;
  };
  /** How many events are kept. After that the oldest goes. 1000 by default. */
  maxKept?: number;
  /** A page has handled this kept event. */
  onConfirm?(event: string, data: unknown): void;
  /** Nobody is signed in to the site, or no longer. Kept events have been dropped already. */
  onSignOut?(): void;
};

/** Every plugin of the app by name, for `callPlugin`. */
const defined = new Map<string, ShellPlugin>();

/**
 * The native half of a plugin. It belongs to the app, not to a page, so what it starts carries on
 * when pages close or load again. Pass it to `<Shell plugins>`.
 */
export function definePlugin<T extends PluginType = AnyPluginType>({
  name,
  methods,
  maxKept = MAX_KEPT_EVENTS,
  onConfirm,
  onSignOut,
}: Definition<T>): Plugin<T> {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error(`Invalid plugin name: ${name}`);
  const senders = new Set<(event: PluginEvent) => void>();
  let waiting: PluginEvent[] = [];
  let lastSeq = 0;

  const plugin: Plugin<T> = {
    name,
    methods,
    emit(event, data, { keep = false } = {}) {
      const message: PluginEvent = { type: "event", plugin: name, event, data };
      if (keep) {
        // Fails here rather than each time the event is sent.
        JSON.stringify(data);
        message.seq = ++lastSeq;
        waiting.push(message);
        if (waiting.length > maxKept) waiting.shift();
      }
      for (const send of senders) send(message);
    },
    connect(send) {
      senders.add(send);
      return () => {
        senders.delete(send);
      };
    },
    kept: (event) => waiting.filter((message) => message.event === event),
    confirm(seq) {
      const confirmed = waiting.find((message) => message.seq === seq);
      if (!confirmed) return;
      waiting = waiting.filter((message) => message !== confirmed);
      onConfirm?.(confirmed.event, confirmed.data);
    },
    signOut() {
      waiting = [];
      onSignOut?.();
    },
  };
  defined.set(name, plugin);
  return plugin;
}

/** The answer to a page's call. Never throws. */
async function answerCall(
  plugin: ShellPlugin | undefined,
  { plugin: name, id, method, args }: Omit<Extract<WebToNative, { type: "call" }>, "type" | "key">,
): Promise<NativeToWeb> {
  const error = (code: PluginErrorCode, message: string): NativeToWeb => ({
    type: "error",
    plugin: name,
    id,
    code,
    message,
  });
  if (!plugin) return error("unknown-plugin", `The app has no plugin "${name}"`);
  const run = Object.hasOwn(plugin.methods, method) ? plugin.methods[method] : undefined;
  if (!run) return error("unknown-method", `"${name}" has no method "${method}"`);
  try {
    const value = await run(args);
    // Fails here if the value can't be sent.
    JSON.stringify(value);
    return { type: "result", plugin: name, id, value };
  } catch (cause) {
    return error("failed", cause instanceof Error ? cause.message : String(cause));
  }
}

/** Runs a method of one of the app's plugins, also while no page is open or awake. Rejects if it fails. */
export async function callPlugin(plugin: string, method: string, args?: unknown): Promise<unknown> {
  const answer = await answerCall(defined.get(plugin), { plugin, id: "", method, args });
  if (answer.type === "error") throw new Error(answer.message);
  return answer.type === "result" ? answer.value : undefined;
}

/**
 * Handles one page's message for a plugin, and replies to that page. The spare is a page nobody
 * sees, so it gets no kept events: it would confirm them for the pages that should have them.
 */
export function handlePluginMessage(
  plugins: readonly ShellPlugin[],
  message: PluginMessage,
  reply: (message: NativeToWeb) => void,
  isSpare: boolean,
): void {
  const plugin = plugins.find(({ name }) => name === message.plugin);
  switch (message.type) {
    case "call":
      answerCall(plugin, message).then(reply);
      return;
    case "listen":
      if (!isSpare) for (const event of plugin?.kept(message.event) ?? []) reply(event);
      return;
    case "confirm":
      plugin?.confirm(message.seq);
  }
}
