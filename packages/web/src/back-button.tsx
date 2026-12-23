"use client";

import type { ComponentProps } from "react";
import { useCanGoBack } from "./can-go-back";
import { useRouter } from "./use-router";

const chevron = (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M15 4l-8 8 8 8"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * A back button for pages without the native header. Only shows in the app, and only when there is
 * something to go back to. Takes everything a `<button>` does. Without children it shows an arrow.
 */
export function NativeBackButton({ children, onClick, ...props }: ComponentProps<"button">) {
  const router = useRouter();
  if (!useCanGoBack()) return null;
  return (
    <button
      type="button"
      aria-label={children ? undefined : "Back"}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) router.back();
      }}
    >
      {children ?? chevron}
    </button>
  );
}
