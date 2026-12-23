"use client";

import { PROTOCOL_VERSION } from "@nextshell/protocol";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useTransition } from "react";
import { isNative, onNativeMessage, postToNative } from "./bridge";
import { setCanGoBack } from "./can-go-back";
import { closeKeyboardOnTouch, trackKeyboard } from "./keyboard";
import { afterPaint } from "./paint";
import { listenAgain } from "./plugins";
import { trackPresses } from "./presses";
import { restoreScroll, trackScroll } from "./scroll";

const reportOpened = () => afterPaint(() => postToNative({ type: "opened" }));

export function NativeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isOpening, startOpening] = useTransition();
  const wasOpening = useRef(false);

  useEffect(() => {
    const unsubscribe = onNativeMessage((message) => {
      // `replace`, so there is no way back to the page this webview was on before.
      if (message.type === "open") startOpening(() => router.replace(message.path));
      if (message.type === "prefetch") router.prefetch(message.path);
      if (message.type === "screen") setCanGoBack(message.canGoBack);
      if (message.type === "scroll") restoreScroll(message.y, reportOpened);
    });
    postToNative({ type: "ready", protocol: PROTOCOL_VERSION });
    return unsubscribe;
  }, [router]);

  useEffect(() => {
    if (wasOpening.current && !isOpening) {
      reportOpened();
      // What a component kept from the last page asked for while this one waited in advance.
      listenAgain();
    }
    wasOpening.current = isOpening;
  }, [isOpening]);

  useEffect(() => {
    // Some events may not have arrived while the page was out of sight.
    const listenWhenVisible = () => {
      if (document.visibilityState === "visible") listenAgain();
    };
    document.addEventListener("visibilitychange", listenWhenVisible);
    return () => document.removeEventListener("visibilitychange", listenWhenVisible);
  }, []);

  useEffect(() => {
    if (!isNative()) return;
    const stops = [
      trackPresses(),
      closeKeyboardOnTouch(),
      trackKeyboard(),
      trackScroll((y) => postToNative({ type: "scroll", y })),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, []);

  return children;
}
