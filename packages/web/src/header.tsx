"use client";

import type { HeaderAction } from "@nextshell/protocol";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { onNativeMessage, postToNative } from "./bridge";

type Props = {
  title?: string;
  /** Buttons on the right of the header. Each needs its own label. */
  actions?: (HeaderAction & { onPress(): void })[];
};

/** Sets the app's native header while mounted. Renders nothing, and does nothing in a browser. */
export function NativeHeader({ title, actions = [] }: Props) {
  const path = usePathname();
  const latestActions = useRef(actions);
  // `actions` is usually a new array on every render, so compare what the header shows.
  const shown = JSON.stringify(actions.map(({ label, icon }) => ({ label, icon })));

  useEffect(() => {
    latestActions.current = actions;
  });

  useEffect(() => {
    postToNative({ type: "header", path, title, actions: JSON.parse(shown) });
  }, [path, title, shown]);

  useEffect(() => () => postToNative({ type: "header", path, actions: [] }), [path]);

  useEffect(
    () =>
      onNativeMessage((message) => {
        if (message.type !== "action") return;
        latestActions.current.find(({ label }) => label === message.label)?.onPress();
      }),
    [],
  );

  return null;
}
