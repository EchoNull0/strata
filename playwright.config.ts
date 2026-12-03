import { defineConfig, devices } from "@playwright/test";

const url = "http://127.0.0.1:5199";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  use: { baseURL: url },
  webServer: { command: "npx vite --host 127.0.0.1 --port 5199 --strictPort", url },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
});
