"use client";

import {
  type AnyPluginType,
  PLUGINS_TOKEN,
  type PluginErrorCode,
  type PluginType,
} from "@nextshell/protocol";
import { isNative, onNativeMessage, postToNative } from "./bridge";

/** Long enough for someone to answer a permission question. */
export const ANSWER_TIMEOUT_MS = 60_000;

export class PluginError extends Error {
  override name = "PluginError";
  constructor(
    readonly code: PluginErrorCode | "no-answer",
    message: string,
  ) {
    super(message);
  }
}

export type PluginHandle<T extends PluginType = AnyPluginType> = {
  /** Runs one of the plugin's methods. Rejects with a `PluginError`. */
  call<M extends keyof T["methods"] & string>(
    method: M,
    ...args: Parameters<T["methods"][M]>
  ): Promise<Awaited<ReturnType<T["methods"][M]>>>;
  /**
   * Runs `handler` for each event of this name, and returns a function that stops that. An event the
   * app keeps is confirmed once the handler has returned, or its promise has resolved. Otherwise it
   * comes again later.
   */
  on<E extends keyof T["events"] & string>(
    event: E,
    handler: (data: T["events"][E]) => void | Promise<void>,
  ): () => void;
};

/** Tells a call's answer apart from one meant for the document that was here before. */
const documentId = Math.random().toString(36).slice(2);
let calls = 0;

const key = () => window.nextshellKey ?? "";

function call(plugin: string, method: string, args?: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const id = `${documentId}-${++calls}`;
    // Before anything that needs cleaning up, in case `args` can't be sent.
    postToNative({ type: "call", key: key(), plugin, id, method, args });
    const stop = onNativeMessage((message) => {
      if ((message.type !== "result" && message.type !== "error") || message.id !== id) return;
      clearTimeout(timer);
      stop();
      if (message.type === "result") resolve(message.value);
      else reject(new PluginError(message.code, message.message));
    });
    const timer = setTimeout(() => {
      stop();
      reject(new PluginError("no-answer", `The app didn't answer ${plugin}.${method}()`));
    }, ANSWER_TIMEOUT_MS);
  });
}

const subscriptions = new Set<() => void>();

/**
 * Asks again for the events the app has kept, because some may not have arrived while the page was
 * asleep or loading in advance.
 */
export function listenAgain() {
  for (const listen of subscriptions) listen();
}

function on(plugin: string, event: string, handler: (data: unknown) => void | Promise<void>) {
  /** Kept events this handler has had, because the app can send one more than once. */
  const seen = new Set<number>();
  const listen = () => postToNative({ type: "listen", key: key(), plugin, event });
  const stop = onNativeMessage(async (message) => {
    if (message.type !== "event" || message.plugin !== plugin || message.event !== event) return;
    const { seq, data } = message;
    if (seq === undefined) return handler(data);
    if (seen.has(seq)) return;
    seen.add(seq);
    try {
      await handler(data);
      postToNative({ type: "confirm", key: key(), plugin, seq });
    } catch (error) {
      seen.delete(seq);
      console.error(`Couldn't handle the ${plugin} event "${event}"`, error);
    }
  });
  subscriptions.add(listen);
  listen();
  return () => {
    subscriptions.delete(listen);
    stop();
  };
}

const handles = new Map<string, PluginHandle>();

/** The plugin, or null when the app doesn't have it or the page isn't in an app. */
export function getPlugin(name: string): PluginHandle | null {
  if (!isNative()) return null;
  const names = navigator.userAgent.match(new RegExp(`${PLUGINS_TOKEN}/([a-z0-9,-]+)`))?.[1];
  if (!names?.split(",").includes(name)) return null;
  let handle = handles.get(name);
  if (!handle) {
    handle = {
      call: (method, ...[args]) => call(name, method, args),
      on: (event, handler) => on(name, event, handler),
    };
    handles.set(name, handle);
  }
  return handle;
}
