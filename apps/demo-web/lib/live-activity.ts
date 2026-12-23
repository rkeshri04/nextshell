import type { LiveActivityContent } from "@nextshell/live-activity/web";

export type Baking = { from: number; to: number; count: number };

const ORANGE = { light: "#c2410c", dark: "#fb923c" } as const;

/** What the island and the Lock Screen show while something is in the oven. */
export function describeBaking({ from, to, count }: Baking): LiveActivityContent {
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
            { ...icon, size: 28 },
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
