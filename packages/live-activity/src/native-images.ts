import { Directory, File } from "expo-file-system";
import { widgetsDirectory } from "expo-widgets";
import { Image } from "react-native";
import type { ImageFiles } from "./images";

const MAX_FILE_BYTES = 1024 * 1024;
/** iOS may refuse an image larger than the activity: about 400 by 160 points, with 3 pixels each. */
const MAX_PIXELS = 1200 * 480;

/** Null without an app group, and empty on Android. Its own folder, because the app may have widgets too. */
const folder = widgetsDirectory ? `${widgetsDirectory}nextshell/` : "";

async function download(url: string, file: File) {
  const abort = new AbortController();
  const tooLarge = `it is larger than ${MAX_FILE_BYTES / 1024} KB`;
  await File.downloadFileAsync(url, file, {
    signal: abort.signal,
    onProgress: ({ bytesWritten }) => {
      if (bytesWritten > MAX_FILE_BYTES) abort.abort();
    },
  }).catch((error) => {
    throw abort.signal.aborted ? new Error(tooLarge) : error;
  });
  if (file.size > MAX_FILE_BYTES) throw new Error(tooLarge);
  const size = await Image.getSize(file.uri).catch(() => undefined);
  if (!size) throw new Error("iOS can't read it");
  if (size.width * size.height > MAX_PIXELS) {
    throw new Error(`${size.width} by ${size.height} pixels is more than iOS may show`);
  }
}

export const nativeImages: ImageFiles = {
  folder,
  async download(url, name) {
    if (!folder) throw new Error("Images need the app group of expo-widgets");
    new Directory(folder).create({ intermediates: true, idempotent: true });
    const file = new File(folder, name);
    try {
      await download(url, file);
    } catch (error) {
      if (file.exists) file.delete();
      throw new Error(`Couldn't use ${url}: ${error instanceof Error ? error.message : error}`);
    }
  },
  clear() {
    if (!folder) return;
    try {
      const directory = new Directory(folder);
      if (directory.exists) directory.delete();
    } catch (error) {
      console.warn("Couldn't delete the images of Live Activities", error);
    }
  },
};
