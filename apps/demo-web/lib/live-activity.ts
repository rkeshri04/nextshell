import type { LiveActivityContent } from "@nextshell/live-activity/web";

export type Baking = { from: number; to: number; count: number };

const ORANGE = { light: "#c2410c", dark: "#fb923c" } as const;

/**
 * What the island and the Lock Screen show while something is in the oven. `origin` is the site's, because
 * an image needs a full address.
 */
export function describeBaking({ from, to, count }: Baking, origin: string): LiveActivityContent {
  const icon = { symbol: "oven.fill", color: ORANGE } as const;
  const timer = { timer: { to }, color: ORANGE, weight: "semibold" } as const;
  const progress = { progress: { from, to }, color: ORANGE } as const;
  const rolls = { text: `${count} rolls`, color: "secondary", size: 14 } as const;
  const button = {
    button: { text: "Add one", weight: "semibold" },
    id: "add",
    color: ORANGE,
  } as const;
  return {
    lockScreen: {
      column: [
        {
          row: [
            { image: `${origin}/icon.png`, width: 36, height: 36, radius: 8 },
            { column: [{ text: "In the oven", weight: "bold", size: 17 }, rolls], gap: 2 },
            { spacer: true },
            { ...timer, size: 28, design: "rounded" },
          ],
        },
        progress,
        button,
      ],
      gap: 10,
    },
    compactLeading: icon,
    compactTrailing: timer,
    minimal: { ...progress, shape: "circle" },
    expanded: {
      leading: { ...icon, size: 28, padding: 6 },
      center: { column: [{ text: "In the oven", weight: "bold" }, rolls], align: "center", gap: 2 },
      trailing: { ...timer, size: 20, padding: 6 },
      bottom: { column: [progress, button], gap: 10, align: "center" },
    },
  };
}

/** While speech is written down. The app stops it by itself, because the page is asleep by then. */
export function describeRecording(from: number): LiveActivityContent {
  const icon = { symbol: "mic.fill", color: "red" } as const;
  const timer = { timer: { from }, color: "red", weight: "semibold" } as const;
  const title = { text: "Recording", weight: "bold" } as const;
  const button = {
    button: { text: "Stop", weight: "semibold" },
    id: "stop",
    color: "red",
  } as const;
  return {
    lockScreen: {
      row: [{ ...icon, size: 28 }, title, { ...timer, size: 24 }, { spacer: true }, button],
      gap: 12,
    },
    compactLeading: icon,
    compactTrailing: timer,
    expanded: {
      leading: { ...icon, size: 28, padding: 6 },
      center: title,
      trailing: { ...timer, size: 20, padding: 6 },
      bottom: button,
    },
    actions: {
      stop: {
        call: { plugin: "speech", method: "stop" },
        content: {
          lockScreen: { row: [{ symbol: "checkmark.circle.fill" }, "Recording stopped"] },
        },
        stayFor: 60,
      },
    },
  };
}
