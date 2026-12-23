import { expect, test } from "vitest";
import {
  closePage,
  closeSheets,
  createPage,
  failPage,
  findTabByTopPage,
  hasFullScreenPage,
  killPage,
  loadNearbyPages,
  popToFirstPage,
  pushPage,
  reloadOtherPages,
  resetTabs,
  type Stacks,
  unloadDistantPages,
  updatePage,
} from "./stacks";

const ids = (stacks: Stacks) => stacks.map((stack) => stack.map(({ id }) => id));

/** Two tabs. The first has three pages open above its first page. */
const stacks: Stacks = [
  [0, 2, 3, 4].map((id) => createPage(id, `Page ${id}`)),
  [createPage(1, "Settings")],
];

test("a page that loads again starts without the backdrop of its last dialog", () => {
  const dark = updatePage(stacks, 4, { backdrop: 0.8 });
  expect(killPage(dark, 4, {}, 0)[0]?.at(-1)?.backdrop).toBe(0);
});

test("a page opens on top of its own tab", () => {
  expect(ids(pushPage(stacks, 1, createPage(5, "New")))).toEqual([
    [0, 2, 3, 4],
    [1, 5],
  ]);
});

test("only the top page of a tab is found, so a second tap on a covered page is ignored", () => {
  expect(findTabByTopPage(stacks, 4)).toBe(0);
  expect(findTabByTopPage(stacks, 1)).toBe(1);
  expect(findTabByTopPage(stacks, 3)).toBe(-1);
  expect(findTabByTopPage(stacks, 99)).toBe(-1);
});

test.each([
  ["the top page", 4, 1, [0, 2, 3]],
  ["several pages at once", 4, 2, [0, 2]],
  ["everything above the first page", 4, 3, [0]],
  ["no more pages than there are", 4, 9, [0]],
  ["only its own page when another opened meanwhile", 3, 1, [0, 2, 4]],
  ["nothing when the page is already closed", 99, 1, [0, 2, 3, 4]],
  ["nothing for a tab's first page", 0, 1, [0, 2, 3, 4]],
])("closing %s", (_name, id, count, left) => {
  expect(ids(closePage(stacks, id, count))).toEqual([left, [1]]);
});

test("going to a tab's first page leaves other tabs alone", () => {
  expect(ids(popToFirstPage(stacks, 0))).toEqual([[0], [1]]);
  expect(ids(popToFirstPage(stacks, 1))).toEqual(ids(stacks));
});

/** The same tabs with every page loaded. */
const loaded: Stacks = stacks.map((stack) =>
  stack.map((page) => ({ ...page, startUrl: `https://shop.example/${page.id}` })),
);
const unloadedIds = (stacks: Stacks) =>
  stacks.flat().flatMap(({ id, isUnloaded }) => (isUnloaded ? [id] : []));
const find = (stacks: Stacks, id: number) => stacks.flat().find((page) => page.id === id);
const place = { startUrl: "https://shop.example/4?a=1", scrollY: 300 };

test("a killed page loads again at the same place, in a new webview", () => {
  const killed = killPage(loaded, 4, place, 1000);
  expect(find(killed, 4)).toMatchObject({ ...place, isUnloaded: true, isCovered: true, loads: 1 });
  const reloaded = loadNearbyPages(killed, 0);
  expect(find(reloaded, 4)).toMatchObject({ ...place, isUnloaded: false, isCovered: true });
});

test("a killed page waits until it can be reached in one step", () => {
  const killed = [0, 2, 3, 1].reduce((all, id) => killPage(all, id, {}, 1000), loaded);
  expect(unloadedIds(loadNearbyPages(killed, 0))).toEqual([0, 2, 1]);
  expect(unloadedIds(loadNearbyPages(killed, 1))).toEqual([0, 2, 3]);
});

test("a page that crashes again right away shows an error, but one killed later doesn't", () => {
  const killed = loadNearbyPages(killPage(loaded, 4, place, 1000), 0);
  const crashed = killPage(killed, 4, place, 5000);
  expect(find(crashed, 4)?.hasFailed).toBe(true);
  expect(unloadedIds(loadNearbyPages(crashed, 0))).toEqual([4]);
  expect(find(killPage(killed, 4, place, 60_000), 4)?.hasFailed).toBeFalsy();
});

test("a failed page keeps its title, loses its buttons and waits for the user", () => {
  const header = { title: "Order", actions: [{ label: "Next" }] };
  const failed = failPage(updatePage(loaded, 4, { header }), 4, place);
  expect(find(failed, 4)?.header).toEqual({ title: "Order", actions: [] });
  expect(unloadedIds(loadNearbyPages(failed, 0))).toEqual([4]);
  const retried = loadNearbyPages(updatePage(failed, 4, { hasFailed: false }), 0);
  expect(unloadedIds(retried)).toEqual([]);
});

test("above the limit, the oldest pages that aren't close are unloaded", () => {
  const getPlace = () => ({ scrollY: 50 });
  expect(unloadDistantPages(loaded, 0, getPlace, 5)).toBe(loaded);
  const limited = unloadDistantPages(loaded, 0, getPlace, 4);
  expect(unloadedIds(limited)).toEqual([2]);
  expect(find(limited, 2)?.scrollY).toBe(50);
  // First pages, visible pages and the page below the visible one always stay.
  expect(unloadedIds(unloadDistantPages(loaded, 0, getPlace, 1))).toEqual([2]);
  // In a tab that isn't showing, only the first and the top page stay.
  expect(unloadedIds(unloadDistantPages(loaded, 1, getPlace, 1))).toEqual([2, 3]);
});

test("tabs that were never visited don't count towards the limit", () => {
  const unvisited = updatePage(loaded, 1, { startUrl: undefined });
  expect(unloadDistantPages(unvisited, 0, () => ({}), 4)).toBe(unvisited);
});

test("closing sheets leaves the pages below them", () => {
  const sheet = (id: number) => ({ ...createPage(id, "Form"), isSheet: true });
  const open = pushPage(pushPage(stacks, 0, sheet(5)), 0, sheet(6));
  expect(ids(closeSheets(open, 0))).toEqual(ids(stacks));
  expect(ids(closeSheets(open, 1))).toEqual(ids(open));
  expect(ids(closeSheets(stacks, 0))).toEqual(ids(stacks));
});

test("signing out closes every page, and only the first tab loads", () => {
  const reset = resetTabs(loaded, "https://shop.example/");
  expect(ids(reset)).toEqual([[0], [1]]);
  expect(find(reset, 0)).toMatchObject({ startUrl: "https://shop.example/", loads: 1 });
  expect(find(reset, 1)).toMatchObject({ startUrl: undefined, loads: 1 });
});

test("signing in keeps the page it happened on and reloads the ones below it", () => {
  const reloaded = reloadOtherPages(failPage(loaded, 3, {}), 4);
  expect(ids(reloaded)).toEqual(ids(loaded));
  expect(find(reloaded, 4)).toBe(find(loaded, 4));
  expect(unloadedIds(reloaded)).toEqual([0, 2, 3]);
  expect(find(reloaded, 3)?.hasFailed).toBe(false);
  // The other tab starts again, and loads when it is needed.
  expect(find(reloaded, 1)).toMatchObject({ startUrl: undefined, loads: 1 });
});

test("signing in on another tab closes the pages of this one", () => {
  expect(ids(reloadOtherPages(loaded, 1))).toEqual([[0], [1]]);
});

test("a tab is full screen because of a rule or the page itself, also below a sheet", () => {
  const first = createPage(0, "Orders");
  const video = { ...createPage(2, "Video"), wantsFullScreen: true };
  const sheet = { ...createPage(3, "Form"), isSheet: true, wantsFullScreen: true };
  expect(hasFullScreenPage([first, { ...video, wantsFullScreen: false, isFullScreen: true }])).toBe(
    true,
  );
  expect(hasFullScreenPage([first, video, sheet])).toBe(true);
  expect(hasFullScreenPage([video, first])).toBe(false);
  expect(hasFullScreenPage([first, sheet])).toBe(false);
});

test("a page that crashes gives the bars back", () => {
  const failed = failPage(updatePage(loaded, 4, { wantsFullScreen: true }), 4, place);
  expect(hasFullScreenPage(failed[0] ?? [])).toBe(false);
});

test("a tab without a header still has none after signing out", () => {
  const reset = resetTabs(updatePage(loaded, 1, { isHeaderHidden: true }), "https://shop.example/");
  expect(find(reset, 1)?.isHeaderHidden).toBe(true);
});
