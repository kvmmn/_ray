import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.NEST_E2E_PORT || 4177);

export default defineConfig({
  testDir: path.join(root, "e2e"),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [
    ["list"],
    ["json", { outputFile: path.join(root, "e2e-results.json") }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      // Chromium-only in CI (no WebKit/Firefox install). Keep phone viewport + UA.
      name: "iphone-12",
      use: {
        ...devices["iPhone 12"],
        browserName: "chromium",
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "pixel-5",
      use: {
        ...devices["Pixel 5"],
        browserName: "chromium",
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `npx serve dist -l ${port} --no-port-switching`,
    cwd: root,
    url: `http://127.0.0.1:${port}/new.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
