import { getImages, type ReadyContent } from "./content";
import type { LiveActivityContent, LiveActivityViews } from "./web";

/** What the phone has to do, so the rest can be tested without one. */
export type ImageFiles = {
  /** Where the widget extension can read them. Ends with a slash. */
  folder: string;
  /** Rejects if iOS can't show it. */
  download(url: string, name: string): Promise<void>;
  clear(): void;
};

/** The widget extension can't load anything from the internet, so the app does that first. */
export function createImages({ folder, download, clear }: ImageFiles) {
  /** The file for each address, also while it is being downloaded. */
  const names = new Map<string, Promise<string>>();
  let count = 0;

  function load(url: string) {
    let name = names.get(url);
    if (!name) {
      // Unlike those from before the app was closed, which may still be showing.
      const file = `${Date.now().toString(36)}-${count++}`;
      name = download(url, file).then(() => file);
      names.set(url, name);
      // So that the next activity tries again.
      name.catch(() => names.delete(url));
    }
    return name;
  }

  return {
    /** A copy that shows the downloaded files. */
    async prepare(content: LiveActivityContent | LiveActivityViews): Promise<ReadyContent> {
      const copy: ReadyContent = JSON.parse(JSON.stringify(content));
      const images = getImages(copy);
      // Never the site's own, which the widget extension would read from.
      copy.folder = images.length > 0 ? folder : undefined;
      await Promise.all(
        images.map(async (piece) => {
          piece.image = await load(piece.image);
        }),
      );
      return copy;
    },
    clear() {
      names.clear();
      clear();
    },
  };
}
