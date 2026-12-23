import type { FinalText, SpeechGap } from "@nextshell/speech/web";

export type Piece = FinalText | SpeechGap;

/** Stands in for a server. */
const KEY = "speech";

export const loadPieces = (): Piece[] => JSON.parse(localStorage.getItem(KEY) ?? "[]");

/**
 * Adds what the app sent, once and in order. The same piece can come twice, and the pieces that waited
 * come after newer ones.
 */
export function savePiece(piece: Piece) {
  const others = loadPieces().filter(
    ({ session, index }) => session !== piece.session || index !== piece.index,
  );
  const pieces = [...others, piece].sort((a, b) =>
    // A session's ID starts with its time.
    a.session === b.session ? a.start - b.start : a.session < b.session ? -1 : 1,
  );
  localStorage.setItem(KEY, JSON.stringify(pieces));
  return pieces;
}

export const clearPieces = () => localStorage.removeItem(KEY);

export const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
