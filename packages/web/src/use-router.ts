"use client";

import { useRouter as useNextRouter } from "next/navigation";
import { useMemo } from "react";
import { isNative, postToNative } from "./bridge";
import { navigateInApp } from "./navigate";

type NextRouter = ReturnType<typeof useNextRouter>;
type PushOptions = Parameters<NextRouter["push"]>[1] & {
  /** Header title to show while the next page loads. */
  nativeTitle?: string;
  /** Changes the page inside the current screen, instead of opening a new one. */
  samePage?: boolean;
};

/** Next.js's `useRouter`, except that inside the app `push` and `back` are handled by the app. */
export function useRouter() {
  const router = useNextRouter();
  return useMemo(
    () => ({
      ...router,
      push(href: string, { nativeTitle, samePage, ...options }: PushOptions = {}) {
        if (samePage || !navigateInApp(href, nativeTitle)) router.push(href, options);
      },
      back() {
        if (isNative()) postToNative({ type: "back" });
        else router.back();
      },
    }),
    [router],
  );
}
