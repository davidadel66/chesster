# 20: Split the entry chunk; a board-shaped loading shell

Status: ready-for-agent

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

(to fill in)
