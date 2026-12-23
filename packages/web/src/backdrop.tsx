"use client";

import { useEffect } from "react";
import { postToNative } from "./bridge";

/** Dialogs can open on top of each other. */
const open: { opacity: number }[] = [];

const report = () =>
  postToNative({
    type: "backdrop",
    opacity: Math.max(0, ...open.map(({ opacity }) => opacity)),
  });

type Props = {
  /** How dark the site's own black backdrop is, from 0 to 1. */
  opacity: number;
};

/**
 * Darkens the status bar and a custom tab bar while mounted, to match the backdrop of the site's own
 * dialog. Without it, only the page between them goes dark. Does nothing in a browser.
 */
export function NativeBackdrop({ opacity }: Props) {
  useEffect(() => {
    const backdrop = { opacity };
    open.push(backdrop);
    report();
    return () => {
      open.splice(open.indexOf(backdrop), 1);
      report();
    };
  }, [opacity]);

  return null;
}
