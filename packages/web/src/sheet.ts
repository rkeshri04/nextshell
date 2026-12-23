/** Movement below this is still a tap. iOS starts to scroll at about 10, which would be too late. */
const START_PX = 4;
/** A flick this fast, in pixels per millisecond, closes the sheet however short it is. */
const FLICK_SPEED = 0.5;
/** Dragged further than this part of its height, the sheet closes when let go. */
const CLOSE_PART = 0.35;
/** The furthest a sheet follows the finger above its place. */
const MAX_LIFT_PX = 60;
/** Older movement says nothing about how fast the finger is when it lets go. */
const SPEED_WINDOW_MS = 100;
const SETTLE_MS = 400;
/** Close to the curve of iOS's own sheets. */
const CURVE = "cubic-bezier(0.32, 0.72, 0, 1)";
/** By now a sheet that is closing has started its animation, or is gone. */
const CLOSE_CHECK_MS = 100;

/** The finger's way down, or less and less of its way up. */
export const follow = (distance: number): number =>
  distance >= 0 ? distance : -MAX_LIFT_PX * (1 - 1 / (1 - distance / (2 * MAX_LIFT_PX)));

/** Whether a sheet that is let go closes. Moving back up always keeps it open. */
export function closesAt(distance: number, speed: number, height: number): boolean {
  if (distance <= 0 || speed < -0.1) return false;
  return speed > FLICK_SPEED || distance > height * CLOSE_PART;
}

type Options = {
  onClose(): void;
  /** Whether the element is laid out as a sheet right now. */
  isSheet(): boolean;
};

type Drag = {
  id: number;
  x: number;
  y: number;
  mode: "undecided" | "sheet" | "ignored";
  /** Where the sheet was when it was picked up, which can be on its way in. */
  from: number;
  distance: number;
  moves: { time: number; y: number }[];
};

/** How far a transform or animation has moved the element down. */
function getOffset(element: HTMLElement): number {
  const { transform } = getComputedStyle(element);
  return transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42;
}

/** The parts under the finger that scroll by themselves, up to the sheet. */
function getScrollers(target: EventTarget | null, sheet: HTMLElement): Element[] {
  const scrollers: Element[] = [];
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1) {
      const { overflowY } = getComputedStyle(el);
      if (overflowY === "auto" || overflowY === "scroll") scrollers.push(el);
    }
    if (el === sheet) break;
  }
  return scrollers;
}

/** Lets a finger drag a sheet that is fixed to the bottom of the page, and close it by dragging down. */
export function trackSheet(sheet: HTMLElement, { onClose, isSheet }: Options) {
  let drag: Drag | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Holds the sheet where it is now, also halfway through an animation. */
  function pickUp() {
    clearTimeout(timer);
    const offset = getOffset(sheet);
    for (const animation of sheet.getAnimations()) {
      if (animation instanceof CSSAnimation) animation.finish();
    }
    sheet.style.transition = "none";
    // Covers the gap below a sheet that is pulled up.
    sheet.style.boxShadow = `0 ${MAX_LIFT_PX}px 0 0 ${getComputedStyle(sheet).backgroundColor}`;
    return offset;
  }

  function moveTo(offset: number) {
    sheet.style.transform = `translate3d(0, ${offset}px, 0)`;
  }

  function reset() {
    sheet.style.transition = "";
    sheet.style.transform = "";
    sheet.style.boxShadow = "";
    sheet.style.animationDuration = "";
  }

  function settle() {
    sheet.style.transition = `transform ${SETTLE_MS}ms ${CURVE}`;
    moveTo(0);
    timer = setTimeout(reset, SETTLE_MS);
  }

  function close(offset: number, speed: number) {
    // The site's own closing animation takes over from here, about as fast as the finger was.
    const rest = sheet.offsetHeight - offset;
    const duration = Math.min(300, Math.max(120, rest / Math.max(speed, 0.1)));
    sheet.style.animationDuration = `${Math.round(duration)}ms`;
    onClose();
    // The site may refuse, such as while it is saving.
    timer = setTimeout(() => {
      const isClosing = sheet
        .getAnimations()
        .some(
          (animation) => animation instanceof CSSAnimation && animation.playState === "running",
        );
      if (sheet.isConnected && !isClosing) settle();
    }, CLOSE_CHECK_MS);
  }

  function decide(current: Drag, dx: number, dy: number, target: EventTarget | null) {
    if (Math.abs(dx) > Math.abs(dy)) return "ignored";
    const canScroll = getScrollers(target, sheet).some(
      ({ scrollTop, scrollHeight, clientHeight }) =>
        dy > 0 ? scrollTop > 0 : scrollTop + clientHeight < scrollHeight - 1,
    );
    if (canScroll) return "ignored";
    current.from = pickUp();
    // From here, so the sheet doesn't jump by the distance it took to decide.
    current.y += dy;
    return "sheet";
  }

  function handleStart({ touches, target }: TouchEvent) {
    const touch = touches[0];
    if (drag?.mode === "sheet") return;
    if (!touch || touches.length > 1 || !isSheet()) {
      drag = null;
      return;
    }
    // In a field that is being edited, a drag moves the cursor. A slider follows the finger itself.
    const isTaken =
      target instanceof Element &&
      (target.matches('input[type="range"]') ||
        (target === document.activeElement && target.matches("input, textarea")));
    drag = {
      id: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
      mode: isTaken ? "ignored" : "undecided",
      from: 0,
      distance: 0,
      moves: [],
    };
  }

  function handleMove(event: TouchEvent) {
    const touch = [...event.touches].find(({ identifier }) => identifier === drag?.id);
    if (!drag || !touch || drag.mode === "ignored") return;
    const dy = touch.clientY - drag.y;
    if (drag.mode === "undecided") {
      const dx = touch.clientX - drag.x;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < START_PX) return;
      // The browser is already scrolling.
      if (!event.cancelable) {
        drag.mode = "ignored";
        return;
      }
      // With the keyboard open, a drag down only closes that, as in native forms.
      if (document.documentElement.style.getPropertyValue("--nextshell-keyboard")) {
        drag.mode = "ignored";
        return;
      }
      drag.mode = decide(drag, dx, dy, event.target);
      if (drag.mode !== "sheet") return;
    }
    if (event.cancelable) event.preventDefault();
    drag.distance = drag.from + touch.clientY - drag.y;
    drag.moves.push({ time: event.timeStamp, y: touch.clientY });
    moveTo(follow(drag.distance));
  }

  function getSpeed(now: number, moves: Drag["moves"]) {
    const recent = moves.filter(({ time }) => now - time < SPEED_WINDOW_MS);
    const first = recent[0];
    const last = recent.at(-1);
    return first && last && last.time > first.time
      ? (last.y - first.y) / (last.time - first.time)
      : 0;
  }

  function handleEnd({ timeStamp, touches, type }: TouchEvent) {
    if (!drag || [...touches].some(({ identifier }) => identifier === drag?.id)) return;
    const { mode, distance, moves } = drag;
    drag = null;
    if (mode !== "sheet") return;
    const speed = getSpeed(timeStamp, moves);
    if (type === "touchend" && closesAt(distance, speed, sheet.offsetHeight))
      close(distance, speed);
    else settle();
  }

  const listeners = new AbortController();
  const { signal } = listeners;
  sheet.addEventListener("touchstart", handleStart, { passive: true, signal });
  // Not passive, because it has to keep the page from scrolling.
  sheet.addEventListener("touchmove", handleMove, { passive: false, signal });
  sheet.addEventListener("touchend", handleEnd, { signal });
  sheet.addEventListener("touchcancel", handleEnd, { signal });
  return () => {
    listeners.abort();
    clearTimeout(timer);
  };
}
