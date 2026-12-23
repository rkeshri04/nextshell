"use client";

import { PROTOCOL_VERSION } from "@nextshell/protocol";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useTransition } from "react";
import { isNative, onNativeMessage, postToNative } from "./bridge";
import { closeKeyboardOnTouch } from "./keyboard";
import { trackPresses } from "./presses";
import { restoreScroll, trackScroll } from "./scroll";

export function NativeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isOpening, startOpening] = useTransition();
  const wasOpening = useRef(false);

  useEffect(() => {
    const unsubscribe = onNativeMessage((message) => {
      // `replace`, so there is no way back to the page this webview was on before.
      if (message.type === "open") startOpening(() => router.replace(message.path));
      if (message.type === "prefetch") router.prefetch(message.path);
      if (message.type === "scroll") {
        restoreScroll(message.y, () => postToNative({ type: "opened" }));
      }
    });
    postToNative({ type: "ready", protocol: PROTOCOL_VERSION });
    return unsubscribe;
  }, [router]);

  useEffect(() => {
    if (wasOpening.current && !isOpening) postToNative({ type: "opened" });
    wasOpening.current = isOpening;
  }, [isOpening]);

  useEffect(() => {
    if (!isNative()) return;
    const stops = [
      trackPresses(),
      closeKeyboardOnTouch(),
      trackScroll((y) => postToNative({ type: "scroll", y })),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, []);

  return children;
}
