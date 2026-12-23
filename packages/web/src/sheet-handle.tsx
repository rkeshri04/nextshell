"use client";

import { type CSSProperties, useEffect, useRef } from "react";
import { trackSheet } from "./sheet";
import { useNative } from "./use-native";

const style: CSSProperties = {
  position: "absolute",
  top: 6,
  left: "50%",
  width: 36,
  height: 5,
  marginLeft: -18,
  borderRadius: 3,
  backgroundColor: "currentColor",
  opacity: 0.25,
};

type Props = {
  /** Closes the sheet. The site may refuse, and then the sheet goes back to its place. */
  onClose(): void;
  className?: string;
};

/**
 * The small bar at the top of a native sheet. Put it directly inside an element that is fixed to the bottom
 * of the page, and a finger can drag that element, and close it by dragging down. While the bar is hidden
 * with CSS, such as on wide screens, nothing can be dragged. Shows nothing in a browser.
 */
export function NativeSheetHandle({ onClose, className }: Props) {
  const native = useNative();
  const handle = useRef<HTMLDivElement>(null);
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });

  useEffect(() => {
    const sheet = handle.current?.parentElement;
    if (!native || !sheet) return;
    return trackSheet(sheet, {
      onClose: () => latest.current(),
      isSheet: () => handle.current?.offsetParent !== null,
    });
  }, [native]);

  return native ? (
    <div ref={handle} className={className} style={style} aria-hidden="true" />
  ) : null;
}
