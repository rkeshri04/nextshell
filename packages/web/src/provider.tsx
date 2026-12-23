"use client";

import { PROTOCOL_VERSION } from "@nextshell/protocol";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { onNativeMessage, postToNative } from "./bridge";

export function NativeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onNativeMessage((message) => {
      if (message.type === "prefetch") router.prefetch(message.path);
      if (message.type === "replace") router.replace(message.path);
    });
    postToNative({
      type: "ready",
      protocol: PROTOCOL_VERSION,
      path: location.pathname + location.search,
    });
    return unsubscribe;
  }, [router]);

  return children;
}
