import type { ExpoConfig } from "expo/config";
import shell from "./shell.config.ts";

// Plain HTTP is only allowed when the app is built against a local http:// address.
const isLocalHttp = shell.url.startsWith("http://");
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
    ["expo-build-properties", { android: { usesCleartextTraffic: isLocalHttp } }],
  ],
} satisfies ExpoConfig;
