"use client";

import { useRouter as useNextRouter } from "next/navigation";
import { useMemo } from "react";
import { navigateInApp } from "./navigate";

type NextRouter = ReturnType<typeof useNextRouter>;
type PushOptions = Parameters<NextRouter["push"]>[1] & {
  /** Header title to show while the next page loads. */
  nativeTitle?: string;
};

/** Next.js's `useRouter`, except that inside the app `push` lets the app decide how to open the page. */
export function useRouter() {
  const router = useNextRouter();
  return useMemo(
    () => ({
      ...router,
      push(href: string, { nativeTitle, ...options }: PushOptions = {}) {
        if (!navigateInApp(href, nativeTitle)) router.push(href, options);
      },
    }),
    [router],
  );
}
