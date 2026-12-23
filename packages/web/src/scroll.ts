/** A scroll has come to rest when no event has arrived for this long. */
const REST_MS = 100;
const RETRY_MS = 50;
/** After this, the page is probably shorter than it was. */
const GIVE_UP_MS = 1500;

/** Reports the position of the page after each scroll. */
export function trackScroll(onRest: (y: number) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function handleScroll() {
    clearTimeout(timer);
    timer = setTimeout(() => onRest(window.scrollY), REST_MS);
  }
  window.addEventListener("scroll", handleScroll, { passive: true });
  return () => {
    window.removeEventListener("scroll", handleScroll);
    clearTimeout(timer);
  };
}

/** Scrolls to `y`, waiting for a page that is still streaming in to become long enough. */
export function restoreScroll(y: number, onDone: () => void) {
  const giveUpAt = Date.now() + GIVE_UP_MS;
  (function attempt() {
    window.scrollTo({ top: y, behavior: "instant" });
    if (Math.abs(window.scrollY - y) < 2 || Date.now() > giveUpAt) onDone();
    else setTimeout(attempt, RETRY_MS);
  })();
}
