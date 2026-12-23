import { getBackground } from "@nextshell/native/config";
import type { ExpoConfig } from "expo/config";
import shell from "./shell.config.ts";

// Plain HTTP is only allowed when the app is built against a local http:// address.
const isLocalHttp = shell.url.startsWith("http://");
const background = getBackground(shell);
const bundleId = process.env.APP_BUNDLE_ID ?? "dev.nextshell.demo";

export default {
  name: shell.name,
  slug: "nextshell-demo",
  scheme: "nextshell-demo",
  version: "0.1.0",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: bundleId,
    infoPlist: isLocalHttp
      ? {
          NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
          NSLocalNetworkUsageDescription: "Loads the demo site from your computer.",
        }
      : {},
  },
  android: { package: bundleId },
  plugins: [
    "expo-router",
    // Plain, so the app seems to start with an empty page. Without an image, iOS ignores these colors
    // and uses its own white or black, which is the same unless the shell config sets `background`.
    [
      "expo-splash-screen",
      { backgroundColor: background.light, dark: { backgroundColor: background.dark } },
    ],
    [
      "@nextshell/speech",
      {
        microphonePermission: "Records what you want to have written down.",
        speechRecognitionPermission: "Turns the recording into text.",
      },
    ],
    // The widget extension that `@nextshell/live-activity` draws in.
    [
      "expo-widgets",
      { bundleIdentifier: `${bundleId}.widgets`, groupIdentifier: `group.${bundleId}` },
    ],
    ["expo-build-properties", { android: { usesCleartextTraffic: isLocalHttp } }],
  ],
} satisfies ExpoConfig;
