import { defineConfig, devices } from '@playwright/test';

/** Static server over the repo root so /dist and /tests/fixtures are both reachable. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4321',
    trace: 'off',
  },
  webServer: {
    command: 'python3 -m http.server 4321 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4321/package.json',
    reuseExistingServer: true,
    timeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Playwright's bundled Chromium no longer supports macOS 13; drive the
        // installed Chrome instead (CI installs its own via `playwright install`).
        channel: process.env.CI ? undefined : 'chrome',
        launchOptions: {
          args: [
            // Metal only exists on macOS; CI is Linux and renders through ANGLE's
            // software backend, which the unsafe-swiftshader flag permits.
            ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
  ],
});
