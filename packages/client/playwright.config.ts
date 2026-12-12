// ─── Playwright ────────────────────────────────────────────────────
// Browser checks against the dev-only preview page (preview.html), which
// renders PlayingScreen from real-engine fixtures. Run with
// `bun run test:e2e` from packages/client; the Vite dev server is started
// (and stopped) by Playwright on PREVIEW_PORT.

import { defineConfig, devices } from "@playwright/test";

/** Fixed, out of the way of `vite`'s default 5173 so a running dev server does not clash. */
const PREVIEW_PORT = 5199;

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  // Inside node_modules so failure artifacts are already git-ignored.
  outputDir: "./node_modules/.cache/playwright/test-results",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PREVIEW_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `bunx vite --host 127.0.0.1 --port ${PREVIEW_PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${PREVIEW_PORT}/preview.html`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
