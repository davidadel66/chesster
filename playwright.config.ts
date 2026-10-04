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
    url: 'http://localhost:5199',
    reuseExistingServer: !process.env.CI,
  },
})
