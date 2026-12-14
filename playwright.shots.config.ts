import { execSync } from 'node:child_process'
import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// `npm run shots`: every route and state (e2e/screens.ts) at four sizes, written to shots/<label>/ (git-ignored)
// for before/after review. Not a test of the look: nothing is compared (ui-ux decisions #9). The label is
// SHOTS_LABEL, else the current commit's short hash. SHOTS_SCHEME=dark shoots the dark theme (ui-ux 22): the
// browser reports a dark system, so the app follows it.
const label = process.env.SHOTS_LABEL ?? execSync('git rev-parse --short HEAD').toString().trim()
process.env.SHOTS_DIR = `shots/${label}`

export default defineConfig({
  ...base,
  testDir: 'e2e/shots',
  testMatch: '*.shots.ts',
  testIgnore: [],
  // Each screen is one test that shoots its four sizes; the stage and the line plays take a while.
  timeout: 180_000,
  use: { ...base.use, reducedMotion: 'reduce', colorScheme: process.env.SHOTS_SCHEME === 'dark' ? 'dark' : 'light' },
})
