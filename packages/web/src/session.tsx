"use client";

import { useEffect } from "react";
import { postToNative } from "./bridge";

type Props = {
  /** Leave it undefined while the site doesn't know yet. */
  signedIn: boolean | undefined;
};

/**
 * Tells the app whether someone is signed in. Signed out, the app hides its tabs. When that changes, it
 * drops the pages of the previous session. Renders nothing, and does nothing in a browser.
 */
export function NativeSession({ signedIn }: Props) {
  useEffect(() => {
    if (signedIn !== undefined) postToNative({ type: "session", signedIn });
  }, [signedIn]);

  return null;
}
