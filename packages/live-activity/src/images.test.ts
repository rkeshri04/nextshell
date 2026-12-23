import { expect, test, vi } from "vitest";
import type { ReadyContent } from "./content";
import { createImages } from "./images";
import type { LiveActivityContent } from "./web";

const show = (...addresses: string[]): LiveActivityContent => ({
  lockScreen: { row: addresses.map((image) => ({ image, width: 10, height: 10 })) },
});
const getNames = (content: ReadyContent) =>
  ((content as LiveActivityContent).lockScreen as { row: { image: string }[] }).row.map(
    ({ image }) => image,
  );

function setUp() {
  const download = vi.fn(async (_url: string, _name: string) => {});
  const clear = vi.fn();
  return { download, clear, images: createImages({ folder: "file:///shared/", download, clear }) };
}

test("downloads each address once, and leaves what the site sent as it was", async () => {
  const { images, download } = setUp();
  const content = show("https://a.b/1", "https://a.b/2", "https://a.b/1");
  const [ready, again] = await Promise.all([images.prepare(content), images.prepare(content)]);
  const [one, two] = getNames(ready);
  expect(one).not.toBe(two);
  expect(getNames(ready)).toEqual([one, two, one]);
  expect(again).toEqual(ready);
  expect(ready.folder).toBe("file:///shared/");
  expect(download.mock.calls).toEqual([
    ["https://a.b/1", one],
    ["https://a.b/2", two],
  ]);
  expect(content).toEqual(show("https://a.b/1", "https://a.b/2", "https://a.b/1"));
});

test("only touches images, and never uses a folder from the site", async () => {
  const { images } = setUp();
  const content = {
    lockScreen: { button: "a", id: "image" },
    actions: { image: { call: { plugin: "a", method: "b", args: { image: "https://a.b/1" } } } },
  };
  const ready = await images.prepare({
    ...content,
    folder: "https://evil.example/",
  } as typeof content);
  expect(ready).toEqual(content);
});

test("a failed download fails the activity, and is tried again next time", async () => {
  const { images, download } = setUp();
  download.mockRejectedValueOnce(new Error("404"));
  await expect(images.prepare(show("https://a.b/1"))).rejects.toThrow("404");
  await images.prepare(show("https://a.b/1"));
  expect(download).toHaveBeenCalledTimes(2);
});

test("downloads again after clearing", async () => {
  const { images, download, clear } = setUp();
  await images.prepare(show("https://a.b/1"));
  images.clear();
  expect(clear).toHaveBeenCalledOnce();
  await images.prepare(show("https://a.b/1"));
  expect(download).toHaveBeenCalledTimes(2);
});
