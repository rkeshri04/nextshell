"use client";

import { useEffect } from "react";
import { postToNative } from "./bridge";

/**
 * Hides the app's header and tab bar while mounted, such as while a video plays. For a page that is always
 * full screen, `fullScreen` in the app's rules avoids showing the bars first. Does nothing in a browser.
 */
export function NativeFullScreen() {
  useEffect(() => {
    postToNative({ type: "fullScreen", isFullScreen: true });
    return () => postToNative({ type: "fullScreen", isFullScreen: false });
  }, []);

  return null;
}
