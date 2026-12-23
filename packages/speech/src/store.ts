import { Directory, File, Paths } from "expo-file-system";
import type { FinalText, SpeechGap } from "./web";

/** What waits for the site to confirm it. */
export type Piece = FinalText | SpeechGap;

export type Store = {
  /** In the order they were added. */
  load(): Piece[];
  add(piece: Piece): void;
  remove(piece: Piece): void;
  clear(): void;
};

const folder = new Directory(Paths.document, "nextshell-speech");
const fileOf = ({ session, index }: Piece) => new File(folder, `${session}-${index}.json`);

/** One file for each piece, so nothing has to be rewritten and a broken file loses only itself. */
export const fileStore: Store = {
  load() {
    if (!folder.exists) return [];
    const pieces = folder.list().flatMap((file): Piece[] => {
      try {
        return file instanceof File ? [JSON.parse(file.textSync())] : [];
      } catch {
        // iOS ended the app while it was being written.
        return [];
      }
    });
    // A session's ID starts with its time.
    return pieces.sort((a, b) =>
      a.session === b.session ? a.index - b.index : a.session < b.session ? -1 : 1,
    );
  },
  add(piece) {
    folder.create({ intermediates: true, idempotent: true });
    fileOf(piece).write(JSON.stringify(piece));
  },
  remove(piece) {
    const file = fileOf(piece);
    if (file.exists) file.delete();
  },
  clear() {
    if (folder.exists) folder.delete();
  },
};
