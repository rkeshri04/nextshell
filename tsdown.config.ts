import { defineConfig, type UserConfig } from "tsdown";

const shared: UserConfig = {
  // One file per module, so each keeps its own "use client".
  unbundle: true,
  checks: { moduleLevelDirective: false },
  platform: "neutral",
  // The protocol package is an internal detail, so its code is built in. `eager` finds its types.
  deps: { alwaysBundle: ["@nextshell/protocol"] },
  dts: { tsc: { eager: true } },
};

/** Builds what gets published. Inside this repo, everything uses the TypeScript source. */
export default defineConfig([
  { ...shared, cwd: "packages/web", entry: ["src/index.ts", "src/tailwind.ts"] },
  { ...shared, cwd: "packages/native", entry: ["src/index.ts", "src/config.ts"] },
  { ...shared, cwd: "packages/speech", entry: ["src/index.ts", "src/web.ts"] },
  { ...shared, cwd: "packages/live-activity", entry: ["src/index.ts", "src/web.ts"] },
]);
