/** `#rrggbb` from the first pixel of image data. */
export const toHex = (pixel: ArrayLike<number>): string =>
  `#${[0, 1, 2].map((i) => (pixel[i] ?? 0).toString(16).padStart(2, "0")).join("")}`;

/** Whether light text reads better on this `#rrggbb` color. */
export function isDarkColor(hex: string): boolean {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((i) =>
    Number.parseInt(hex.slice(i, i + 2), 16),
  );
  // How bright each part looks to the eye.
  return 0.299 * red + 0.587 * green + 0.114 * blue < 128;
}
