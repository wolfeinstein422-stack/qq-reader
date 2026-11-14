import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

// Phone sizes to check. SCREEN_SIZE=owner (etc.) checks just one while fixing.
const sizes = [
  { name: 'small', width: 320, height: 568 }, // small older phone
  { name: 'owner', width: 412, height: 915 }, // Redmi Note 13 Pro 5G
  { name: 'large', width: 480, height: 1040 }, // big phone
];
const only = process.env.SCREEN_SIZE;

// Use the Chrome already installed in the workspace if there is one;
// otherwise Playwright's own browser (installed on GitHub).
const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));

export default defineConfig({
  testDir: 'tests/screens',
  outputDir: 'test-results/screens',
  fullyParallel: true,
  retries: 0,
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2.6,
    colorScheme: 'dark',
    launchOptions: chrome ? { executablePath: chrome } : {},
  },
  projects: sizes
    .filter((s) => !only || s.name === only)
    .map((s) => ({ name: s.name, use: { viewport: { width: s.width, height: s.height } } })),
  webServer: {
    command: 'npx vite build --logLevel error && npx vite preview --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
