"use client";

import { NATIVE_EVENT, type NativeToWeb } from "@nextshell/protocol";
import { useEffect, useRef } from "react";
import { onNativeMessage, postToNative } from "./bridge";

/**
 * Tells every open page that something changed, including this one. In a browser only this page is
 * open. `data` must survive `JSON.stringify`.
 */
export function broadcast(name: string, data?: unknown) {
  const message = { type: "broadcast", name, data } satisfies NativeToWeb;
  window.dispatchEvent(new CustomEvent(NATIVE_EVENT, { detail: message }));
  postToNative(message);
}

/** Runs `onReceive` for each broadcast with this name. It can use the latest props and state. */
export function useBroadcast(name: string, onReceive: (data: unknown) => void) {
  const latest = useRef(onReceive);
  useEffect(() => {
    latest.current = onReceive;
  });
  useEffect(
    () =>
      onNativeMessage((message) => {
        if (message.type === "broadcast" && message.name === name) latest.current(message.data);
      }),
    [name],
  );
}
