import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { baseURL: "http://localhost:3000" },
  webServer: { command: "pnpm start", url: "http://localhost:3000", reuseExistingServer: true },
  projects: [{ name: "iphone", use: devices["iPhone 15"] }],
});
