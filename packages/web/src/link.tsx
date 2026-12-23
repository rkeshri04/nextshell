"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent, TouchEvent } from "react";
import { useRef } from "react";
import { hasCapability, postToNative } from "./bridge";

type Props = ComponentProps<typeof NextLink> & {
  /** Header title to show while the next page loads. Defaults to the link's text. */
  nativeTitle?: string;
};

/** Long enough to tell a tap from the start of a scroll, short enough not to cost anything. */
const INTENT_DELAY_MS = 40;

function samePagePath(anchor: HTMLAnchorElement) {
  const url = new URL(anchor.href, location.href);
  return url.origin === location.origin ? url.pathname + url.search + url.hash : null;
}

/** `next/link`, except that inside the shell a tap opens a native screen. */
export function Link({ nativeTitle, onClick, onTouchStart, onTouchMove, ...props }: Props) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function handleTouchStart(event: TouchEvent<HTMLAnchorElement>) {
    onTouchStart?.(event);
    const path = samePagePath(event.currentTarget);
    if (!path || !window.ReactNativeWebView) return;
    timer.current = setTimeout(() => {
      if (hasCapability("navigate")) postToNative({ type: "intent", path });
      else router.prefetch(path);
    }, INTENT_DELAY_MS);
  }

  function handleTouchMove(event: TouchEvent<HTMLAnchorElement>) {
    onTouchMove?.(event);
    clearTimeout(timer.current);
  }

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || !window.ReactNativeWebView) return;
    const anchor = event.currentTarget;
    const path = samePagePath(anchor);
    if (!path || (anchor.target && anchor.target !== "_self")) return;
    // The event's own timestamp is when the tap happened, not when React got to it.
    postToNative({ type: "mark", name: "tap", path, at: performance.timeOrigin + event.timeStamp });
    if (!hasCapability("navigate")) return;
    event.preventDefault();
    postToNative({ type: "navigate", path, title: nativeTitle ?? anchor.textContent?.trim() });
  }

  return (
    <NextLink
      {...props}
      onClick={handleClick}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
    />
  );
}
