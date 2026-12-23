import type { HeaderAction } from "@nextshell/protocol";

export type Page = {
  id: number;
  /** The first page to load. A tab's first page has none until the tab is visited. */
  startUrl?: string;
  /** Shown until the page sets its own title, and again when it stops setting one. */
  title: string;
  /** What the page asked for with `<NativeHeader>`. */
  header: { title?: string; actions: HeaderAction[] };
  /** The preloaded webview is still showing the page it waited on. */
  isCovered?: boolean;
};

/** The open pages of each tab, with the visible one last. A tab's first page never closes. */
export type Stacks = Page[][];

export const createPage = (id: number, title: string, startUrl?: string): Page => ({
  id,
  title,
  startUrl,
  header: { actions: [] },
});

/** The tab where this page is on top, or -1 when it is covered or closed. */
export const findTabByTopPage = (stacks: Stacks, id: number): number =>
  stacks.findIndex((stack) => stack.at(-1)?.id === id);

export const pushPage = (stacks: Stacks, tab: number, page: Page): Stacks =>
  stacks.map((stack, i) => (i === tab ? [...stack, page] : stack));

/** Closes a page. A `count` above 1 also closes pages below it. */
export function closePage(stacks: Stacks, id: number, count = 1): Stacks {
  return stacks.map((stack) => {
    const last = stack.findIndex((page) => page.id === id);
    const first = Math.max(1, last - count + 1);
    return last < 1 ? stack : [...stack.slice(0, first), ...stack.slice(last + 1)];
  });
}

/** Closes everything above a tab's first page. */
export const popToFirstPage = (stacks: Stacks, tab: number): Stacks =>
  stacks.map((stack, i) => (i === tab ? stack.slice(0, 1) : stack));

export const updatePage = (stacks: Stacks, id: number, changes: Partial<Page>): Stacks =>
  stacks.map((stack) => stack.map((page) => (page.id === id ? { ...page, ...changes } : page)));
