# Spec: One tree per opening

Status: approved design (David, 2026-11-16, in the brief); tickets 01–06 in `issues/`. Decisions: [decisions.md](decisions.md). ADRs: `docs/adr/0008-one-tree-per-opening.md` (no levels; supersedes 0006 and 0007), `docs/adr/0009-your-move-is-the-engines-best-played-move.md` (your move; supersedes 0001 and the engine veto).

## Problem Statement

The app teaches each opening as six trees, one per level, and picks your level from your rating with a hysteresis rule, a label and a menu to override it. That is six trees, six sets of notes and six sets of gallery stats to rebuild and review on every data change, a choice most players can't make well, and trees that differ mostly in how often the opponent plays each reply. Meanwhile your move is picked by popularity at the level (the most played move scoring 45%), so the tree can teach a clearly second-best move as long as it isn't a full pawn worse; and the same position can teach a different move at each level.

## Solution

One tree per opening. The opponent's replies come from Lichess games of every rating, pooled, with the same cutoffs as today. Your move at each position is the engine's best among the moves players actually choose (played in at least 5% of games); when another of them is within 0.2 pawns of the best, the more popular one is taught. There are no levels anywhere: no label, menu, Auto, picker or `band=` link; progress, mastery, readiness, the gallery, Practice and the analysis of your games are per opening. Your progress carries over: a move you know stays Known wherever the tree still teaches it, and every opening you practised at any level counts as started, its mastery and readiness computed on the new tree at once. The bot plays at your rating (about 1100 without one), never below the engine's floor of about 1300.

Getting there: the auto-level feature (`8fc2853..4c53035`, 45 commits) is reverted in one commit, keeping three of its pieces (the tolerant progress reader, the Chess.com→Lichess conversion, the Stockfish retry); then the new your-move rule and builder, the app on one tree, bots at your rating, the data rebuild and the notes.

## User Stories

**One tree**
1. As a player, I want one tree per opening, so that I never have to choose or understand a level.
2. As a player, I want the opponent's replies to be the moves real players commonly make, across all ratings, so that the tree covers what I'll meet.
3. As a player, I want my move at each position to be the strongest of the moves players actually play, so that I don't learn a second-best move just because it's popular.
4. As a player, I want the popular move taught when two moves are practically equal (within 0.2 pawns), so that I learn the line whose answers I'll actually face.
5. As a player, I want my move never to be one nobody plays, so that the tree doesn't stop right after it.
6. As a player, I want the opponent's common mistakes and their punishes still in the tree, so that Punish mode keeps working.
7. As a player, I want every position's note to explain the move, so that the why-note never goes blank.

**No levels anywhere**
8. As a player, I want no level label or menu on the study app, the gallery, the profile or the progress page, so that the screens are simpler.
9. As a player opening an old link with `band=…`, I want it to open the same opening (and the same line, when the tree still has it), so that shared links and hotspot links keep working.
10. As a player, I want the gallery's stats, stage and "Ready N" to be the opening's, so that the gallery describes the one tree.
11. As a player, I want the progress page to show one row per opening I practise, so that my numbers read at a glance.
12. As a player, I want Practice to pick lines from my progress in the one tree, so that what I drill is what Explore shows.
13. As a visitor, I want the landing's demo tree and numbers to be the Italian's one tree, so that what I see is what I'll study.

**Progress carried over**
14. As a player who practised at any level, I want every move I know to stay Known wherever the same move is still taught, so that I lose nothing.
15. As a player who practised at any level, I want that opening to count as started, with mastery and readiness on the new tree straight away, so that I don't see "Not started" for an opening I practised.
16. As a player whose opening was already all Known, I want no fresh "every move Known" toast for it if it is still all Known, so that celebrations stay meaningful.
17. As a player whose saved progress came from the three-level app, the six-level app or anything in between, on this device or my account, I want it to load, so that no app version can wipe it.
18. As a signed-in player, I want my record on other devices to merge with this one as before, so that progress follows me.
19. As a signed-in player, I want my games re-matched against the one trees on the next sync, so that Book and hotspots use them.

**Bots at your rating**
20. As a player with Lichess games, I want the bot to play at my Lichess rating in the speed I play most, so that the bot is my strength.
21. As a Chess.com-only player, I want my Chess.com rating converted to Lichess's scale for the bot, so that its strength matches mine.
22. As a player with no rating, I want the bot at about 1100 (its floor, about 1300, in practice), so that it isn't too strong for a newcomer.
23. As a player, I want the bot never weaker than the engine can play, so that it still plays real chess.

## Acceptance Criteria

- `npm test` covers the your-move rule with fixture explorer positions and fake evals: the best candidate wins; a candidate within 20 cp of the best that has more games wins; exactly 20 cp counts as within; a 21 cp gap doesn't; ties anchor at the best (no chaining); candidates under 5% share are never taught; where the line continues, candidates with at least `minGames` games come first; a position with no candidate at 5% teaches its most played move; missing or non-finite evals never win; mate and game-over scores rank correctly; without an evaluator the most played candidate is taught.
- The builder builds one tree per opening from the pooled rating groups (0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500); the tree file has `bands` with one entry, `bandId: 'all'`.
- After ticket 01: `npm run lint && npm test && npm run build && npm run e2e` pass on the three-level app; `src/level/convert.ts`, the Stockfish retry and their tests are present; a stored record with six-level ids, a `legacy` hold and a `level` field loads (unit test), its index folded onto the three old levels, nothing rejected.
- After ticket 03: no level UI anywhere (e2e: no level chip on the study app, gallery, profile, progress page); `#/learn/italian?node=…&band=1800plus` opens that node; a seeded record of each era (three-level, six-level with `legacy` and `level`) loads with no move lost, its openings started, mastery on the one tree counting the Known moves (unit test on the pure reader and rebuild; one e2e seeding a six-level record); `SUMMARY_VERSION` is 6.
- After ticket 04: a seeded Lichess rapid 1650 player's bot game plays at about 1650 (UCI_Elo 1650) and is summarised at 1650; Chess.com rapid 1100 plays at about 1500 (0.74·1100 + 690 = 1504 → 1500); no rating plays at Skill 0 ("about 1300").
- After ticket 05: every opening's tree, evals and stats are rebuilt as one tree; `npm test` is green except the notes coverage tests; the data tests pass with the new taught moves (drift guard re-pinned and reviewed).
- After ticket 06: `npm run notes-todo` reports `0/n notes missing` for every opening; the whole suite is green.
- Nowhere in `src/` outside `src/openings.ts` and the tree accessor does `band`, `level` or a level id appear (tests and fixtures aside).

## Implementation Decisions

### Ticket 01: the revert, keeping three pieces

- One commit on `feat/one-tree` reverting `8fc2853..4c53035`. The range holds four merge commits, so a range `git revert` is awkward; instead restore the tree to `8fc2853` for code and data (`git restore --source=8fc2853 --staged --worktree` over `src`, `scripts`, `api`, `e2e`; this also deletes files the range added, such as `src/level/`, `src/progress/migrate.ts`, `e2e/level*.spec.ts`), leaving `docs/`, `.scratch/`, `CONTEXT.md` and `CLAUDE.md` as they are (the auto-level spec and ADRs stay as history; the docs for this feature are already written). Nothing outside those paths changed in the range.
- Then restore from `4c53035`: `src/level/convert.ts` and its test (they depend only on `GameSpeed`, present at `8fc2853`), `scripts/stockfish.ts`, `scripts/stockfish.test.ts` and `scripts/__fixtures__/flaky-engine.mjs` (the retry, commits 9160218 and b56388a).
- Then re-add the tolerant reader by hand in the progress module (adapted from `4c53035`'s `knownIndex`, `knownMastered` and its game handling), for the three-level app: a level id the app doesn't know never rejects the record. A six-level id folds onto the three-level id containing it (`u1000`, `1000-1200`, `1200-1400` → `u1400`; `1400-1600`, `1600-1800` → `1400-1800`; `1800plus` as is), both in the index and punish index (keys unioned) and in a game's level; a `legacy` hold's entries (at `u1400` / `1400-1800`, valid ids again) fold back into the index; the `level` field is ignored; any other unknown id is dropped (entry or celebration) and a game at one is skipped. The same fold applies to the account's game rows (`loadAccountGames`). So even if this commit were deployed alone, a record from production would keep every opening it names.
- `SUMMARY_VERSION` goes to 5 (production has stored 4; the comparison is `<`), so a deployed ticket 01 would re-match at its own levels.
- Done when the full check is green.

### The your-move rule (ticket 02; ADR 0009)

- A pure function in the tree builder module, replacing `pickLearnerMove` and the veto in `chooseLearnerMove`: given the explorer position (pooled), the side, the params, whether the line continues after this move, and the candidates' scores, it returns the move to teach.
- **Candidates**: the moves played in at least `minLearnerShare` (0.05) of the position's games. Where the line continues (the child's path share is at least `minPathShare` and its depth under `maxDepth`; always at the root), the candidates with at least `minGames` games are used when there are any, so the line has games to grow from; else all the 5% moves. No move at 5%: the most played move alone.
- **Scores**: Stockfish depth 20 on each candidate's resulting position, from your side, by the existing `povScore` (a mate ranks above every cp score and a faster mate higher; a checkmate or draw result by its value). A missing or non-finite score never wins.
- **Pick**: the best score; the candidates scoring within `pickMargin` (20 cp, inclusive) of it form the near set, anchored at the best (no chaining); the most played of the near set is taught; equal games go to explorer order. All scores missing: the most played candidate.
- Without an evaluator, every score is equal, so the most played candidate is taught (keeps fixture tests simple; `build-tree` always passes one).
- Params: `minLearnerScore`, `maxLearnerLoss` and `minCandidateShare` are removed; `pickMargin` is added; `minLearnerShare` stays (now "a candidate must be played this often"). The builder logs `[pick] <line>: <most played> → <taught>` when they differ, in place of `[veto]`.
- **Budget**: one `evaluateMany` per your-move position, as today; the 5% candidates are a subset of the veto's 2% candidates, so the engine evaluates no more positions per decision than before.
- **One pooled tree**: `buildOpeningTree` takes one rating pool (`TREE_RATINGS` in the openings module: the nine groups) instead of `BANDS` and returns `bands` with exactly one entry `{ bandId: 'all', label: 'All ratings', ratings: TREE_RATINGS }`. Mistakes are found as today, from the same pooled positions with the same params. (Changed by ticket 07: the mistakes come from the games under 1400, ADR 0008 addendum.) Explorer speeds unchanged (blitz, rapid, classical); `TREE_PARAMS` otherwise unchanged (`minPathShare` 0.05, Black's 0.02).
- `scripts/build-tree.ts` builds with the pool; `scripts/build-stats.ts` writes one stats entry per opening, keyed `all`, from pooled start and root positions; `notes-todo`, `audit-moves` and `build-evals` read the tree's single entry. Ticket 02 changes the scripts but runs no data build.

### The tree format

- The tree file keeps `bands` with one entry (`bandId: 'all'`), and the stats file keeps `openings[id]` with one key (`all`). Both are read through one accessor each in the tree types / stats module (the opening's tree, the opening's stats); nothing else in `src/` touches `bands` or the key. Until ticket 05 lands the data, the accessors fall back to the three-level data's `1400-1800` entry (the old default, whose Italian fits the landing layout); ticket 05 deletes the fallback.
- The node graph type (`BandTree`) stays as the type of the one tree; functions that took a tree and a band take the tree alone.
- `BANDS`, `BandId`, `DEFAULT_BAND`, `BandConfig` and the band menu are deleted from the app (ticket 03).

### The app on one tree (ticket 03)

- **Study app** (`App`, Explore, Practice): no band state, no band menu chip; `startDrill(tree, leafId)`; `pickLine` reads the opening's progress. The side chip stays.
- **Route**: `learn` routes carry `openingId`, `node`, `mode`; a `band=` parameter is parsed and ignored (any value); `learnHash(openingId, at?: { node }, mode?)`. A node missing from the tree opens at the root, as today.
- **Gallery**: no switcher; stats, stage and "Ready N" are the opening's.
- **Landing**: the Italian's one tree and stats (the demo band is gone). The §01 layout test pins whatever the one tree's root branches are; if the pooled Italian has a branch count the layout can't fit, ticket 05 fixes the layout (not the data).
- **Progress page**: one row per practised opening (mastery bar, due count, Practise link to `#/learn/<id>?mode=practice`), by side as today.
- **Readiness**: per opening: the opening's taught-move mastery, punish mastery, and out-of-book accuracy over the last five bot games of that opening (any rating).
- **Analysis and matching** (`matchGame`, browser and server): each game is matched against the opening's one tree; no rating is read and no level is stored. Hotspot links carry the node only. The analysis page's opening filters are unchanged. `SUMMARY_VERSION` 6, so each connection's next sync re-reads its first-sync window and overwrites the summaries.
- **Bot games** (until ticket 04): strength from the default rating, 1100, so Skill 0, "about 1300"; summarised with the bot's rating 1300.

### Progress carried over (ticket 03)

- The record stays version 1. Move memories need nothing: keys are `position|uci`, so a move Known anywhere stays Known wherever the tree still teaches it; a taught move that changed starts New (the old move's memory stays in the record, unused).
- New fields, defaulted: `openingIndex` (per opening id: the keys of your moves and of your punishes in the opening's tree, written when Practice starts and by the rebuild), `celebrated.openings` (the openings already celebrated as all Known), and `rebuild` (opening ids whose index must be rebuilt from the tree; absent when empty).
- **Reader** (`parseProgress`): accepts a record of any era, and never rejects one over a level id. The old level-keyed `index` and `punishIndex` (any ids: three-level, six-level, unknown), a `legacy` hold's index and punish index, and the old `celebrated.mastered` contribute only their opening ids, unioned into `rebuild`; damaged old fields are ignored, not fatal. The `level` and `legacy` fields are dropped. A game's level field is ignored whatever it holds (no game is skipped for it). Only a damaged move map, an unknown version or unparseable JSON still start fresh, as today.
- **Rebuild pass** (in `Root`, through `change`, with no toasts): when `rebuild` is non-empty, once the record is final for this load (signed in: after the account's record has merged; signed out: at once), for each id that is an available opening it loads the tree, writes `openingIndex` from it (your move keys and punish keys), adds the opening to `celebrated.openings` when it is already all Known, and removes the id from `rebuild`; an unknown id is just removed. A failed tree load leaves the id for the next load.
- **Writer** (`serializeProgress`), for an older app still open in another tab: writes `index: {}`, `punishIndex: {}` and `celebrated.mastered: {}`, and each game with `bandId: 'all'`, so the six-level reader drops those parts instead of rejecting the record. To be removed in a later cleanup.
- **Merge** (`mergeProgress`): `openingIndex` unioned per opening (keys deduplicated), `rebuild` and `celebrated.openings` unioned; the rest as today.
- **Account game rows** keep their stored `bandId`; readers ignore it.

### Bots at your rating (ticket 04)

- A pure `yourRating(games, now)` beside the conversion, which moves from `src/level/` to `src/rating/` ("level" is a retired word): eligible games are Lichess or Chess.com (never bot) in blitz, rapid or classical with your own rating; Lichess when you have any eligible Lichess game, else Chess.com; the speed with the most games in the last 90 days (a tie to the newest game's speed; none in 90 days: over all your games); that speed's newest game's rating, converted to Lichess's scale. None: null. No hysteresis (it was for levels). The logic can be lifted from `4c53035`'s `src/level/level.ts` (its site and speed choice).
- Your games: signed in, the account's games, loaded once per sign-in and after a visit sync that changed something (as `4c53035`'s `src/account/accountGames.ts` did; restore it from there); signed out, the record's imported games.
- The bot's rating: your rating rounded to the nearest 50, or 1100 without one. `strengthFor(rating)`: under 1320 (the lite engine's UCI_Elo floor), Skill 0, "about 1300"; else UCI_Elo at that rating (capped at 3190), "about {rating}". The strength is fixed when the game starts. The bot game is summarised with the bot's rating (1300 for Skill 0).

### Data (ticket 05) and notes (ticket 06)

- `npm run build-tree` (all openings), `build-evals`, `notes-todo`, `build-stats`, with `LICHESS_API_KEY` read by the scripts from the worktree's `.env.local` (never printed). Before the build, seed the engine's eval cache (`scripts/.cache/evals-d20.json`) with the evals in `4c53035`'s twelve evals files as well as the committed ones; evals are keyed by position, so they apply.
- **Estimate**: the explorer cache key includes the rating groups, so every pooled call is a network call. One tree per opening is about one level's worth of positions (the six-level build made about 7,800 calls for six levels, ≈ 1,300 a level), perhaps more since `minGames` rarely binds on pooled counts: about 1,300–2,000 calls at about 3.1 s ≈ 1.1–1.7 h. Stockfish: about 1,000 your-move positions with 2–4 candidates and up to 1,000 mistake analyses, much of it cached after seeding: 10–40 min inside the build. `build-evals` minutes; `build-stats` about 25 calls. About 2–2.5 h in all; budget 4 h for an engine hang.
- The data tests are reworked to the one tree; pinned taught moves (the drift guard) are re-pinned, each change checked against the engine's pick in the build log.
- The ticket records: each opening's node count and root replies, how many taught moves changed against the old `1400-1800` tree, the file sizes, and anything thin.
- **Notes**: evals and notes are keyed by position and move, so notes for moves still shown carry over. Ticket 06 first harvests missing keys from `4c53035`'s notes files (the six-level trees covered many more positions: 1,106 notes were written for them), same opening's file first; then writes the rest from `notes-todo`'s JSONL in the house style (one sentence, the existing give-away rules); then prunes notes for moves no longer shown (the data test forbids extra keys). Parallel by opening; reviewed with `notes-todo -- --all`. Mistake and punish notes stay optional.

## Testing Decisions

- External behaviour only: what move a position teaches, what a stored record reads as, what a page shows, what strength a bot plays at.
- **Vitest, pure modules** (`node` env, colocated `*.test.ts`): the your-move rule and the builder (`src/tree/build.test.ts`, with the existing fixture explorer client and a fake evaluator mapping FEN → Evaluation); the progress reader, the rebuild step and the merge (`src/progress/progress.test.ts`, `merge.test.ts`, with records of each era as fixtures); readiness and the Practice picker per opening; the route (`band=` ignored); `matchGame`; `yourRating` and `strengthFor`; the conversion (kept tests). Catches: every rule edge. Misses: the wiring in `Root` and the screens.
- **Playwright with the fake Supabase** (`e2e/fakes/account.ts`, seeding the record and `games`): no level UI on any screen; an old `band=` link; a seeded six-level record shows its openings started with mastery; the bot's strength label for seeded ratings. Catches: wiring, persistence, the account round trip. Misses: real site data.
- **Data tests** (`src/data/*.test.ts`) gate the rebuild, as today.
- Prior art: `src/tree/build.test.ts` (fake evaluator, the veto tests to be replaced), `src/progress/progress.test.ts` (parse defaults), `4c53035`'s `src/progress/migrate.test.ts` and `src/level/level.test.ts` (era fixtures and rating choice), `e2e/account.spec.ts`, `e2e/games.spec.ts`, `4c53035`'s `e2e/level-migration.spec.ts` (a seeded old record).

## Dependencies

- None new. Ticket 05 needs `LICHESS_API_KEY` in the worktree's `.env.local` (read only by the scripts) and hours of explorer time.
- The branch merges to master only after tickets 04 and 06 (like `feat/six-levels`).

## Risks

- **Wiping records (persistence).** Records of three eras exist locally and on the account. Contained: every reader from ticket 01 on folds or ignores level ids instead of rejecting; the one-tree writer keeps the old fields present and empty so an older app in another tab doesn't reject it; tests load each era.
- **Losing "started" openings.** An index dropped by an interim reader would leave an opening "Not started" though its moves are Known. Contained: ticket 01 folds instead of dropping, and the rebuild reads every opening id any old field names.
- **Taught moves change.** Where the engine's pick differs from the old popular pick, your Known move there is no longer taught and the new one starts New. Inherent in the decision; the data ticket counts the changes.
- **The pool leans to mid ratings.** Most explorer games are 1400–2000, so a newcomer meets lower-rated replies more often than the tree's shares say. The mistakes come from the same pooled data with the same 2% share floor, so the common low-rated errors are there; an error frequent only at low ratings may be diluted below 2% and dropped. Accepted (owner); named for a later look. Addressed by ticket 07: the mistakes come from the games under 1400.
- **The rebuild pass downloads trees.** Once per opening named in an old record (lazy chunks, a few hundred KB each), on the first load after the switch.
- **Stockfish hangs** during the build: the kept retry restarts a hung search on a fresh engine.
- **Re-import load.** Summary version 6 re-reads a year or 500 games per connection on the next sync, as versions 2–4 did.

## Verification

- Each ticket: `npm run lint && npm test && npm run build && npm run e2e` (ticket 05: all but the notes coverage tests).
- Data: the data tests; `npm run notes-todo` reporting `0/n notes missing` per opening; `npm run build-stats` complete.
- Manual: with a six-level record in localStorage, open `#/progress`: each practised opening is started and its mastery counts your Known moves; the study app, gallery and profile show no level; `#/learn/italian?band=u1400` opens the Italian; Play on at the end of a line shows "about 1300" with no rating.

## Out of Scope

- Weighting the pool toward low ratings, or a separate low-rated mistakes pass.
- A bot weaker than about 1300.
- Flattening the tree file (no `bands` array), or removing the writer's compatibility fields (a later cleanup).
- Showing your rating or the bot's derivation on screen beyond the existing "about N" label.
- Keeping memories of moves no longer taught tidy (they stay in the record, unused).

## Further Notes

- `CLAUDE.md` is updated by tickets 03 and 05 (levels, `band` route param, `BandMenu`, the data scripts' description).
- `docs/BACKLOG.md` items about levels (band switch keeps your place, relabel the level dropdown, the < 2 replies check per level) become moot or per tree; ticket 03 edits them.
- Prior work: the auto-level spec and ADRs 0006–0007 stay as history.

## Tickets

- [01](issues/01-revert-auto-level.md) Revert auto-level, keeping the tolerant reader, the conversion and the Stockfish retry (blocked by: none)
- [02](issues/02-your-move-rule-and-pooled-builder.md) Your move is the engine's best played move; one pooled tree per opening in the builder (blocked by: 01)
- [03](issues/03-app-on-one-tree.md) The app on one tree: no levels, progress carried over (blocked by: 01)
- [04](issues/04-bots-at-your-rating.md) Bots at your rating (blocked by: 03)
- [05](issues/05-data-one-pooled-tree.md) Data: every opening rebuilt as one pooled tree (blocked by: 02, 03; the build itself can start once 02 lands)
- [06](issues/06-notes-for-the-one-tree.md) Notes for the one tree (blocked by: 05; parallel by opening)
