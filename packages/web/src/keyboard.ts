const FIELDS = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
/** A tap on one of these does something else, and may need the field to keep its focus. */
const CONTROLS = `${FIELDS}, label, a, button`;
/** Further than this is a drag, not a tap. */
const DRAG_PX = 10;

/**
 * Closes the keyboard the way native forms do: with a tap on an empty spot, or by dragging down. The
 * app hides the bar with a ✓ that iOS shows above a web page's keyboard.
 */
export function closeKeyboardOnTouch() {
  let start: { target: Element; x: number; y: number } | null = null;

  function closeKeyboard() {
    const field = document.activeElement;
    if (field instanceof HTMLElement && field.matches(FIELDS)) field.blur();
  }

  function handleStart({ target, touches }: TouchEvent) {
    const touch = touches[0];
    start =
      target instanceof Element && touch && touches.length === 1
        ? { target, x: touch.clientX, y: touch.clientY }
        : null;
  }

  function handleMove({ touches }: TouchEvent) {
    const touch = touches[0];
    if (!start || !touch) return;
    const down = touch.clientY - start.y;
    const sideways = Math.abs(touch.clientX - start.x);
    if (Math.max(Math.abs(down), sideways) <= DRAG_PX) return;
    // A drag that starts in a field scrolls its text or moves the cursor.
    if (down > sideways && !start.target.closest(FIELDS)) closeKeyboard();
    start = null;
  }

  function handleEnd() {
    if (start && !start.target.closest(CONTROLS)) closeKeyboard();
    start = null;
  }

  const listeners = new AbortController();
  const options = { capture: true, passive: true, signal: listeners.signal };
  document.addEventListener("touchstart", handleStart, options);
  document.addEventListener("touchmove", handleMove, options);
  document.addEventListener("touchend", handleEnd, options);
  document.addEventListener(
    "touchcancel",
    () => {
      start = null;
    },
    options,
  );
  return () => listeners.abort();
}

/** Anything smaller isn't a keyboard. */
const MIN_KEYBOARD_PX = 80;
/** By then the keyboard is up, and a sheet that moved with it has stopped. */
const SETTLE_MS = 350;

/**
 * iOS lays the keyboard over the page, so whatever is fixed to the bottom ends up behind it. While it is
 * open, this sets two CSS variables on `<html>`: `--nextshell-keyboard`, how much of the page's bottom is
 * covered, and `--nextshell-height`, how much of its height is left.
 */
export function trackKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const root = document.documentElement;
  let isOpen = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear() {
    clearTimeout(timer);
    root.style.removeProperty("--nextshell-keyboard");
    root.style.removeProperty("--nextshell-height");
  }

  function update() {
    if (!viewport) return;
    const wasOpen = isOpen;
    isOpen = root.clientHeight - viewport.height > MIN_KEYBOARD_PX;
    if (!isOpen) {
      if (wasOpen) clear();
      return;
    }
    // iOS may also have moved the page up, to show the field.
    const covered = Math.max(0, root.clientHeight - viewport.height - viewport.offsetTop);
    root.style.setProperty("--nextshell-keyboard", `${Math.round(covered)}px`);
    root.style.setProperty("--nextshell-height", `${Math.round(viewport.height)}px`);
    // A sheet that got shorter may have hidden the field. Does nothing while it is in view.
    if (!wasOpen) {
      timer = setTimeout(
        () => document.activeElement?.scrollIntoView({ block: "nearest" }),
        SETTLE_MS,
      );
    }
  }

  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
  return () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
    clear();
  };
}
