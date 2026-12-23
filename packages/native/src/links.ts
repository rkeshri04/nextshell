import { createURL } from "expo-linking";
import { Linking } from "react-native";
import { getLinkedPage, PAGE_PARAM } from "./page-url";

/** A link that opens one of the site's pages in this app. It uses the `scheme` from the app config. */
export const getPageUrl = (path: string) => createURL("/", { queryParams: { [PAGE_PARAM]: path } });

/** The link that started the app stays the same, so it is only followed once. */
let hasReadFirstLink = false;

/** Reports the pages that links into the app ask for. Returns a function that stops that. */
export function onLinkedPage(siteUrl: string, listener: (path: string) => void) {
  function follow(link?: string | null) {
    const path = link && getLinkedPage(siteUrl, link);
    // Expo Router follows the same link to the shell's screen, and closes what is on top of it. The page
    // may be one of the app's own screens, which has to open after that.
    if (path) setTimeout(() => listener(path));
  }
  if (!hasReadFirstLink) {
    hasReadFirstLink = true;
    Linking.getInitialURL().then(follow, () => {});
  }
  const subscription = Linking.addEventListener("url", ({ url }) => follow(url));
  return () => subscription.remove();
}
