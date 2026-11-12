# Spec: Auto-level: your level picked from your rating, then six finer levels

Status: approved design (David, 2026-11-11, in the brief); tickets 01–06 in `issues/`. Decisions: [decisions.md](decisions.md). ADRs: `docs/adr/0006-your-level-from-your-rating.md` (phase 1), `docs/adr/0007-six-levels.md` (phase 2).

## Problem Statement

Every screen asks you to pick a level (a "Rating band" dropdown in the study app, a three-button switcher in the gallery), and most players don't know which Lichess rating group they belong to, least of all Chess.com players, whose ratings sit on another scale. A new visitor lands on 1400–1800 whatever their strength. The app already has your rating from the games you connected, but ignores it. Worse, the game matcher reads a Chess.com rating as if it were a Lichess one, so a Chess.com 1100 rapid player (about Lichess 1500) has their games matched against the Under 1400 tree. And three levels are coarse: a 1000 player and a 1350 player see the same tree.

## Solution

**Phase 1 (no data rebuild).** The app picks your level from your rating: the speed you play most (blitz, rapid or classical), on Lichess if you play there, else Chess.com converted to Lichess's scale. It changes your level only when your rating has clearly stayed across a boundary for a few games. Without a rating you get the default level, Under 1400. Every screen shows your level as a quiet label ("Under 1400 · Auto"); clicking it lets you set a level yourself, which sticks everywhere until you choose Auto. Old links that name a level keep showing that level. Your games are matched at the right level, Chess.com ones included.

**Phase 2 (data rebuild).** Six levels instead of three: Under 1000 · 1000–1200 · 1200–1400 · 1400–1600 · 1600–1800 · 1800+, default 1000–1200, with every tree, eval, note and gallery stat rebuilt. Your progress carries over: a move you know stays known wherever the same move is taught, and old links land on a sensible new level.

## User Stories

**Your level, picked for you**
1. As a player with Lichess connected, I want the app to open at the level my Lichess rating is in, so that I never pick one.
2. As a Chess.com-only player, I want my Chess.com rating converted to Lichess's scale before a level is picked, so that I get the tree of players as strong as me.
3. As a player connected to both sites, I want my Lichess rating to decide, so that the level comes from the scale the trees are built on.
4. As a player who plays rapid mostly and blitz sometimes, I want my rapid rating to count, so that the level follows the games I play most.
5. As a bullet player, I want bullet ignored, so that a fast-game rating doesn't pick the level for the openings I study.
6. As a player whose rating hovers around 1400, I want my level to stay put until I'm clearly past the boundary for several games, so that my tree doesn't flip between visits.
7. As a player who climbed past a boundary and stayed there, I want my level to move up on its own, so that the tree follows my progress.
8. As a player who hasn't played in months, I want my last rating still to count, so that I don't drop to the default level.
9. As a visitor who isn't signed in, or has no connected site, or only plays bullet, I want the default level, Under 1400, so that the tree starts where most newcomers are.
10. As a signed-in player reloading the page, I want it to open at my level straight away, not after my games have loaded, so that the page doesn't open at one level and stay there.

**Setting it yourself**
11. As a player, I want to see my level as a short label on the study app, the gallery and my profile, so that I know which tree I'm looking at.
12. As a player who thinks the pick is wrong, I want to set my level myself from that label, so that I study the tree I want.
13. As a player who set a level, I want it to stick on every screen, on reload and on my other devices, so that I set it once.
14. As a player who set a level, I want to go back to Auto with one click, so that the app picks again.
15. As a player who set a level on my laptop and later another on my phone, I want the later choice to win when the records merge, so that my last decision holds.
16. As a player, I want the label to say whether the level is Auto, in one short word, so that I can tell a picked level from one I set, with no explanation text.

**Everywhere the level is used**
17. As a player, I want Explore and Practice to open at my level, so that what I study is my level's tree.
18. As a player, I want the gallery's stats, stage and "Ready N" to be my level's, so that the gallery describes my games.
19. As a player, I want the progress page to show my level first for each opening I practise, so that my own numbers lead.
20. As a player, I want the Practise links on the progress page to open at my level, so that I practise my tree.
21. As a player, I want my bot games played at my level's strength, so that the bot plays like my opponents.
22. As a player opening an old link with `band=1400-1800`, I want that level shown, so that shared links and hotspot links still work.
23. As a player, I want each imported game matched at the level of the rating I had in it, converted when it came from Chess.com, so that Book and hotspots are measured against the right tree.
24. As a player whose Chess.com games were matched at the wrong level, I want them re-matched once on the next sync, so that my Games page is right without reconnecting.

**Phase 2: six levels**
25. As a 1000-rated player, I want a tree built from 1000–1200 games only, not from everyone under 1400, so that the replies I meet are the ones I'll face.
26. As a sub-1000 player, I want an Under 1000 level, so that the tree matches beginners' games.
27. As a new visitor without a rating, I want the default to be 1000–1200, so that I start at the most common level.
28. As a player who practised at Under 1400, I want every move I know to stay known in my new level wherever the same move is taught, so that I lose nothing.
29. As a player who practised at Under 1400, I want my mastery and readiness at my new level to count those moves at once, so that my numbers don't reset to "Not started".
30. As a player who set Under 1400 myself, I want my setting to become the new level my rating sits in, or 1000–1200, so that my choice still means something.
31. As a player with old `band=u1400` links, I want them to open at my level if it lies inside Under 1400, else at 1000–1200, so that links don't break.
32. As a player, I want every new position to have its note, so that the why-note never goes blank.
33. As a player, I want the gallery stats for all six levels, so that the gallery works at any level.
34. As a signed-in player, I want my games re-matched against the six-level trees on the next sync, so that Book and hotspots use them.

## Acceptance Criteria

Phase 1:
- `npm test` covers the conversion (each formula at sample points, Lichess unchanged, bullet ignored, daily and classical as rapid) and the level rule (site choice, speed choice with the 90-day window and its fallback, newest rating, hysteresis holding at a boundary and moving after three clear games, the override, the default).
- A Chess.com 1100 rapid game is matched at 1400–1800 (converted ≈ 1504); a Lichess 1100 game at Under 1400.
- `npm run e2e`, with the fake Supabase seeding games: Lichess rapid 1650 opens `#/learn/italian` at 1400–1800 with "1400–1800 · Auto"; Chess.com rapid 1100 does too; Chess.com rapid 800 (≈ 1282) opens Under 1400; signed out opens Under 1400; setting 1800+ from the label sticks across a reload, the gallery and the profile; Auto restores the picked level; `#/learn/italian?node=…&band=1800plus` opens 1800+ without changing your setting.
- The progress record with a `level` field round-trips; a record without it reads as Auto; a record with an unknown level id in its index loses that entry, not the record.
- No level id literal outside `src/openings.ts` in `src/` (tests and fixtures aside).

Phase 2:
- `BANDS` lists six levels; every tree, evals, notes and stats file covers them; `npm test` (data tests included) is green.
- A stored record from phase 1 (index at `u1400` and `1400-1800`, a set level `u1400`, bot games at `u1400`) loads with no move lost, its index rebuilt at the mapped levels, and mastery there counting the carried-over Known moves (unit test on the pure migration; e2e on a seeded record).
- `band=u1400` and `band=1400-1800` links open the mapped level (route unit test; one e2e).
- The next sync re-matches site games (summary version 4).
- `npm run build` passes; the per-opening data chunk and stats sizes are recorded in the ticket.

## Implementation Decisions

### The conversion (pure, new `src/level/convert`)

- One function: a site, a speed and a rating in, a rating on Lichess's scale out (or none, for a speed that doesn't count). Lichess ratings pass through. Chess.com: rapid → 0.74 · r + 690; blitz → 0.66 · r + 765; daily and classical → the rapid formula; bullet → none. Rounded to the nearest point.
- A `CONVERSION_VERSION` string (`chessgoals-2026-07`) and the source links and uncertainty (≈ ±70–130 above Chess.com ~800, ≈ ±150 below) in the module's doc comment. Refining the fit is a change to this module and its tests only.
- Daily games are not imported today (the importers keep rated blitz/rapid/classical only, as the trees' speeds), so the daily mapping exists for completeness and has no effect in phase 1.

### The level rule (pure, new `src/level/level`)

- `bandForRating(lichessRating)` moves here from `src/games/match` and reads the ranges from `BANDS`: each `BandConfig` gains `min`, the lowest Lichess rating of its range (0, 1400, 1800); a level's range is from its `min` to the next level's. No rating → `DEFAULT_BAND`.
- `levelFor(games, set, now)` returns your level: `{ bandId, source: 'set' | 'auto' | 'default', rating }` where `rating` is `{ value (Lichess scale), site, speed, played (the site's own number) } | null`, for the label's tooltip-free display and tests.
- **Rule** (`levelFor`):
  1. A set level wins: `source: 'set'`.
  2. Eligible games: source Lichess or Chess.com (never bot), speed blitz/rapid/classical, your own rating (`ratings[side]`) a finite number.
  3. Site: Lichess if any eligible Lichess game, else Chess.com. None → the default level, `source: 'default'`.
  4. Speed: among the site's eligible games played in the last 90 days, the speed with the most games; a tie goes to the speed of the newest game. With none in 90 days, the same over all the site's eligible games.
  5. The series: that site and speed's games, oldest first, each converted.
  6. **Hysteresis** (`MARGIN = 40` Lichess points, `RUN = 3` games): the level starts at the band of the first game. Each later game is *clear* when its rating lies outside the current level's range by more than `MARGIN`, *above* or *below*. A game that isn't clear resets the run; a clear game in the other direction starts a new run of 1; a clear game in the same direction adds 1. At `RUN` the level moves to the band, among the run's three games, closest to the current level, and the run resets. So the level moves only after three clear games in a row on one side, by the least the evidence supports, and a rating oscillating around a boundary never moves it.
  7. `rating` is the newest game's; `source: 'auto'`.
- Stateless: the same games give the same level on every device; nothing about the rule is stored.
- The constants (`LEVEL_WINDOW_DAYS = 90`, `MARGIN`, `RUN`) are exported for tests.

### Where the level is held (`Root`)

- The progress record (still version 1) gains `level: { set: BandId | null; setAt: number | null; auto: BandId | null }`, defaulted by `parseProgress` to all null. `auto` is a cache of the last `levelFor` result with `source: 'auto'`, written by `change` only when it differs. Pure helpers in `src/progress/progress`: `setLevel(p, bandId | null, now)` (null = Auto) and `cacheAutoLevel(p, bandId | null)`.
- `mergeProgress`: `set`/`setAt` from the record with the later `setAt` (the account's on a tie); `auto` from the local record.
- **Tolerant reader:** `parseProgress` drops index, punish index and celebration entries whose level id is unknown, and reads a game summary with an unknown level as unreadable only that game (skipped), instead of rejecting the whole record. This is phase 2's safety net (ADR 0007).
- `Root` loads the account's games once per sign-in and again after each visit sync that changed something, through the existing `loadAccountGames`, in a small hook beside `useVisitSync`. It computes `level = levelFor(games, record.level.set, now)` in a `useMemo`; while signed in and the games haven't loaded yet, it uses `record.level.auto` (then the default). Signed out: `levelFor(record.games, set, now)` (bot games only, so the default unless set).
- `Root` passes `level` (a `PlayerLevel`) and `onSetLevel(bandId | null)` down as props. `onSetLevel` funnels through `change` like every other update, so it saves locally and to the account.
- A change of your level does not reset an open study page: `App` already takes its level as initial state; the next navigation uses the new level. Picking from the label in the study app does switch the open page (it is an explicit choice).

### The label and its menu (`BandMenu` becomes `LevelMenu`)

- One component everywhere: a quiet chip reading the shown level's label, plus " · Auto" when the level shown is your Auto level; a set level or a URL's level shows the label alone. `aria-label` "Your level: {label}" (+ ", Auto"). No other text.
- Its menu: "Auto · {picked level}" first (checked when Auto), then one item per level (checked when set). Picking a level sets it; picking Auto clears it. Items stay buttons; Escape and outside clicks close it, as today.
- Study header: replaces today's `BandMenu` chip; picking switches the open page too (the existing `changeBand`, which restarts Practice).
- Gallery header: replaces `BandSwitcher`; the gallery opens at your level and the chip sets it. `BandSwitcher` is deleted.
- Profile card: the same chip beside the rating chips.
- Progress page: no chip. Each practised opening lists its started levels with your level first; the Practise link carries no level, so it opens at your level.
- Landing: unchanged (it shows the default level's stats; a visitor has no level yet).

### Everywhere else

- Study app (`App`): starts at `initialBand` (the URL's) or your level, never `DEFAULT_BAND` directly.
- Gallery: `useState` starts at your level; readiness and stats read the shown level.
- Bot games: `strengthFor` and `ratingFor` read a `botRating` field on `BandConfig` (1200, 1600, 2000 today, the current values) instead of matching ids; `strengthFor(rating)` keeps today's mapping (skill level under 1320, UCI_Elo above).
- Game matching (`matchGame`, browser and server): the game's own rating, converted by site and speed, then `bandForRating`. A game without a rating uses the default level. Each game is matched at the level of its own rating, not your current level (decisions.md).
- The re-match: `SUMMARY_VERSION` goes to 3, so each connection's next sync re-reads the first-sync window and overwrites the summaries; the analysis queue already recomputes rows whose book plies changed.
- `route`: unchanged in phase 1 (a `band=` it knows is honoured, one it doesn't is ignored).
- Phase-2 seam: every level-dependent value reads `BANDS` (`id`, `label`, `ratings`, `min`, `botRating`); `DEFAULT_BAND` stays the one default. Phase 2 then swaps the list, the default and the data, and adds the old-id map.

### Phase 2: six levels

- `BANDS` becomes six: `u1000` Under 1000 [0] min 0; `1000-1200` [1000] min 1000; `1200-1400` [1200] min 1200; `1400-1600` [1400] min 1400; `1600-1800` [1600] min 1600; `1800plus` 1800+ [1800, 2000, 2200, 2500] min 1800 (unchanged). `DEFAULT_BAND = '1000-1200'`. Labels: "Under 1000", "1000–1200", "1200–1400", "1400–1600", "1600–1800", "1800+".
- `botRating`: 1000, 1100, 1300, 1500, 1700, 2000. The lite engine can't play below about 1320 by UCI_Elo, so the three lowest levels play at skill level 0, as Under 1400 does today ("about 1300"); a weaker bot is out of scope.
- **Data**: `npm run build-tree` (all openings, six levels; explorer calls for the new groups aren't cached yet; Stockfish veto and mistakes), then `build-evals` (only new positions), `notes-todo`, then `build-stats`. Expect hours. The tree params stay as they are; if a level of an opening fails the data test (fewer than 2 root replies, too short), the ticket records it and lowers that opening's `minGames` for it or asks the owner.
- **Notes**: evals and notes are keyed by position (and move), never by level, so every note for a position kept in any level carries over; only new positions need notes, and notes for moves no longer in any tree are pruned (the data test forbids extra keys). The new notes are written by an agent from `notes-todo`'s JSONL in the existing house style (one sentence, the existing give-away rules), reviewed with `notes-todo -- --all`. The coverage test stays strict; the UI's existing "No note yet." is the fallback only if a note slips. Mistake and punish notes stay optional, as today.
- **Old ids** (`LEGACY_BANDS` in `src/openings`, read-only): `u1400` → { range [0, 1400), fallback `1000-1200` }, `1400-1800` → { range [1400, 1800), fallback `1400-1600` }. `mapLegacy(id, yourLevel)` returns your level when it lies in the range, else the fallback.
- **Carry-over** (pure, `src/progress/migrate`): moves need nothing (move keys are `position|uci`). In `parseProgress`, a legacy level's index and punish-index entries and a legacy `level.set` move to a `legacy` holding field (defaulted, absent once empty); a legacy `level.auto` becomes null (it is recomputed); bot games' legacy `bandId` maps to the fallback (a game's level is the bot's, not yours); `celebrated.mastered` legacy entries are dropped. A one-time pass in `Root`, once your Auto level is known (games loaded, or signed out), resolves each held entry with `mapLegacy` against that Auto level: the set level becomes the mapped level; for each held opening it loads the tree, writes the index and punish index for the mapped level from the tree (`yourMoveKeys`, `punishKeys`), marks that level celebrated if it is already all Known (so no stale toast), and clears the holding entry, all through `change`. `mergeProgress` unions the holding field like the index. Account bot-game rows keep their stored `bandId`; the readers map it on read.
- **Old URLs**: `route` accepts `u1400` and `1400-1800` and maps them with your level when `App` resolves the band (the route only parses; `Root` resolves with `mapLegacy`). Hotspot node ids are uci paths, so the same line exists at the new level when the tree kept it; otherwise the study app opens at the root, as it already does for a missing node.
- **Re-match**: `SUMMARY_VERSION` 4.
- **Size**: trees are about 2.6 MB raw over twelve openings (110–330 KB each) and will roughly double; each loads lazily per opening, so the cost is one larger chunk per opening visited (gzip is far smaller; recorded in the ticket). `openings.stats.json` (121 KB) roughly doubles and feeds the gallery chunk and the landing's below-the-fold chunk. The sync function imports every tree statically (`api/_lib/trees.ts`), so its bundle grows the same; far under Vercel's limits.

## Testing Decisions

- External behaviour only: what level a set of games gives, what a game is matched at, what a stored record reads as, what a page shows.
- **Vitest, pure modules** (`node` env, colocated `*.test.ts`): `src/level/convert` and `src/level/level` (rule, hysteresis, windows, ties), `src/games/match` (converted matching), `src/progress/progress` (`level` field defaults, `setLevel`, tolerant reader), `src/progress/merge` (later `setAt` wins), and in phase 2 `src/progress/migrate` and `route` (legacy ids). Catches: every rule edge. Misses: the wiring in `Root` and the screens.
- **Playwright with the fake Supabase** (`e2e/fakes/account.ts`, seeding `games` with summaries of chosen site, speed, side, rating and date): the label and level on the study app, gallery and profile, setting and Auto, reload, URL band. Catches: wiring, persistence, the account round trip. Misses: real site data.
- **Data tests** (`src/data/*.test.ts`) gate phase 2's rebuild as they gate every build today.
- Prior art: `src/account/ratings.test.ts` (games → ratings), `src/games/match.test.ts`, `src/progress/progress.test.ts` (parse defaults), `e2e/account.spec.ts` and `e2e/games.spec.ts` (seeded games).

## Dependencies

- Phase 1: the profiles feature (accounts, `games` table, visit sync) and game analysis's summaries with `speed` and `ratings` (summary version 2), both shipped. No new services.
- Phase 2: phase 1 merged; `LICHESS_API_KEY` in the worktree's `.env.local` (read only by the scripts); hours of Lichess explorer and Stockfish time.

## Risks

- **Wiping records (persistence).** A reader that rejects unknown level ids would reset a record and then save it over the account's copy. Contained: phase 1 makes the reader drop entries instead; phase 2 adds the map; tests load phase-1 records.
- **Wrong level from a bad conversion.** The fit is thin below Chess.com 800. Contained: the label shows the level and setting it is one click; the module is versioned.
- **Flip-flopping.** Contained by the hysteresis rule and by never resetting an open page when the level changes.
- **Existing players' default changes** (1400–1800 → Under 1400 in phase 1, → 1000–1200 in phase 2) for players without a rating: what they open at changes, though nothing they know is lost. Owner's call 1 in decisions.md.
- **Re-import load.** Summary versions 3 and 4 each re-read a year or 500 games per connection on the next sync, as version 2 did; Lichess's and Chess.com's limits held then.
- **The data rebuild**: narrower groups have fewer games; some openings may fail the data tests at some levels. Contained: the ticket reports and adjusts per opening.

## Verification

- Each ticket: `npm run lint && npm test && npm run build && npm run e2e`.
- Phase 2 data: the data tests, `npm run notes-todo` reporting `0/n notes missing` per opening, `npm run build-stats` complete.
- Manual (phase 1): signed in with a connected site, the study header reads your level · Auto; set 1800+, reload, check the gallery and profile; back to Auto. Signed out: Under 1400 · Auto.
- Manual (phase 2): with a phase-1 record in localStorage, open the app; mastery at your new level shows your Known moves; a `band=u1400` link opens the mapped level.

## Out of Scope

- Nudging a borderline level by your analysed accuracy after book (owner's optional item 10): not simple (accuracy isn't calibrated to rating, the analysis rows load separately, and it would fight the hysteresis). A future idea.
- Importing Chess.com daily games, or bullet.
- A bot weaker than about 1300 for the lowest levels.
- Showing your rating number, its conversion, or any explanation text on screen.
- Levels finer than the explorer's groups, or a group below 0.
- Keeping your place in the tree across a level change (a separate backlog item).
- Asking the sites for live ratings.

## Further Notes

- `ratingChips` on the Profile card keep showing each site's own number; only the level uses the converted one.
- Move keys are level-independent (`position|uci`), which is what makes phase 2's carry-over cheap: only the level-keyed parts (index, punish index, celebrations, games' level, the set level) need mapping.
- `CONTEXT.md` gains Your level, Your rating and Auto; phase 2 updates Level's list of ranges.

## Tickets

Phase 1:
- 01 Chess.com ratings on Lichess's scale, and games matched at the right level (blocked by: none)
- 02 The study app opens at your level, with the label to set it (blocked by: 01)
- 03 Your level everywhere: gallery, profile, progress, bot games (blocked by: 02)

Phase 2 (branch `feat/six-levels`, merged only after 06):
- 04 Six levels: trees, evals and gallery stats rebuilt (blocked by: 03; hours of machine time)
- 05 Notes for every new position (blocked by: 04)
- 06 Switch-over: progress carried over, old links mapped (blocked by: 04; merge needs 05)
