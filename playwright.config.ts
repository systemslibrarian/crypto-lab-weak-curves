import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

/**
 * E2E runs against the production build served by `vite preview`, so what
 * passes here is what ships. Three projects:
 *   - a11y   — e2e/a11y.spec.ts, the axe WCAG gate plus the arithmetic oracles.
 *   - claims — e2e/claims.spec.ts, what the page SAYS, with the §4.1d negative claim.
 *   - challenge — e2e/challenge.spec.ts, the Python Challenge in the last tab.
 *
 * Port 4236 was taken from the catalog's port registry (node tools/port-sync.js
 * reported it as the next free port on 2026-11-15); never the Vite default 4173.
 *
 * globalSetup clears the runtime observation sink and globalTeardown reads it
 * back: a mutation record whose killing test passed without executing the
 * shared marker helper on its marker fails the run. Deleting either line turns
 * that rule off, which is why the teardown treats a MISSING sink as a failure.
 */
// LAB_PORT lets a shared machine move the preview off this lab's own port; CI never sets it,
// so CI and every default run stay on 4236, strict.
const PORT = process.env.LAB_PORT ?? '4236';

export default defineConfig({
  testDir: './e2e',
  // Absolute paths: a relative one is resolved against the directory of whichever config file
  // loads this one, which is not this directory when another config wraps it.
  globalSetup: fileURLToPath(new URL('./e2e/global-setup.ts', import.meta.url)),
  globalTeardown: fileURLToPath(new URL('./e2e/global-teardown.ts', import.meta.url)),
  fullyParallel: false,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'list' : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}/crypto-lab-weak-curves/`,
    colorScheme: 'dark',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'a11y', testMatch: /a11y\.spec\.ts/, use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
    { name: 'claims', testMatch: /claims\.spec\.ts/, use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
    // The Python Challenge runs real Python in the page; like the claims, its rules and verdicts do not
    // vary by browser, so it runs in one engine.
    { name: 'challenge', testMatch: /challenge\.spec\.ts/, use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
  ],
  webServer: {
    // Build before serving: `vite preview` only serves whatever is already in
    // dist/, so without this a failing build leaves the previous good bundle in
    // place and the suite passes green against code that no longer compiles.
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/crypto-lab-weak-curves/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
