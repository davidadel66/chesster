import { defineConfig } from '@playwright/test'
import base, { FAKE_SUPABASE_ENV } from './playwright.config'

// `npm run e2e:pwa` (ui-ux 21): the service worker exists only in a production build, so this builds the app and
// serves it with `vite preview` (the fake Supabase's address baked in, as the dev server's is), then runs
// e2e/pwa/*.pwa.ts. The main config never runs these. Its own default port (5198, not the dev server's 5199), and
// never a server already listening there: the dev server has no service worker, and an old preview an old build.
const PORT = Number(process.env.E2E_PORT ?? 5198)

export default defineConfig({
  ...base,
  testDir: 'e2e/pwa',
  testMatch: '*.pwa.ts',
  testIgnore: [],
  use: { ...base.use, baseURL: `http://localhost:${PORT}`, serviceWorkers: 'allow' },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    env: FAKE_SUPABASE_ENV,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
})
