import { isNative, postToNative } from "./bridge";

/** The path to open, or null for other sites and for query or hash changes on the current page. */
export function pathToOtherPage(href: string, currentUrl: string): string | null {
  const from = new URL(currentUrl);
  const to = new URL(href, from);
  if (to.origin !== from.origin || to.pathname === from.pathname) return null;
  return to.pathname + to.search + to.hash;
}

/** Tells the app which page is likely to open next. */
export function prefetchInApp(href: string) {
  const path = isNative() && pathToOtherPage(href, location.href);
  if (path) postToNative({ type: "prefetch", path });
}

/** Hands a navigation to the app. Returns false when Next.js should handle it as usual. */
export function navigateInApp(href: string, title?: string): boolean {
  if (!isNative()) return false;
  const path = pathToOtherPage(href, location.href);
  if (!path) return false;
  postToNative({ type: "navigate", path, title });
  return true;
}
