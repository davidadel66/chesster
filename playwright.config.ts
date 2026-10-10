import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  projects: [
    {
      name: 'chromium',
      // SwiftShader WebGL2 for the gallery's three.js stage, pinned so headless runs render the same way.
      use: { browserName: 'chromium', launchOptions: { args: ['--use-angle=swiftshader'] } },
    },
  ],
  use: {
    baseURL: 'http://localhost:5199',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npm run dev -- --port 5199 --strictPort',
    // Accounts (profiles spec): the app talks to a Supabase that the tests fake with page.route; a real
    // `.env.local` never leaks into the suite because shell variables win over env files in Vite.
    env: { VITE_SUPABASE_URL: 'https://fake.supabase.co', VITE_SUPABASE_ANON_KEY: 'fake-anon-key' },
    url: 'http://localhost:5199',
    reuseExistingServer: !process.env.CI,
  },
})
