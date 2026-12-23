import { isSameSite } from "./config";

/** The query parameter that holds the page's path. */
export const PAGE_PARAM = "page";

/**
 * The page a link into the app asks for, such as `/orders/5` in `shop:///?page=%2Forders%2F5`. Any app
 * or website can open such a link, so it only ever leads to a page of the site.
 */
export function getLinkedPage(siteUrl: string, link: string): string | null {
  const query = link.split("#")[0]?.split("?").slice(1).join("?");
  const path = new URLSearchParams(query).get(PAGE_PARAM);
  if (!path?.startsWith("/") || !URL.canParse(path, siteUrl)) return null;
  const url = new URL(path, siteUrl);
  // Browsers read `//host`, and also `/\host`, as another site.
  return isSameSite(siteUrl, url.href) ? url.pathname + url.search + url.hash : null;
}
