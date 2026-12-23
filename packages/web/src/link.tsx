"use client";

import NextLink from "next/link";
import { type ComponentProps, type MouseEvent, type TouchEvent, useRef } from "react";
import { navigateInApp, prefetchInApp } from "./navigate";

type Props = ComponentProps<typeof NextLink> & {
  /** Header title to show while the next page loads. Defaults to the link's text. */
  nativeTitle?: string;
};

/** Long enough to tell a tap from the start of a scroll, short enough to still be ahead of it. */
const PREFETCH_DELAY_MS = 40;

/** `next/link`, except that inside the app a tap lets the app decide how to open the page. */
export function Link({ nativeTitle, onClick, onTouchStart, onTouchMove, ...props }: Props) {
  const prefetchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function handleTouchStart(event: TouchEvent<HTMLAnchorElement>) {
    onTouchStart?.(event);
    const { href } = event.currentTarget;
    clearTimeout(prefetchTimer.current);
    if (!props.replace) {
      prefetchTimer.current = setTimeout(() => prefetchInApp(href), PREFETCH_DELAY_MS);
    }
  }

  function handleTouchMove(event: TouchEvent<HTMLAnchorElement>) {
    onTouchMove?.(event);
    clearTimeout(prefetchTimer.current);
  }

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    clearTimeout(prefetchTimer.current);
    const { href, target, download, textContent } = event.currentTarget;
    const isPlainLink = !props.replace && !download && (!target || target === "_self");
    if (event.defaultPrevented || !isPlainLink) return;
    if (navigateInApp(href, nativeTitle ?? textContent?.trim())) event.preventDefault();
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
