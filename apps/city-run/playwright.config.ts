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
    baseURL: "http://localhost:4174",
    trace: "off",
  },
  projects: [
    {
      name: "desktop",
      testMatch:
        /.*(load|run-desktop|drive-keys|map-keyboard|drag-map|layout|no-network|frame-time|fit-overlay|small-window)\.spec\.ts/,
      use: {
        browserName: "chromium",
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "phone",
      testMatch: /.*(load|run-phone|press-gas|layout|frame-time|fit-overlay)\.spec\.ts/,
      use: {
        browserName: "chromium",
        viewport: { width: 375, height: 667 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: "npm run build && npx vite preview --port 4174 --strictPort",
    url: "http://localhost:4174/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
