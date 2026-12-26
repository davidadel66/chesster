# 21: Installable, with offline Practice

Status: done (merged into master at 9773af5)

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

Branch `feat/ui-ux-21`. Shots (`/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/21/shots.pwa.ts`, copied into `e2e/pwa/` to run with `playwright.pwa.config.ts` against a production build, then removed; 1440×900 and 390×844): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/21/before/` (the integration tip built and previewed: every offline page is Chrome's own blank offline page; the favicon was the Vite logo), AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/21/after/` (`offline-{practice,explore,landing,progress,never-opened,games,profile,gallery}-<size>.png` after one online visit to Italian Practice; `offline-{games,profile}-signed-in-<size>.png` with the fake Supabase unreachable; `credits-<size>.png`; `icons.png`, the favicon before and after and the install icons under a circle and a squircle mask).

### What exists now

- **The dependency**: `vite-plugin-pwa` ^2.0.0 (MIT; devDependency; it brings `workbox-build` and `workbox-window`, build-time only). Workbox's runtime ships in `dist/workbox-*.js`, credited on the Credits page (Libraries: Workbox, Google LLC, MIT).
- **`vite.config.ts`**: `VitePWA` in `generateSW` mode, `injectRegister: false` (the page registers the worker itself), `registerType: 'autoUpdate'` with `skipWaiting` and `clientsClaim` set explicitly (the plugin sets them only when it injects the registration). A small `chesster:chunk-graph` plugin keeps the bundle's chunks at `generateBundle` (file, source module, entry or not, static imports, CSS) for the precache list. Its imports from `src/pwa/` carry `.ts` (the config is `nodenext`).
- **`src/pwa/manifest.ts`**: the manifest (`id` and `start_url` `/`, `scope` `/`, name and short name "chesster", `display: standalone`, `theme_color` `#ffffff` = `--surface`, `background_color` `#faf8f5` = `--bg`, icons 192 and 512 `any` and a 512 `maskable`); the plugin injects `<link rel="manifest" href="/manifest.webmanifest">` into the built `index.html` (not in dev).
- **`src/pwa/precache.ts`** (`precacheFiles(chunks, files)`, pure, used by the config's `manifestTransforms`): what the worker downloads ahead of use.
- **`src/pwa/warm.ts`**: `RUNTIME_CACHE = 'chesster-assets-v1'`, `assetsToWarm(urls, origin)` (the same-origin `/assets/` files the page fetched, once each) and `staleCaches(names)` (the runtime caches of other versions, which the page deletes).
- **`src/pwa/register.ts`** (`registerServiceWorker()`, called from `src/main.tsx` in production builds only): registers `/sw.js` after the page's `load`; on `controllerchange` posts Workbox's `CACHE_URLS` with `assetsToWarm(performance's resource entries)` to the worker that took over; deletes stale runtime caches.
- **`index.html`**: `<link rel="apple-touch-icon">`, and two `theme-color` metas, light `#ffffff` and dark `#1e1b18` (`--surface` in each theme; ticket 22's item 8, done here because 22 merged first), beside 22's `color-scheme`.
- **The icon**: `scripts/make-icons.ts` (run once with `npx tsx scripts/make-icons.ts`) writes `public/favicon.svg` (the cburnett white knight on the default board's dark square `#b58863`, corners rounded) and renders with Playwright's Chromium `public/icon-192.png`, `icon-512.png` (rounded, knight at 84%), `icon-maskable-512.png` (full bleed, knight at 70%, inside the 80% safe circle) and `apple-touch-icon.png` (180, full bleed, knight at 82%). The knight's drawing is copied into the script (react-chessboard's `defaultPieces.wN`): importing React's types into the scripts' typecheck (no DOM library) breaks the e2e files' element types. Credits: cburnett's use reads "Every board and the app's icon".
- **A failed route stays under the site header** (`ErrorBoundary`'s new `section` prop; Root passes it for the gallery, Profile, My Games and the study route): offline, an opening never opened or a page whose chunk isn't cached says "Couldn't load this opening." / "Couldn't load this page." under the header with that section marked, so an installed window (no browser bar) is never a dead end. `LoadError` takes `RenderError`'s look (one 16px line, Retry as a text button; `.error-actions` replaces `.render-error-actions`). The gallery's failed chunk now says "this page" (ticket 20 had noted "this opening" there).

### What is cached

| What | How |
|---|---|
| `index.html`, the entry chunk, its modulepreloaded vendor chunk and stylesheet | precached |
| The fonts' Latin faces (Inter, Instrument Serif normal and italic) | precached |
| `favicon.svg`, `manifest.webmanifest` | precached |
| The study app: `App-*.js`, its CSS (React Flow's) and its static imports | precached (see door 1) |
| The landing's lower half (`StoryBelowFold`, the stats chunk) | precached (the installed app opens on the landing) |
| Each opening's tree, evals, notes and master games | cache-first in `chesster-assets-v1` when first used |
| The gallery (three.js), My Games, Profile, the Supabase client, the other font subsets | cache-first in `chesster-assets-v1` when first used |
| `/engine/**` (Stockfish lite, about 7 MB) | never: no route, straight to the network |
| `/api/**`, Supabase's requests (another origin) | never |
| The install icons | not precached: the browser fetches them once, at install |

Precache: 16 files, 943,761 B raw, 345,863 B gzip -9 (measured on the final build), of which the study app is 291,492 / 91,762 and the landing's lower half 29,285 / 9,222. Navigations get the precached `index.html` (`navigateFallback`), except `/api/` and `/engine/`.

### Two-way doors decided here

1. **The study app is precached, not cached on demand** as the ticket said. Every chunk is content-hashed: an opening's data keeps its file name across code deploys (checked: `italian.tree-DrD1y-EU.js` was unchanged by a build with a changed entry), but `App-*.js` changes with almost every deploy. On demand, each deploy would leave an installed app unable to open Practice offline until it had been opened online once after the update (the new shell precached, the new study chunk not). Precached, the worker downloads it with each new version, in the background: about 92 KB gzip on the first visit and once per deploy. The landing's first paint is untouched (the worker installs after `load`).
2. **The first visit's files are handed to the worker** (`CACHE_URLS`): on a first visit the opening's data arrives before the worker controls the page, so without this the opening opened once would not work offline (checked: the offline test fails with it removed, 0 of 3 files cached).
3. **Updates take over at once, without a reload or a prompt**: the page registers the worker itself rather than through the plugin's `virtual:pwa-register`, whose auto-update reloads the page when a new worker activates (that would cut a Practice line short). The next load is the new version.
4. **The gallery is cached when used** (works offline after one visit), never precached. **The engine is never cached**: 7 MB, not content-hashed, and not part of the story; offline, a bot game shows its existing no-engine message.
5. **Only the Latin font faces are precached**; the other subsets load (and are cached) for a name that needs them.
6. **The runtime cache** is bounded by `maxEntries: 200` (least recently used goes first) with no maximum age (an expired entry would fail offline), takes only 200 answers, and ignores `Vary` (`vite preview` answers with `Vary: Origin`, which turned the page's module request into a miss against the copy handed to the worker). Its name carries a version; the page deletes other versions' caches.
7. **theme_color is the header's white** (`--surface`), not `--bg`, so an installed window's bar runs into the header; `background_color` (the splash) is `--bg`. `src/pwa/manifest.test.ts` holds both to App.css and the two `index.html` metas to `--surface` in light and dark. The manifest has one background colour, so a dark system's splash is light.
8. **The installability check is automated**: the PWA test asks Chrome itself through CDP (`Page.getInstallabilityErrors`: none; `Page.getAppManifest`: no errors), the data Chrome's Application panel shows. I could not open the owner's Chrome; Lighthouse 12 no longer has a PWA category. After the review (scripts-e2e-spec-4): those two are installability and parse errors, not the Manifest view's own warnings, which DevTools works out itself. With no `screenshots` (and no `description`) in `src/pwa/manifest.ts` the view is expected to warn "Richer PWA Install UI won't be available on desktop" (and on mobile) until a wide and a narrow screenshot are added. Accepted for now (a two-way door): the app installs without them, and screenshots would be two more pictures to keep in step with the look. Still open for the owner: Application → Manifest once by hand, to see that nothing else shows.
9. **A failed route under the site header** (above): not in the ticket, but offline makes that page a main path, and without a header an installed window could not leave it.
10. **The icon** (an owner question): `public/favicon.svg` was the Vite scaffold's logo, so the install icons "rendered from public/favicon.svg" would have been Vite's lightning bolt. The favicon and the icons are now the app's own white knight on the wood board's dark square.

### After the review: a new version never breaks the open page (decisions #19)

Review pages-correctness-1: doors 1 and 3 together broke the first visit after every deploy. The page ran the old version from the old precache; about 2 s later the new worker took over and, activating, dropped every file its own manifest doesn't list (Workbox's `PrecacheController.activate`), the old `App-*.js` and its imports among them, which the host no longer had either. Opening Practice then said "Couldn't load this opening.".

The fix (chosen over waiting for every old page to close, which would undo door 3, and over copying the old precache into the runtime cache, which still leaves the old version's never-fetched chunks, the gallery, My Games, Profile, gone from the host): **a page the new version took over loads again into it at the first build file it can't get.** `src/pwa/register.ts` notes a takeover (`controllerchange` on a page that already had a worker); Vite reports every failed dynamic import, a page's chunk, an opening's data, a piece set or Supabase's client alike (`vite:preloadError`, fired by its preload helper, which wraps every `import()` in the build); after a takeover the page calls `location.reload()` once, which keeps the address, so it opens where it was going, in the new version. Meanwhile `ErrorBoundary` draws nothing in place of "Couldn't load …" (`reloadingForUpdate()`): a route keeps its header over an empty page for the moment the reload takes. A file missing while the new worker is still installing (the first second or two) shows "Couldn't load …" until the new worker takes over, then the page loads again by itself. The reloaded page runs the version of the worker in charge, so it can't loop; offline after a takeover, an uncached opening reloads once and then says it couldn't load, as before.

Tests: `e2e/pwa/deploy.pwa.ts` (3; red before): a host in the test serves build A (`dist/`), then build B (built by the test with another anon key, so every chunk naming the entry is renamed) with A's files gone. A visit installs A's worker; the site opened again runs A from its precache until B takes over; then Practice opens (in B, at the same address, "Couldn't load" never drawn, watched across the reload), the gallery (never cached) opens the same way, and with B's install held, the gallery's failure says "Couldn't load" until B takes over and then opens.

### Offline, as seen (after one online visit to Italian Practice)

Practice, Explore, the landing and Progress work; a correct move is accepted and the review counted in the local record. An opening never opened, My Games and Profile (chunks never fetched) and the gallery (never visited) say "Couldn't load …" under the header. Signed in with Supabase unreachable, My Games shows "Loading your games…" while supabase-js retries, then ticket 04's "Your games didn't load. / Accounts are offline right now" with Retry (within 25 s); Profile's sites read "Checking…" meanwhile. Not changed here.

### Not changed (noted)

- When an opening's data itself changes (a tree rebuild), its new files are fetched on next use; until then that opening offline says "Couldn't load this opening.".
- Safari and iOS are not tested (the suite is Chromium only); iOS uses the 180 apple-touch-icon.
- Playwright's `page.route` answers even with `setOffline(true)`, so the offline account shots abort the fake Supabase explicitly; the PWA test needs nothing from it offline.
- CLAUDE.md, CONTEXT.md and the backlog are not edited (decisions #14): ticket 29 should add `npm run e2e:pwa`, `src/pwa/`, `scripts/make-icons.ts`, the cache table above and the header on failed routes.

### Tests

- Vitest: `src/pwa/precache.test.ts` (3: the shell, the study app and the landing kept from a build laid out as ticket 20's; never the engine, the gallery, the account pages, Supabase or an opening's data; only files the build has), `src/pwa/warm.test.ts` (2), `src/pwa/manifest.test.ts` (2). All red first.
- Playwright, production build: `e2e/pwa/offline.pwa.ts` (3) with `playwright.pwa.config.ts` (`npm run build && npx vite preview`, the fake Supabase's address baked in; `npm run e2e:pwa`; the main config ignores `**/pwa/**`): the manifest's fields and icons, the manifest link and the two theme colours, Chrome's installability; the precache holds `index.html`, the entry, the manifest, the favicon, the study app and the Latin font, and no PNG, nothing under `/engine/`, no gallery, opening or master file and no file containing three.js (`WebGLRenderer`); Italian Practice (`?seed=42`) online, the worker in control, a move played, the opening's three files cached, then offline and reloaded: Practice loads, the taught move is accepted and the review counted; `#/learn/ruy-lopez` says "Couldn't load this opening." under the header with Openings marked, and Progress opens from it. Red before the plugin (no manifest, no worker) and, for the hand-over, red with it removed.
- Playwright, dev server: `e2e/credits.spec.ts` (the Workbox row; red first), `e2e/gallery.spec.ts`'s failed-chunk test ("Couldn't load this page." and the header; red first).

### Checks (from the worktree)

After merging `feat/ui-ux` (tickets 14 and 22; one conflict in `index.html`, both sides kept, plus the dark theme-color): `npm run lint` (clean), `npm test` (100 files, 3281 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning for the gallery). `E2E_PORT=5321 CI=1 npm run e2e:pwa` 3/3. `E2E_PORT=5321 CI=1 npx playwright test e2e/explore-sizes.spec.ts e2e/loading.spec.ts e2e/credits.spec.ts e2e/a11y.spec.ts` 48/48; `e2e/app.spec.ts -g "failed opening load|failed demo load"` 2/2; `e2e/gallery.spec.ts -g "failed Gallery chunk"` 1/1. The full suite was not run (other tickets run theirs at the same time); the dev server has no worker, so the rest of the suite is untouched by it.

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
