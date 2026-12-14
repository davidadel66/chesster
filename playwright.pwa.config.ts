import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// `npm run e2e:pwa` (ui-ux 21): the service worker exists only in a production build, so this builds the app and
// serves it with `vite preview` (the fake Supabase's address baked in, as the dev server's is), then runs
// e2e/pwa/*.pwa.ts. The main config never runs these.
const PORT = Number(process.env.E2E_PORT ?? 5199)

export default defineConfig({
  ...base,
  testDir: 'e2e/pwa',
  testMatch: '*.pwa.ts',
  testIgnore: [],
  use: { ...base.use, baseURL: `http://localhost:${PORT}`, serviceWorkers: 'allow' },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    env: { VITE_SUPABASE_URL: 'https://fake.supabase.co', VITE_SUPABASE_ANON_KEY: 'fake-anon-key' },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
})
