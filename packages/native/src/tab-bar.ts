import type { Tab } from "./config";

/** What a custom tab bar gets from `<Shell renderTabBar>`. */
export type TabBarProps = {
  tabs: readonly Tab[];
  selectedIndex: number;
  /** Selecting the current tab again returns to its first page, or scrolls that to the top. */
  onSelect(index: number): void;
};
