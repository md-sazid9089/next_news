import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

/**
 * Routine tests never reach Cloudinary, whose free allowance the live site shares, even when the server under test shows
 * uploaded photos. E2E_CLOUDINARY=1 allows it, for the upload test only.
 */
const offline = process.env.E2E_CLOUDINARY === '1' ? [] : ['--host-resolver-rules=MAP *.cloudinary.com ~NOTFOUND'];

/**
 * Tests run against an already running server (the managed dev server in
 * Figma Make, or `pnpm dev` / `pnpm start` locally). Override with BASE_URL.
 */
export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    launchOptions: { executablePath, args: ['--no-sandbox', ...offline] },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    // Suites that write shared preview content run once, on desktop; they check phone layouts with their own viewports.
    {
      name: 'mobile',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      testIgnore: [/workflow\.spec\.ts/, /editor-body\.spec\.ts/, /recovery-drill\.spec\.ts/],
    },
  ],
});
