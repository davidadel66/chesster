import { defineConfig } from '@playwright/test'

// E2E_PORT lets parallel worktrees each run their own dev server (default 5199).
const PORT = Number(process.env.E2E_PORT ?? 5199)

/**
 * Accounts (profiles spec): every server the suite starts talks to a Supabase the tests fake with page.route
 * (e2e/fakes/account.ts); a real `.env.local` never leaks into the suite because shell variables win over env
 * files in Vite. Shared with playwright.pwa.config.ts, whose build bakes it in.
 */
export const FAKE_SUPABASE_ENV = { VITE_SUPABASE_URL: 'https://fake.supabase.co', VITE_SUPABASE_ANON_KEY: 'fake-anon-key' }

export default defineConfig({
  testDir: 'e2e',
  // e2e/shots is `npm run shots` (playwright.shots.config.ts) and e2e/pwa is `npm run e2e:pwa` (a production build,
  // playwright.pwa.config.ts): never part of the suite.
  testIgnore: ['**/shots/**', '**/pwa/**'],
  projects: [
    {
      name: 'chromium',
      // SwiftShader WebGL2 for the gallery's three.js stage, pinned so headless runs render the same way.
      use: { browserName: 'chromium', launchOptions: { args: ['--use-angle=swiftshader'] } },
    },
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    env: FAKE_SUPABASE_ENV,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
})
