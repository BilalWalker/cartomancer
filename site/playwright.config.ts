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
    baseURL: "http://localhost:4177",
    browserName: "chromium",
    trace: "off",
  },
  projects: [
    {
      name: "desktop",
      // Touch gestures need a touch context: they run on the phone project only.
      testIgnore: "hero-touch.spec.ts",
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: "phone",
      use: {
        viewport: { width: 375, height: 667 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: "npm run build && npx vite preview --port 4177 --strictPort",
    url: "http://localhost:4177/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
