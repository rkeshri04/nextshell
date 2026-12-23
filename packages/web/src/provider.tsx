"use client";

import { PROTOCOL_VERSION } from "@nextshell/protocol";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useTransition } from "react";
import { isNative, onNativeMessage, postToNative } from "./bridge";
import { setCanGoBack } from "./can-go-back";
import { closeKeyboardOnTouch, trackKeyboard } from "./keyboard";
import { afterPaint } from "./paint";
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
    if (wasOpening.current && !isOpening) reportOpened();
    wasOpening.current = isOpening;
  }, [isOpening]);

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
