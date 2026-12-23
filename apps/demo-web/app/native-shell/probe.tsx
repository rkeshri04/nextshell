"use client";

import { postToNative } from "@nextshell/web";
import { useEffect } from "react";

/** Milestone 1 only: checks whether the system throttles JavaScript in the hidden spare webview. */
export function Probe() {
  useEffect(() => {
    let frames = 0;
    let ticks = 0;
    let frame = requestAnimationFrame(function count() {
      frames++;
      frame = requestAnimationFrame(count);
    });
    const interval = setInterval(() => ticks++, 10);
    const stop = () => {
      cancelAnimationFrame(frame);
      clearInterval(interval);
    };
    const done = setTimeout(() => {
      stop();
      postToNative({
        type: "mark",
        name: `probe frames=${frames} ticks=${ticks} ${document.visibilityState} ${innerWidth}x${innerHeight}`,
        path: "/native-shell",
        at: Date.now(),
      });
    }, 1000);
    return () => {
      stop();
      clearTimeout(done);
    };
  }, []);
  return null;
}
