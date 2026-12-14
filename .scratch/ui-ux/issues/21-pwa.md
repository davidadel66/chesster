# 21: Installable, with offline Practice

Status: ready-for-agent

Blocked by: 20 (the chunks this caches are the ones ticket 20 splits)

Size: M

E2E port: 5321 (`E2E_PORT=5321 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 32; Solution 5).
- Plan item 7.4 (an owner call, approved: "the PWA dependency", `decisions.md` Owner's answers): `vite-plugin-pwa` (MIT).
- Evidence: `research.json` competitors 9 (`index.html` has no manifest link; `public/` holds only `engine/` and `favicon.svg`).

## What to build

- **The dependency**: `vite-plugin-pwa` as a devDependency, configured in `vite.config.ts` (it uses `nodenext` resolution via `tsconfig.node.json`: keep its imports valid there).
- **Manifest**: name "chesster", short_name "chesster", `display: standalone`, `start_url: '/'`, `theme_color` and `background_color` the light page colour (`--bg`, `#faf8f5`; the header's `--surface` `#fff` for theme if it looks better: choose), icons 192 and 512 (plus a maskable 512). Render the PNGs from `public/favicon.svg` with a small script using Playwright's Chromium (already a devDependency; e.g. `scripts/make-icons.ts`, run once, PNGs committed in `public/`). Add `<meta name="theme-color">` to `index.html`.
- **What is cached**:
  - Precache the app shell: `index.html`, the entry JS and CSS, the fonts.
  - Each opening's data (the tree, evals and notes chunks `loadOpening` imports, `src/data/registry.ts`) and the study chunk: cached **on demand** (runtime caching, cache-first with a versioned cache name), so an opening opened once works offline.
  - **Never precache** `public/engine/**` (the ~ Stockfish lite build) or the gallery's three.js chunk (`globIgnores` / `navigateFallbackDenylist` as needed); they may be runtime-cached only when used, or not at all (choose; record).
  - No caching of the API (`/api/**`) or Supabase requests.
- **Updates**: `registerType: 'autoUpdate'`, or a quiet prompt-free update on the next load (no toast or banner: minimal text).
- **Accounts**: offline, the account features fail as they do with a bad network today (ticket 04's short text); the progress record is local, so Practice keeps recording.

## Acceptance criteria

- [ ] `npm run build` emits `manifest.webmanifest` and the service worker; the precache list contains no `engine/` file and not the gallery chunk (assert in a small script or a Vitest test reading the built manifest's list, or in the Playwright test below).
- [ ] Playwright against a production build (a separate config, e.g. `playwright.pwa.config.ts` running `npm run build && npx vite preview --port $E2E_PORT --strictPort` with the fake Supabase env, and `npm run e2e:pwa`; the main config ignores it): open `#/learn/italian?mode=practice`, wait for the service worker to control the page, play a move; then `context.setOffline(true)`, reload: Practice loads and a correct move is accepted; `#/learn/ruy-lopez` (never opened) shows the load error, not a blank page.
- [ ] Lighthouse or Chrome's Application panel (by hand; record in the As built): installable, no manifest warnings.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5321 npm run e2e` and the PWA test green.

## Files likely touched

`package.json`, `vite.config.ts`, `index.html`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png` (new), `scripts/make-icons.ts` (new), `playwright.config.ts`, `playwright.pwa.config.ts` (new), `e2e/pwa/offline.pwa.ts` (new).

## As built

(to fill in)
