"use client";

import NextLink from "next/link";
import type { ComponentProps, MouseEvent } from "react";
import { navigateInApp } from "./navigate";

type Props = ComponentProps<typeof NextLink> & {
  /** Header title to show while the next page loads. Defaults to the link's text. */
  nativeTitle?: string;
};

/** `next/link`, except that inside the app a tap lets the app decide how to open the page. */
export function Link({ nativeTitle, onClick, ...props }: Props) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    const { href, target, download, textContent } = event.currentTarget;
    const isPlainLink = !props.replace && !download && (!target || target === "_self");
    if (event.defaultPrevented || !isPlainLink) return;
    if (navigateInApp(href, nativeTitle ?? textContent?.trim())) event.preventDefault();
  }

  return <NextLink {...props} onClick={handleClick} />;
}
