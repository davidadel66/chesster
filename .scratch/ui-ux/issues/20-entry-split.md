# 20: Split the entry chunk; a board-shaped loading shell

Status: done (merged into master at 9773af5)

Blocked by: 03, 15, 18 (each adds to `Root.tsx`'s routes and title effect; this ticket restructures Root's imports)

Size: M

E2E port: 5320 (`E2E_PORT=5320 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 31; Solution 5).
- Plan item 7.2 and "Missing from the plan (verifier)": the entry chunk is 946 KB raw / 282 KB gzip, with React Flow and Supabase loaded on `#/`; lazy-load App, GamesPage and ProfilePage the way Gallery is (`src/Root.tsx:45`). Measure before and after (the speed-up is a guess until measured).
- Evidence: `research.json` critic 7 (`/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/critic/build/dist/assets/index-DdqwzkAC.js`: 946,610 B; gzip -9 281,591 B), competitors 6 (a board shell in place of "Loading…"); `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/competitors/shots/chessbook-home.png`.

## What to build

- **Measure first**: `npm run build`, then record each `dist/assets/*.js` chunk's raw and `gzip -9` size (a small script or a one-liner; commit nothing generated). Record the entry chunk's numbers in the As built.
- **Lazy routes** in `src/Root.tsx`: `App` (with `LearnRoute`, `:72-79`), `GamesPage` (`:15`) and `ProfilePage` (`:16`) become `lazy(() => import(...))` like `Gallery` (`:45`), each in its own `Suspense` + `ErrorBoundary` (the study route already has both, `:281-297`). `ProgressPage`, `Landing`, `NotFound`, the Credits page (ticket 15) and the first run (ticket 18) can stay in the entry if small; measure.
- **React Flow's CSS**: `src/main.tsx:6` imports `@xyflow/react/dist/style.css` for every page; move the import into the study chunk (`TreeCanvas.tsx`), so the landing doesn't load it. (CLAUDE.md says "CSS imported once in `main.tsx`": ticket 29 updates that line; it is still imported once.)
- **Supabase off the landing's path**: `src/account/supabase.ts:1,12-13` creates the client at import, and `session.ts`, `remote.ts`, `games.ts`, `connections.ts` and `analysis.ts` import it, all reached from Root. Make the client lazy: `getSupabase(): Promise<SupabaseClient | null>` with a dynamic `import('@supabase/supabase-js')` (memoised); `null` at once when the two `VITE_` vars are unset. `session.ts`'s `start()` (`:46-51`) awaits it (the status is `loading` until then, as today until the stored session is read; the account chip shows nothing while loading); every other caller awaits it where it calls today. Keep `profileReturnUrl` synchronous. The sign-in return (`?code=`, `detectSessionInUrl`) must still complete: the client is created on the first `useSession()` subscribe, which Root does on every page.
- **A board-shaped loading shell** in place of `const loading = <div data-testid="loading">Loading…</div>` (`Root.tsx:81`, used for the gallery and the study route): the `SiteHeader` (with the right section marked) and, under it, a board-sized block in the study layout (`--drill-board-size` square, the `--skeleton` / `--skeleton-shine` tokens, `App.css:57-58`), and for the gallery a stage-and-stats placeholder; under reduced motion no shine. Keep `data-testid="loading"` on it (e2e may wait on it).
- Nothing else changes in behaviour.

## Acceptance criteria

- [ ] The As built records the entry chunk's raw and gzip size before and after, and lists which chunks now hold the study app, React Flow, Supabase, My Games and Profile.
- [ ] The landing's entry chunk contains no React Flow and no Supabase code (check the built chunk for `@xyflow` / `supabase` markers, or Vite's manifest).
- [ ] Playwright: `#/` loads without requesting the study chunk or the Supabase chunk (watch `page.on('request')` for chunk names; with accounts on, the Supabase chunk loads once the session is read, which may be after first paint: assert the landing's hero is visible before it).
- [ ] Playwright: a direct load of `#/learn/italian?mode=practice` shows the loading shell (header + board block) then Practice; a slowed chunk (`page.route` with a delay) keeps the shell up meanwhile.
- [ ] Playwright: sign-in flows (`e2e/account.spec.ts`, `e2e/profile.spec.ts`), My Games and Profile green; accounts off (no `VITE_` vars) still works (existing tests).
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5320 npm run e2e` green.

## Files likely touched

`src/Root.tsx`, `src/main.tsx`, `src/components/TreeCanvas.tsx`, `src/account/supabase.ts`, `src/account/session.ts`, `src/account/remote.ts`, `src/account/games.ts`, `src/account/connections.ts`, `src/account/analysis.ts`, `src/components/LoadingShell.tsx` (new), `src/App.css`, `e2e/app.spec.ts` or a new `e2e/loading.spec.ts`.

## As built

Branch `feat/ui-ux-20`. Shots (script `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/20/entry.shots.ts`, copied into `e2e/shots/` to run with `playwright.shots.config.ts`, then removed; each lazy route held back by `page.route`, shot loading, released, shot ready, at 1440×900, 1366×650, 1100×800 and 390×844): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/20/before/` (the study route's "Loading…" while the opening's data loads, and the gallery's; My Games and Profile had no loading state, they were in the entry), AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/20/after/` (`{practice,explore,gallery,games,profile}-{loading,ready}-<size>.png`). Sizes measured by `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/20/measure.sh` (each `dist/assets` chunk's bytes, `gzip -9` bytes and the libraries it holds, by markers such as `ReactFlowProvider` and `GoTrueClient`); outputs `before.txt`, `after.txt`, `after-merge.txt` and `after-accounts-off.txt` beside it.

### Measured

Built with the two `VITE_SUPABASE_*` vars set, as the deployed app is (without them Vite drops the dead `createClient` call, so the old entry measured 743,108 B there; the critic's 946,610 B was an older tip).

| What the landing (`#/`) downloads | Before | After (merged tip) |
|---|---|---|
| Entry chunk `index-*.js` | 961,558 B raw / 286,268 B gzip -9 | 286,520 / 90,330 |
| Shared vendor chunk `motion-*.js` (modulepreloaded by `index.html`) | (inside the entry) | 126,287 / 39,066 |
| JavaScript in all | 961,558 / 286,268 | 412,807 / 129,396 (-57% raw, -55% gzip) |
| Stylesheet `index-*.css` | 121,473 / 22,064 | 108,761 / 20,390 |

Where things are now (after the merge): the **study app** is `App-*.js` (269,260 / 86,429, with **React Flow**) plus `App-*.css` (React Flow's stylesheet, 15,413 / 2,553) and small shared chunks (`StudyBoard`, `MoveNote`, `StreakChip`); **Supabase** (supabase-js) is `dist-*.js` (214,145 / 54,452; Rolldown names it after the library's folder); **My Games** is `GamesPage-*.js` (51,211 / 14,739, with `synced-*.js`); **Profile** is `ProfilePage-*.js` (28,708 / 9,128); the gallery stays `Gallery-*.js` (three.js). The entry chunk holds no React Flow and no Supabase code (no `ReactFlowProvider`, `xy-edge-stroke-default`, `GoTrueClient` or `X-Client-Info`; its CSS has only App.css's own `.react-flow__*` overrides). What the entry still pulls in through `motion-*.js`: react-chessboard (with dnd-kit) and chess.js, because the landing's hero, Progress's side marks and the first run's boards use react-chessboard's `defaultPieces`, and the package is one bundled module.

### What exists now

- **Lazy routes** (`src/Root.tsx`): `App`, `GamesPage` and `ProfilePage` are `lazy()` like `Gallery`, each import's failure a `LoadFailure`. Each lazy route sits in its own `Suspense` and its own `ErrorBoundary` with a key per route (`openings`, `profile`, `games`, the opening id), so a failed load on one page never sticks to the next one (a test proves it red without the keys). `LearnRoute` asks for the study app's chunk (`importApp()`) before it suspends on the opening's data, so the two load at once, not one after the other. Landing, Progress, NotFound, Credits and the first run stay in the entry.
- **Styles**: `import './App.css'` moved from `App.tsx` to `src/main.tsx` (it came into the entry only through the static `App` import). React Flow's stylesheet moved from `main.tsx` to `src/components/TreeCanvas.tsx`, still imported once; it now loads after App.css, which changes nothing: App.css themes it through the `--xy-*` variables it reads (React Flow defines only the `-default` ones) and its other overrides outrank it (the only equal-specificity pair, a selected edge's stroke, resolves to the accent either way).
- **The Supabase client** (`src/account/supabase.ts`): `getSupabase(): Promise<SupabaseClient | null>` from `lazyClient(config, make)`, a dynamic `import('@supabase/supabase-js')` made once and shared; `null` at once without the two vars (the library is never asked for); a failed chunk is forgotten so the next call tries again. `accountsConfigured` says synchronously whether accounts are set up; `authHealth` and `profileReturnUrl` stay synchronous. `session.ts`: the status starts `loading` with accounts on, as before, and `start()` (the first `useSession()` subscriber, which Root is on every page) awaits the client, then reads the stored session and listens, so a sign-in's return (`?code=`, `detectSessionInUrl`) completes as before, once the chunk is in. A chunk that doesn't arrive leaves `loading` and the next subscriber retries. `remote.ts`, `games.ts`, `connections.ts`, `analysis.ts` await the client where they used it; the reads reject as before when it fails, the writes that answered false or null still do (`saveRemote`, `saveBotGame`, `countSiteGames`), and the sign-in buttons and Delete answer the offline line when the chunk can't load.
- **Loading shells** (`src/components/LoadingShell.tsx`, in place of `<div data-testid="loading">Loading…</div>`; each keeps `data-testid="loading"`, `aria-busy="true"` and a visually hidden "Loading…" status):
  - `StudyShell({ opening, practice })`: the study header as it will be (Openings marked; the opening's name and side chip in the centre; the Explore/Practice toggle in the end slot, inert, the route's mode pressed). Practice: `.loading-drill` (Practice's shell padding and background, the 36px header row) over the board block at `--drill-board-size`. Explore: Explore's own layout classes (`app-body--explore`, `.study`, `.study-bar`, `.board-area`) with an empty tree column, an eval-bar placeholder and the board block at `--board-size`, and an empty moves column, so the block is where the board lands at every width (the tree drawer's bar row below 1180px, one column below 760px).
  - `GalleryShell({ side })`: the gallery header with the side toggle (inert, the route's side pressed), the stage's warm backdrop (`.g-stage`) and the stats column's first lines as placeholders (eyebrow, name, line; two lines of description), in `.gallery-body`.
  - `PageShell({ section })`: My Games and Profile, the header with its section marked over an empty page.
  - CSS (`App.css`, "Loading shells"): `.loading-board` is a square in the `--skeleton` colour with its light squares (a8, h1) faintly lighter (`--skeleton-shine` at 25% in a conic-gradient overlay), so it reads as an empty board; the shine is the existing `.skeleton` rule, off under reduced motion. No new tokens.
- **Failed page chunk**: `LoadError({ what })` / `ErrorBoundary loads`: My Games and Profile say "Couldn't load this page." with Retry; the opening's load keeps "Couldn't load this opening.".

### Two-way doors decided here

1. **The shell's header shows what the page's header will** (the opening's name and side, the inert mode or side toggle), not just the section: the header keeps its height (two rows between 721 and 1099px once the centre has content), so nothing moves when the page lands. The name is a `span` styled as the header's h1 (`.loading-title`), not an `h1`, and the copies carry no test ids, so tests and assistive tech read only the real page's.
2. **The board block is a faint empty board** rather than a flat block (tried first): "board-shaped" at a glance, still calm.
3. **Practice's block is exact at 1100px and wider** (checked at 1440×900 and 1366×650: the board lands on the block to the pixel). Below 1100px Practice's header has extra rows (chapter, dots, toggle), so the board lands lower than the block (about 68px at 390×844; same width and x). Matching it would copy that header's row heights, which ticket 19 (the phone Practice header) changes; left for then.
4. **My Games and Profile shells are the header only**: their chunks are small (15 KB and 9 KB gzip) and the pages draw their own placeholders once in.
5. **The gallery shell's stats lines** approximate the real column (eyebrow, name, opening line, two description lines), no stat boxes.
6. **The study chunk is fetched with the data**, not after it (a render-time preload in `LearnRoute`; idempotent).

### Not changed (noted)

- The gallery's chunk failure still reads "Couldn't load this opening." (as before this ticket).
- With accounts on, the landing still downloads the Supabase chunk, right after its first paint: Root subscribes to the session on every page, which is what completes a sign-in's return (the ticket's design). The hero paints first (a test holds the chunk back and sees the hero).
- The landing still downloads react-chessboard and chess.js (the `motion-*.js` chunk, 39 KB gzip) for the hero's pieces; giving the landing its own piece SVGs would take them off its path.
- CLAUDE.md's "CSS imported once in `main.tsx`" for React Flow is now TreeCanvas's import (ticket 29 updates the docs).

### Tests

- Vitest `src/account/supabase.test.ts` (`lazyClient`: null at once and no load without config; one client for every caller, however early; a failed load tried again by the next call). Red first.
- Playwright `e2e/loading.spec.ts` (13): `#/` paints the hero and its button while the Supabase chunk is held back, and never asks for `/src/App.tsx` or React Flow (code or CSS); `#/learn/italian?mode=practice` shows the shell (`aria-busy`, the header with Openings marked and the opening's name, a 680px square block at 1440×900), still up after a second with the chunk held, then Practice ("Your move") with the board exactly on the block; Explore the same; at 390×844 no sideways scroll and the board as wide as the block, at its x; the block shimmers and stands still under reduced motion; the gallery's stage and stats shell; My Games and Profile show their header with the section marked while held, then the page; a failed My Games or Profile chunk says "Couldn't load this page." with Retry; that failure doesn't stick when going on to Profile; axe finds nothing serious on the Practice and Black gallery shells. All but the axe pair were red before the code. `e2e/gallery.spec.ts`'s lazy-route test now expects the shell's stage in place of the text "Loading…".
- Accounts off (a dev server without the `VITE_` vars, an ad-hoc spec run once, not committed: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/20/accounts-off.adhoc.spec.ts`): the landing, Practice, Explore, the gallery, My Games, Profile and Progress load with no Supabase request and no account chip (7/7).

### Checks (from the worktree)

After merging `feat/ui-ux` (tickets 12, 13 and 25; no conflicts): `npm run lint` (clean), `npm test` (96 files, 3254 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning, now only for the gallery). With `E2E_PORT=5320 CI=1`: `loading`, `account`, `profile`, `header`, `games`, `progress-eras` (134/135: header.spec's "390px wide … do not scroll sideways" failed once under load, 14px of the landing's reveal mid-animation, and passed 3/3 alone). Before the merge: `loading`, `gallery`, `account`, `profile`, `games`, `header`, `landing`, `a11y`, `progress-eras`, `games-book-load`, `explore-sizes` (195/201 under a load average near 25 from other tickets' suites; the six, gallery G2, G5–G8 and games-book-load's 300 ms timing bound, then passed alone, as did gallery B1, which timed out once in a second run). The full suite was not run here (other tickets run theirs at the same time).

### After the review

- **Practice's shell between 761 and 1099px** (review pages-spec-3): the board landed 74px under its block (1000×800 and 820×800), because without the side panels Practice's header has rows under the line's name (the chapter, the plan's dots, Lines / Punish). `StudyShell` now holds their places there (`.loading-drill-head.practice-head`: the name's 36px, a chapter and dots spacer at the Italian's sizes and an inert Lines / Punish / Masters toggle, all unseen), wrapping as the real rows do, so the board lands where its block was at 1000×800, 820×800 and 1000×1200 (`e2e/loading.spec.ts`, red before).
- **The header's controls** (review pages-standards-7): the shell draws the real `ModeToggle` at every width (its new `inert` form: no clicks, no focus, no test ids, so nothing waiting for the study app's toggle finds the shell's), and keeps the settings gear's place, so the toggle no longer shifts left by the gear when the page lands. `InertToggle` stays for the controls whose components live in the lazy chunks (the gallery's White / Black, Practice's Lines / Punish).
- **One page loader** (review pages-standards-2): `pageChunk(load, what)` (`src/loadFailure.ts`) turns a page chunk's failure into a LoadFailure; `LazyRoute` in Root is the boundary (keyed by section) and Suspense of the gallery, My Games and Profile.
- **The tab's title while the study route loads or fails** (review pages-correctness-2): see ticket 03.
- **A new version over an open page**: see ticket 21 (decisions #19).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
