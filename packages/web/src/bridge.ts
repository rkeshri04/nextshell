"use client";

import {
  NATIVE_EVENT,
  type NativeToWeb,
  parseNativeToWeb,
  USER_AGENT_TOKEN,
  type WebToNative,
} from "@nextshell/protocol";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
    /** Set by the app in the page itself, for plugin messages. */
    nextshellKey?: string;
  }
}

/** Checks the user agent, because other apps' webviews can have `ReactNativeWebView` too. */
export const isNative = () =>
  typeof navigator !== "undefined" && navigator.userAgent.includes(`${USER_AGENT_TOKEN}/`);

/** Does nothing in a normal browser or on the server. */
export function postToNative(message: WebToNative) {
  if (isNative()) window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

export function onNativeMessage(handler: (message: NativeToWeb) => void) {
  const listener = (event: Event) => {
    const message = parseNativeToWeb((event as CustomEvent).detail);
    if (message) handler(message);
  };
  window.addEventListener(NATIVE_EVENT, listener);
  return () => window.removeEventListener(NATIVE_EVENT, listener);
}
