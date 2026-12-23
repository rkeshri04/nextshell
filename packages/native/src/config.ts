type Path = `/${string}`;

export type Tab = {
  title: string;
  /** The page this tab starts on. A link to it switches to the tab. */
  path: Path;
  /** SF Symbol name. iOS only for now. */
  icon: string;
  /** Whether the first page has the native header. Defaults to the config's `header`. */
  header?: boolean;
};

export type Rule = {
  /** `:name` matches one segment. `*` at the end matches everything below. */
  path: Path;
  /**
   * `push` opens the page in the current tab. `sheet` opens it over everything, such as for a form.
   * `native` opens the Expo Router screen at that path. Defaults to `push`.
   */
  open?: "push" | "sheet" | "native";
  /** Whether a web page has the native header. Defaults to the config's `header`. */
  header?: boolean;
  /** Hides the header and the tab bar while the page shows. Only for `push`. */
  fullScreen?: boolean;
};

export type ShellConfig = {
  /** The app's name. */
  name: string;
  /** Where the site runs, such as `https://shop.example`. */
  url: string;
  tabs: [Tab, ...Tab[]];
  /** The first matching rule wins. Pages without a rule open with `push`. */
  rules?: Rule[];
  /** Whether web pages have the native header. Tabs and rules can differ. Defaults to `true`. */
  header?: boolean;
  /** Shows until a page has drawn itself. Match the site's own, or pages flash as they open. */
  background?: Background;
};

type Background = { light: string; dark: string };

/** What a rule says about the bars around a web page. */
export type PageBars = { isHeaderHidden: boolean; isFullScreen: boolean };

export type Destination =
  ({ type: "push" | "sheet" } & PageBars) | { type: "native" } | { type: "tab"; index: number };

/** Checks the config's types and returns it unchanged. */
export const defineShell = (config: ShellConfig): ShellConfig => config;

export const getBackground = (config: ShellConfig): Background =>
  config.background ?? { light: "#ffffff", dark: "#000000" };

const segments = (pathname: string) => pathname.split("/").filter(Boolean);

function matches(pattern: string, pathname: string): boolean {
  const expected = segments(pattern);
  const actual = segments(pathname);
  const isWildcard = expected.at(-1) === "*";
  if (isWildcard) expected.pop();
  if (isWildcard ? actual.length <= expected.length : actual.length !== expected.length) {
    return false;
  }
  return expected.every((segment, i) => segment.startsWith(":") || segment === actual[i]);
}

export const isSameSite = (siteUrl: string, url: string): boolean =>
  URL.canParse(url) && new URL(url).origin === new URL(siteUrl).origin;

/** Decides where a link to one of the site's own pages opens. */
export function resolveRoute(config: ShellConfig, path: string): Destination {
  const { url, tabs, rules = [], header = true } = config;
  const { pathname } = new URL(path, url);
  const index = tabs.findIndex((tab) => matches(tab.path, pathname));
  if (index !== -1) return { type: "tab", index };
  const rule = rules.find((rule) => matches(rule.path, pathname));
  const type = rule?.open ?? "push";
  if (type === "native") return { type };
  return {
    type,
    isHeaderHidden: !(rule?.header ?? header),
    // A sheet covers the tabs anyway.
    isFullScreen: type === "push" && (rule?.fullScreen ?? false),
  };
}
