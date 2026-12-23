/** Adds to a link into the app which button it belongs to. */
export const addButton = (url: string, activity: string, button: string) =>
  `${url}${url.includes("?") ? "&" : "?"}activity=${encodeURIComponent(activity)}&button=${encodeURIComponent(button)}`;

/** The button a link into the app belongs to, if it does. */
export function readButtonUrl(url: string) {
  const query = new URLSearchParams(url.split("#")[0]?.split("?").slice(1).join("?"));
  const activity = query.get("activity");
  const button = query.get("button");
  return activity && button ? { activity, button } : null;
}
