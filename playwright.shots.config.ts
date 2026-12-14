import { execSync } from 'node:child_process'
import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// `npm run shots`: every route and state (e2e/screens.ts) at four sizes, written to shots/<label>/ (git-ignored)
// for before/after review. Not a test of the look: nothing is compared (ui-ux decisions #9). The label is
// SHOTS_LABEL, else the current commit's short hash. SHOTS_SCHEME=dark shoots the dark theme (ui-ux 22): the
// browser reports a dark system, so the app follows it; its default label ends in "-dark", so a light and a dark run
// of one commit keep their own folders.
const dark = process.env.SHOTS_SCHEME === 'dark'
const label = process.env.SHOTS_LABEL ?? `${execSync('git rev-parse --short HEAD').toString().trim()}${dark ? '-dark' : ''}`
process.env.SHOTS_DIR = `shots/${label}`

export default defineConfig({
  ...base,
  testDir: 'e2e/shots',
  testMatch: '*.shots.ts',
  testIgnore: [],
  // One test per screen and size; the stage and the line plays take a while.
  timeout: 90_000,
  use: { ...base.use, reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light' },
})
