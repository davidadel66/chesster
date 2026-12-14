# 29: Docs and visual baselines

Status: ready-for-agent

Blocked by: 01–26 and 30 (every ticket built in this pass; 27 and 28 are wontfix)

Size: M

E2E port: 5329 (`E2E_PORT=5329 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (Implementation Decisions: "Docs"; Testing Decisions: "Visual baselines").
- **decisions #14**: tickets don't edit `CLAUDE.md`, `CONTEXT.md` or `docs/BACKLOG.md`; each records an "## As built" section in its own ticket file; this ticket brings the docs up to date from them.
- **decisions #9**: no asserted screenshot baselines while the look changed; they come here, once it has settled. The plan's verifier on 5.1: emulate `reducedMotion: 'reduce'` (it stops replays and reveals) and mask the WebGL stage and the hero loop, or the baselines flake.

## What to build

### The docs, from every ticket's "As built"

Read `.scratch/ui-ux/issues/01-…` to `30-…` (their As built sections, not only their plans) and update:

- **`CLAUDE.md`**: everything a ticket changed that the file states. At least: the header (the gear in the study pages' end slot, the phone Practice header under 760px, ADR 0017; the routes `#/credits` and `#/start`; tab titles); Practice (the result in the foot, ADR 0015; "{san} is a little worse."; This line hidden until the first move; the plain chapter list; "Punish it"; "Next: {opening} · N due"; the New allowance equals the goal, ADR 0012 addendum; Masters / Guess the move, ADR 0019; typed moves; keys and the "?" sheet; sound, ADR 0016); the bot game now on Practice's shell (delete the paragraph saying it "still uses the older board-and-340px-panel layout and its `.practice-*` classes"); the card-less pages (Progress, My Games, Profile, Explore, gallery, landing with its White/Black strip); the landing's "Review · N due"; board presets (`data-board`), prefs (`chess-tree:prefs`: sound, board, pieces), piece sets; the dark theme (ADR 0018) and the colour rule ("colours are tokens on `:root` only", now plus the `data-board` and dark override blocks; `colors.ts`'s exception and the stage reading computed tokens); the React Flow CSS import (no longer in `main.tsx`); lazy routes and the lazy Supabase client; the PWA (what is and isn't cached); Commands (`npm run shots`, `npm run e2e:pwa`, `npm run build-masters`, `E2E_PORT`); Conventions (`@axe-core/playwright`, `vite-plugin-pwa` in the libraries list); Gotchas (the pieces' tabindex workaround; never precache `public/engine/`).
- **`CONTEXT.md`**: new or changed domain terms: the session's New allowance (equals the daily goal), the line's result, "Review · N due", model game / guess the move, board preset, piece set; anything a ticket renamed.
- **`docs/BACKLOG.md`**: this pass done (link the spec); 27 and 28 listed as deferred by the owner; anything a ticket's As built left for later.
- **`docs/CHANGELOG.md`**: one entry for the pass in the file's format (`## 2026-12-… — UI/UX pass: …`, `Branch: feat/ui-ux`, `Commits:`, `Touches:`, `Sources:` with the spec, decisions and ADRs 0015–0019), plain text of what a learner sees changed.
- **ADRs**: check 0015–0019 and the 0012 addendum exist and match what was built.
- The vision map (`.vision/map.json`, `docs/vision.html`) is updated by `/flow` after this lands; not part of this ticket.

### Asserted visual baselines

- `e2e/visual.spec.ts`: `expect(page).toHaveScreenshot()` per screen at **1440×900** and **390×844**, light theme: the landing (top), both galleries, Explore (Italian root), Practice (a line's start, your move; and a line's end with its result), the bot game (playing), Progress (seeded), My Games (the fake account's book fixtures), Profile (signed in, and signed out), Credits, the first run (both steps).
- Stable inputs: `reducedMotion: 'reduce'`; a fixed clock (`page.clock.install` / `setFixedTime`); a seeded progress record; the fake Supabase and scripted engine; `await document.fonts.ready`; `animations: 'disabled'`; **masks** on the gallery's WebGL stage and the landing's hero board loop (and any live "synced … ago" text).
- A small `maxDiffPixelRatio` (0.01 or as low as holds); snapshots committed under the spec's default folder. They are per platform (`-chromium-darwin`): note in CLAUDE.md where they were generated and how to update them (`npx playwright test e2e/visual.spec.ts --update-snapshots`).
- Optional, if it holds without flakes: the same at 1440×900 under `colorScheme: 'dark'`.

## Acceptance criteria

- [ ] Every claim in `CLAUDE.md` that a ticket of this pass made false is corrected (grep it for "340px", "main.tsx", "Learn 10 more", "Loading", "practice-done-chip", "side-swatch", "games-card", "progress-card"), and every new command, route, setting, ADR and gotcha is in it.
- [ ] `CONTEXT.md`, `docs/BACKLOG.md` and `docs/CHANGELOG.md` updated as above.
- [ ] `e2e/visual.spec.ts` passes twice in a row with no snapshot update in between.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5329 npm run e2e` green.

## Files likely touched

`CLAUDE.md`, `CONTEXT.md`, `docs/BACKLOG.md`, `docs/CHANGELOG.md`, `docs/adr/0012-learn-one-chapter-at-a-time.md` (check only), `e2e/visual.spec.ts` (new), `e2e/visual.spec.ts-snapshots/` (new).

## As built

(to fill in)
