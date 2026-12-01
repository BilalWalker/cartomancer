import { defineConfig } from "@playwright/test";

// Browser checks run with `npm run test:e2e`, apart from `npm test`.
// The server is the production build served by `vite preview`.
export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  retries: 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:4175",
    trace: "off",
  },
  projects: [
    {
      name: "desktop",
      use: {
        browserName: "chromium",
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    command: "npm run build && npx vite preview --port 4175 --strictPort",
    url: "http://localhost:4175/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
