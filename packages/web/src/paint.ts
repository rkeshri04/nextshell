/** Webviews can pause animation frames while they are out of sight. */
const FALLBACK_MS = 200;

/** Runs `callback` once what React has just rendered is on the screen. */
export function afterPaint(callback: () => void) {
  let isDone = false;
  function finish() {
    if (isDone) return;
    isDone = true;
    callback();
  }
  // The first frame is still to be painted when its callback runs. The second comes after it.
  requestAnimationFrame(() => requestAnimationFrame(finish));
  setTimeout(finish, FALLBACK_MS);
}
