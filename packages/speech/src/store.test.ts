import { expect, test, vi } from "vitest";
import { fileStore, type Piece } from "./store";

const files = vi.hoisted(() => new Map<string, string>());

vi.mock("expo-file-system", () => {
  class File {
    constructor(
      readonly folder: unknown,
      readonly name: string,
    ) {}
    get exists() {
      return files.has(this.name);
    }
    write = (text: string) => files.set(this.name, text);
    textSync = () => files.get(this.name);
    delete = () => files.delete(this.name);
  }
  class Directory {
    get exists() {
      return files.size > 0;
    }
    create() {}
    list = () => [...files.keys()].map((name) => new File(this, name));
    delete = () => files.clear();
  }
  return { File, Directory, Paths: { document: "" } };
});

const piece = (session: string, index: number): Piece => ({
  session,
  index,
  start: 0,
  end: 1,
  reason: "device",
});

test("loads pieces in order, without a broken one, and removes them", () => {
  const pieces = [piece("1-b", 2), piece("1-b", 10), piece("2-a", 0)];
  for (const one of [...pieces].reverse()) fileStore.add(one);
  files.set("broken.json", '{"session":');
  expect(fileStore.load()).toEqual(pieces);
  fileStore.remove(piece("1-b", 2));
  fileStore.remove(piece("1-b", 2));
  expect(fileStore.load()).toEqual(pieces.slice(1));
  fileStore.clear();
  expect(fileStore.load()).toEqual([]);
});
