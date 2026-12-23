"use client";

import { postToNative } from "@nextshell/web";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Tells the shell when the markup around it has been painted. */
export function Mark({ name }: { name: string }) {
  const path = usePathname();
  useEffect(() => {
    // The first callback runs before the paint, the second one after it.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() =>
        postToNative({ type: "mark", name, path, at: performance.timeOrigin + performance.now() }),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [name, path]);
  return null;
}
