"use client";

import { useSyncExternalStore } from "react";

let canGoBack = false;
const listeners = new Set<() => void>();

/** Called by `NativeProvider`, so the answer is there before any component asks. */
export function setCanGoBack(value: boolean) {
  canGoBack = value;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether `router.back()` would do something in the app. Always false in a browser. */
export const useCanGoBack = () =>
  useSyncExternalStore(
    subscribe,
    () => canGoBack,
    () => false,
  );
