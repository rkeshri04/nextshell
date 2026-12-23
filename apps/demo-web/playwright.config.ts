import { defineConfig, devices } from "@playwright/test";

const baseURL = `http://localhost:${process.env.PORT ?? 3000}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { baseURL },
  webServer: { command: "pnpm start", url: baseURL, reuseExistingServer: true },
  projects: [{ name: "iphone", use: devices["iPhone 15"] }],
});
