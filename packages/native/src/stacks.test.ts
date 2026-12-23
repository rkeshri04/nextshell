import { expect, test } from "vitest";
import {
  closePage,
  createPage,
  findTabByTopPage,
  popToFirstPage,
  pushPage,
  type Stacks,
} from "./stacks";

const ids = (stacks: Stacks) => stacks.map((stack) => stack.map(({ id }) => id));

/** Two tabs. The first has three pages open above its first page. */
const stacks: Stacks = [
  [0, 2, 3, 4].map((id) => createPage(id, `Page ${id}`)),
  [createPage(1, "Settings")],
];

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
