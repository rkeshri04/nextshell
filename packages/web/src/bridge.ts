"use client";

import {
  NATIVE_EVENT,
  type NativeToWeb,
  parseNativeToWeb,
  type WebToNative,
} from "@nextshell/protocol";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

let capabilities: string[] = [];

/** Does nothing in a normal browser or on the server. */
export function postToNative(message: WebToNative) {
  if (typeof window === "undefined") return;
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

/** Installed apps update slowly, so check before relying on a shell feature. */
export const hasCapability = (name: string) => capabilities.includes(name);

export function onNativeMessage(handler: (message: NativeToWeb) => void) {
  const listener = (event: Event) => {
    const message = parseNativeToWeb((event as CustomEvent).detail);
    if (!message) return;
    if (message.type === "init") capabilities = message.capabilities;
    handler(message);
  };
  window.addEventListener(NATIVE_EVENT, listener);
  return () => window.removeEventListener(NATIVE_EVENT, listener);
}
