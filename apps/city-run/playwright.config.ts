import { defineConfig } from "@playwright/test";

// Browser checks run with `npm run test:e2e`, apart from `npm test`.
export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  reporter: "list",
  use: { baseURL: "http://localhost:5174" },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:5174/",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
