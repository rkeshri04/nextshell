/** About how long an iOS list waits, so the start of a scroll doesn't highlight anything. */
const PRESS_DELAY_MS = 150;
/** Keeps the highlight visible after a tap shorter than the delay. */
const RELEASE_DELAY_MS = 200;
/** Further than this is a scroll, not a tap. */
const MOVE_LIMIT_PX = 5;

/**
 * Sets `data-pressed` on the link or button being pressed, the way a native list does: after a short
 * wait, and never again during a touch that has moved. `:active` comes back when a scroll pauses.
 */
export function trackPresses() {
  let target: Element | null = null;
  let start = { x: 0, y: 0 };
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear() {
    clearTimeout(timer);
    target?.removeAttribute("data-pressed");
    target = null;
  }

  function handleDown(event: PointerEvent) {
    clear();
    if (!event.isPrimary || !(event.target instanceof Element)) return;
    target = event.target.closest("a, button");
    start = { x: event.clientX, y: event.clientY };
    timer = setTimeout(() => target?.setAttribute("data-pressed", ""), PRESS_DELAY_MS);
  }

  function handleMove({ clientX, clientY }: PointerEvent) {
    if (target && Math.hypot(clientX - start.x, clientY - start.y) > MOVE_LIMIT_PX) clear();
  }

  function handleUp() {
    clearTimeout(timer);
    target?.setAttribute("data-pressed", "");
    timer = setTimeout(clear, RELEASE_DELAY_MS);
  }

  const listeners = new AbortController();
  const options = { capture: true, passive: true, signal: listeners.signal };
  document.addEventListener("pointerdown", handleDown, options);
  document.addEventListener("pointermove", handleMove, options);
  document.addEventListener("pointerup", handleUp, options);
  // iOS cancels the pointer as soon as it starts scrolling.
  document.addEventListener("pointercancel", clear, options);
  return () => {
    listeners.abort();
    clear();
  };
}
