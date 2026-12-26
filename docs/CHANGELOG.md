# Changelog

What changed in chesster (e4pawn until 2026-11-19) and why, newest first. The vision map's History tab (`docs/vision.html`) draws this file; `/flow` adds an entry when work lands. Each entry: a `## YYYY-MM-DD — Title` heading, then `Branch:`, `Merge:` or `Commits:`, `Touches:` and `Sources:` lines, a blank line and the text.

## 2026-12-14 — UI/UX pass: one calm look, a board that feels alive, layouts that hold
Branch: feat/ui-ux
Commits: 059309d..66ed110
Touches: src/App.css, src/components, src/practice, src/sound, src/prefs, src/pwa, src/gallery, src/landing, src/account, src/progress, src/game, src/data, src/keys.ts, src/Root.tsx, src/App.tsx, src/main.tsx, index.html, public, vite.config.ts, scripts, e2e, docs/adr
Sources: doc:.scratch/ui-ux/spec.md, doc:.scratch/ui-ux/decisions.md, doc:docs/adr/0015-the-line-result-sits-in-the-foot.md, doc:docs/adr/0016-board-sound.md, doc:docs/adr/0017-the-phone-practice-header.md, doc:docs/adr/0018-dark-theme-follows-the-system.md, doc:docs/adr/0019-model-games.md

Every page now looks like Practice (tickets 01–25 and 29; the owner left 27 and 28 for later, 26 and 30 are still to build). One type scale, spacing, radius and shadow tokens, one chip, one segmented control and one overlay, and a small king of your colour in place of the box that read as a checkbox; then each page traded its boxes for lines, spacing and type: Explore's replies and note, the landing (its openings strip now switches between White and Black), the gallery's stats, Progress (one centred column of ruled rows under a summary band), My Games (open sections under hairlines, one tinted band for your costliest habit, rows on a phone) and Profile (the player card is the one object). Layouts hold from a phone to a wide screen: Explore's board is at least 430px on a 1366×650 laptop, its tree a drawer on a tablet and the page one column on a phone; the landing, the gallery and the bot game fit a phone; between 721 and 1099px the header takes a second row instead of overlapping; every tab has a title. In Practice the line's result sits in the foot beside Review · Play on · Next, calm after one slip, and is still there after a bot game; a worse but playable move reads "a little worse"; This line stays empty until your first move; a punish says "Punish it"; a session's end has one action that Enter presses, "Next: {opening} · N due" when another opening is waiting. The bot game moved onto Practice's shell. The board shows where a picked piece can go, glows under a king in check, comes in four colours, knocks when a piece lands (synthesised; off in the gear or with M), takes rings and arrows from the right mouse button, and takes a move typed after "/". One gear in the study header holds Sound and Board; the opening's name switches openings; "?" lists the screen's keys (H hint, S skip, F flip, M sound); Explore flips the board and opens a position on Lichess. Masters replays up to three master games per opening for you to guess your side's moves, recording nothing. A returning learner meets "Review · N due" on the landing and on Progress; a newcomer's "Start learning" asks the side, then the opening, then starts Practice. On a phone Practice has a short header, a sheet for the session and its buttons at the bottom. The landing no longer downloads the study app, React Flow or Supabase, and each page loads behind its own shape; the app installs, Practice works offline once an opening has been opened, and it turns dark when the system does. A screen reader hears the opponent's move; a Credits page names the pieces, fonts, engine, sounds and data; a paused account service says "Accounts are offline right now". Every screen passes axe in light and dark, and fourteen screens have asserted visual baselines.

## 2026-11-20 — Practice: one chapter at a time
Branch: feat/practice-chapters
Touches: src/practice, src/progress, src/components, src/App.tsx, src/Root.tsx, src/App.css, e2e, docs/adr
Sources: doc:docs/adr/0012-learn-one-chapter-at-a-time.md, doc:.scratch/practice-chapters/decisions.md

Practice now teaches an opening one branch at a time. The chapters are the opponent's first replies after the trunk, most played first: the Italian's Two Knights Defense (3…Nf6), Classical Variation (3…Bc5), Anti-Fried Liver Defense (3…h6) and Paris Defense (3…d6). New lines come only from the current chapter, the first one not learned (none of its moves New) unless you pick another; due lines still come first, from any chapter, but grouped, so a session finishes one chapter's reviews before the next's. The header shows the chapter and its lines learned ("Two Knights Defense 0 of 13"); it opens a list of every chapter with its progress and due moves, and a pick starts a new plan at once and is saved per opening in the progress record (an optional field, still version 1). A picked chapter with nothing New left stops with "All caught up in {chapter}" and Next chapter. Punish is unchanged.

## 2026-11-20 — Practice: the fork on the board, idea cues and a calm shell
Branch: feat/practice-fork
Commits: b04af2e..9de7fa6
Touches: src/practice, src/components, src/App.tsx, src/App.css, src/data, scripts, e2e, docs/adr
Sources: doc:docs/adr/0011-a-session-reviews-each-move-once.md, doc:.scratch/practice-fork/spec.md, doc:.scratch/practice-fork/decisions.md

Practice now tells you which line you are on (tickets 01–08, prototype variant D). A session is planned up front, at most 8 lines, shown as dots and as a list of real line names ("Fried Liver Attack · 7…Ke6"). Each of your moves is reviewed once per session: a move played clean plays itself afterwards, so a later line opens with a fast replay and stops at the fork, where the reply the earlier line had shows faded and struck through beside the new one ("Now · 4…d5"), from either side of the board. A New move shows a two-to-six-word idea cue before you play (949 cues, each machine-checked against the board), and Hint is a ladder: the idea, the piece, the move. The panel of status text and counters is gone: This line fills in at the left, today's goal ring and the session's lines sit at the right, one quiet line and two text buttons under the board, and a phone keeps only the header, the dots, the board and the foot. The status is still announced to screen readers. The daily goal is harder than before, since a line is now worth about half the reviews (an owner's call in the decisions).

## 2026-11-19 — Fast sync: small conditional steps, one store, games as they arrive
Branch: feat/fast-sync
Commits: 8c2b67d..8003ce6
Touches: api/_lib/sync.ts, src/games, src/account, src/analysis, src/components, supabase/migrations, scripts, docs/adr
Sources: doc:docs/adr/0010-sync-in-small-conditional-steps.md, doc:.scratch/fast-sync/spec.md, doc:.scratch/fast-sync/decisions.md

Syncing your games costs what is new, and the page stays still while it happens (tickets 01–08). The server checks which games it already has before parsing, replays each game once and indexes each tree once. Root reads the account's connections, games and analysis rows once into one store that every page uses; a sync's answer carries the game rows it wrote and the store merges them, so no read follows a sync. The analysis queue starts as soon as the games are read and takes new games on without starting over. Chess.com months are asked with their ETags, so a sync with nothing new is the archives list and one 304. A site is stale after 2 minutes (was 15); the throttle is 10 seconds per site and never shows; a failed site waits 3 seconds, doubling up to 2 minutes, timed by the new `connections.last_attempt_at` (migration 0005, to apply before use). When matching changes (`SUMMARY_VERSION`), stored games are re-matched from their stored moves with no site calls; the site is read again only for games stored without moves or when `WINDOW_VERSION` is bumped. A first sync runs in small calls, one Chess.com month or 100 Lichess games each, newest first: the newest games show and are analysed while the rest comes, the Refresh button and the Profile tile read "Syncing · Oct 2026", and a closed tab carries on at the next visit. The longest call of a 13-month first sync went from 14 site requests to 2.

## 2026-11-19 — Failures no longer pass as success: sync, game analysis, bot scores
Branch: fix/silent-errors
Commits: a9948c3..eba8aa0
Touches: api/_lib/sync.ts, src/account/analysisQueue.ts, src/components, src/game, scripts, docs/adr
Sources: doc:docs/adr/0004-sync-on-visit.md, doc:docs/adr/0005-game-analysis-in-the-browser.md

Three errors that were swallowed now show. A site whose sync failed keeps its cursor and last sync time and gets `last_error` (it used to be stamped as synced); when a site's sync state can't be written, the other sites still sync and `/api/sync` answers 500, which Games and Profile already show with Retry. The analysis queue no longer stops without a sign: a failed read or an unexpected error is logged to the console and My Games says "Analysis failed · N of M" with a Retry. In bot games a move the engine gave no eval for is left out of the score instead of counting as 0 cp, and a game with no scored move saves no out-of-book loss, so readiness skips it. Two tidy-ups: ADR 0004's opening no longer describes the removed daily cron as current, and the data scripts share one `ENGINE_DEPTH` (`scripts/stockfish.ts`).

## 2026-11-19 — Explore no longer shows the mistakes chip
Branch: feat/remove-mistakes-chip
Touches: src/components, src/App.css, e2e
Sources: doc:CLAUDE.md

The owner's call: the "?" chip that ended Explore's reply row and its End of line row is gone, with the mistakes list, its back chip and the mistake-and-punish replay on the Explore board. The mistakes stay in the trees, and Practice's Punish mode drills them as before.

## 2026-11-19 — e4pawn is renamed chesster
Branch: chore/rename-chesster
Touches: index.html, src/components, src/landing, src/account, api/_lib
Sources: doc:CLAUDE.md

The brand everywhere it shows (the header wordmark, the landing footer, the title), the disconnect copy, the Chess.com User-Agent and the analysis queue's Web Lock (`chesster-analysis`). The storage keys keep the `chess-tree:` prefix, and the Supabase project and the old `e4pawn-sync` cron job keep their names.

## 2026-11-17 — A leaf's mistakes in Explore, and punish notes for every opening
Branch: feat/leaf-mistakes-chip
Commits: d1c7f19..2300e90
Touches: src/components, src/data
Sources: doc:docs/adr/0008-one-tree-per-opening.md, doc:.scratch/one-tree/decisions.md

Explore's End of line row now ends with the "?" chip too, since about three quarters of the mistakes sit at leaves after your move. Every opening got hand-written notes for its mistakes and punishes (`kind: punish` in `npm run notes-todo`).

## 2026-11-17 — The opponent's mistakes come from the games under 1400
Branch: feat/one-tree
Commits: 5ee49d5..f6b8455
Touches: src/tree/build.ts, src/openings.ts, scripts/build-mistakes.ts, src/data
Sources: doc:docs/adr/0008-one-tree-per-opening.md#addendum-david-2026-11-17-mistakes-from-the-games-under-1400, doc:.scratch/one-tree/issues/07-low-rated-mistakes.md

Pooling all ratings diluted the low-rated errors below the 2% floor (15 of 109 mistakes survived), so `MISTAKE_RATINGS` (groups 0, 1000, 1200) now supplies the mistakes at every position with the opponent to move, leaves included; `npm run build-mistakes` recomputes them over the committed trees.

## 2026-11-17 — Notes for the one tree
Branch: feat/one-tree
Commits: acc72e2..c7d8770
Touches: src/data
Sources: doc:.scratch/one-tree/issues/06-notes-for-the-one-tree.md

Notes for the moves the pooled trees teach that had none, one commit per opening.

## 2026-11-16 — One tree per opening, and your move is the engine's best played move
Branch: feat/one-tree
Commits: 2d3eae1..6471807
Touches: src/tree, src/openings.ts, src/App.tsx, src/Root.tsx, src/progress, src/rating, src/game, src/data, scripts
Sources: doc:.scratch/one-tree/spec.md, doc:docs/adr/0008-one-tree-per-opening.md, doc:docs/adr/0009-your-move-is-the-engines-best-played-move.md

Levels are gone. Ticket 01 reverted the auto-level work in one commit, keeping the tolerant progress reader, the Chess.com→Lichess conversion and the Stockfish retry. Each opening now has one tree pooling every rating group; your move is the engine's best among the moves played in at least 5% of games, the most played winning a 20 cp tie (replacing ADR 0001 and the engine veto). The app reads the tree through `oneTree`, progress is per opening and carried over from older records, and the bot plays at your rating.

## 2026-11-12 — Six levels (reverted on 2026-11-16)
Branch: feat/six-levels
Commits: 26a31be..4c53035
Touches: src/openings.ts, src/data, src/progress, scripts
Sources: doc:docs/adr/0007-six-levels.md, doc:.scratch/auto-level/spec.md

The three levels became six Lichess rating groups (Under 1000 to 1800+), with every tree, eval and note rebuilt six times and old level ids mapped onto new ones. Superseded by ADR 0008 four days later: six trees and a picker most players can't answer, for trees that differ mostly in the opponent's frequencies.

## 2026-11-11 — Your level from your rating (reverted on 2026-11-16)
Branch: master
Commits: ae3dafb..083b717
Touches: src/level, src/games, src/App.tsx, src/gallery
Sources: doc:docs/adr/0006-your-level-from-your-rating.md, doc:.scratch/auto-level/spec.md

The app picked your level from your stored games' rating with a hysteresis rule, converting Chess.com ratings to Lichess's scale. Reverted with the six levels; the conversion survives as `src/rating/convert.ts` for the bot's rating.

## 2026-11-11 — The daily sync backstop is removed
Branch: master
Commits: a27ac46..a27ac46
Touches: api, vercel.json
Sources: doc:docs/adr/0004-sync-on-visit.md#2026-11-11-the-daily-backstop-is-removed

Visits, tab returns, Refresh and connecting a site are now the only things that sync; the daily Vercel cron and its secret are gone.

## 2026-11-10 — Games analysed in a pool of workers; My Games
Branch: feat/analysis-speed
Commits: 1bf4f82..6b4da2f
Touches: src/analysis/pool.ts, src/analysis/positionCache.ts, src/account/analysisQueue.ts, src/components
Sources: doc:docs/adr/0005-game-analysis-in-the-browser.md

After 255 games proved slow, analysis runs in a pool of workers (cores minus one, at most four) with positions shared across games searched once a session, shows its progress, and the Games page became My Games.

## 2026-11-10 — Your games analysed in the browser
Branch: feat/game-analysis
Commits: c433a3f..1494413
Touches: src/analysis, src/account/analysisQueue.ts, src/account/analysis.ts, src/components, supabase/migrations
Sources: doc:.scratch/game-analysis/spec.md, doc:docs/adr/0005-game-analysis-in-the-browser.md

Every synced game is analysed by Stockfish lite at a fixed node limit and written to `game_analysis`; stages follow Lichess's Divider and the grades and accuracy port Lichess's formulas. The Games page became stage-first: filters, the headline, the stage strip, Book & after book, Middlegame and Endgame, the games list and one game.

## 2026-11-10 — Games sync when you visit
Branch: feat/sync-on-visit
Commits: 3e16355..6e2f9b5
Touches: src/account/visitSync.ts, src/games/sync.ts, supabase/cron.sql
Sources: doc:docs/adr/0004-sync-on-visit.md

The hourly `pg_cron` job gave way to one background sync on a visit or a return to a stale tab, when a site is over 15 minutes old.

## 2026-11-09 — The Profile hub and one site header
Branch: master
Commits: ca43a8f..5b44f42
Touches: src/components, api/_lib/sync.ts
Sources: doc:.scratch/profiles/spec.md

One header on every page, the Profile page as the account hub, and the sync paging its reads past the row cap.

## 2026-10-10 — Chess Tree is renamed e4pawn
Branch: master
Commits: a6ecdc8..a6ecdc8
Touches: index.html, src/components
Sources: doc:CLAUDE.md

The storage keys keep the old `chess-tree:` prefix so nobody loses progress.

## 2026-10-09 — Accounts, connected sites and server sync
Branch: master
Commits: e21c9e6..edcf7a6
Touches: src/account, api, supabase, src/games, vercel.json
Sources: doc:.scratch/profiles/spec.md, doc:docs/decisions.md#2026-10-09--accounts-on-supabase-the-api-as-vercel-functions-games-synced-by-the-server

Supabase accounts hold the merged progress record and your games; Lichess connects by OAuth PKCE and Chess.com by username; Vercel functions sync the games.

## 2026-10-09 — audit-moves
Branch: master
Commits: 3d287f8..3d287f8
Touches: scripts/audit-moves.ts
Sources: doc:.scratch/audit/taught-moves.md

The engine's best move against every taught move, written to `.scratch/audit/taught-moves.md`.

## 2026-10-07 — Gamification: slips teach, your games, deviation drills, bots, readiness
Branch: master
Commits: 6ea949d..728b2f0
Touches: src/practice, src/game, src/games, src/progress/readiness.ts, src/tree/build.ts
Sources: doc:.scratch/gamification/spec.md, doc:docs/decisions.md

The slip card, Lichess and Chess.com imports with the Your games report, mistakes in every tree with Punish mode, bot games against Stockfish lite in a worker, readiness and full days.

## 2026-10-06 — Branch picker
Branch: master
Commits: d06ca3f..5fdc9c1
Touches: src/components, src/treeFocus.ts
Sources: doc:.scratch/branch-picker/spec.md

The replies at your position on the board, and the tree focusing on your line.

## 2026-10-05 — Progress: your moves remembered
Branch: master
Commits: fa04aa1..138419f
Touches: src/progress, src/practice/session.ts, src/Root.tsx
Sources: doc:.scratch/progress/spec.md, doc:docs/adr/0003-practice-driven-by-progress.md

New, Learning and Known on a spaced schedule, Practice serving due moves first with a New allowance, the daily goal and streak, mastery everywhere.

## 2026-10-05 — Black's own openings
Branch: master
Commits: b660b9c..8e25269
Touches: src/openings.ts, src/data
Sources: doc:.scratch/black-openings/spec.md, doc:docs/adr/0002-black-chooses-on-move-one.md

The Black menu is seven answers to 1.e4 and 1.d4 with a 2% path share; the five openings "as Black" were removed.

## 2026-10-05 — The openings as Black
Branch: master
Commits: 1d23d68..7124207
Touches: src/drill.ts, src/tree, src/gallery
Sources: doc:.scratch/black-side/spec.md, doc:docs/adr/0001-your-move-share-floor.md

Studying from Black's side, with a 5% share floor for your move.

## 2026-10-04 — Design v2
Branch: master
Commits: 39642e4..145de1c
Touches: src/App.css, src/components, src/gallery, src/landing
Sources: doc:docs/done/design-v2.spec.md

The light redesign: the 3-column study, focused Practice, the three.js gallery and the landing.

## 2026-10-04 — Openings gallery
Branch: master
Commits: 1c0472e..4699735
Touches: src/gallery
Sources: doc:docs/done/openings-gallery.spec.md

A full-screen gallery: a tilted board plays the opening and flattens into a branching tree beside its stats.

## 2026-10-04 — Five openings
Branch: master
Commits: c6602ab..54053b0
Touches: src/openings.ts, src/data, src/route.ts
Sources: doc:docs/done/multi-opening.spec.md

The Ruy Lopez, Scotch, London and Queen's Gambit joined the Italian, with lazy per-opening data and `#/learn/<id>`.

## 2026-10-03 — App shell
Branch: master
Commits: 02607bb..c81e653
Touches: src/Root.tsx, src/route.ts, src/App.css
Sources: doc:docs/done/app-shell.spec.md

Hash routing, the landing page and material indicators.

## 2026-10-03 — The engine veto and branch replay
Branch: master
Commits: d0e57f3..e652392
Touches: src/tree/build.ts, src/components
Sources: doc:docs/done/engine-veto.spec.md, doc:docs/done/branch-replay.spec.md

Stockfish overruled a popular taught move a pawn worse than a played alternative (superseded by ADR 0009), and Explore replays a clicked branch.

## 2026-10-03 — The study board
Branch: master
Commits: d5c530e..2324b22
Touches: src/tree/annotations.ts, scripts/build-evals.ts, scripts/notes-todo.ts, src/data
Sources: doc:docs/done/study-board.spec.md

Precomputed Stockfish evals, a note for every move, and the board-first layout.

## 2026-10-03 — The first opening tree
Branch: master
Commits: 345059e..2caf9b8
Touches: src/tree, src/drill.ts, scripts/build-tree.ts, src/components
Sources: doc:docs/done/opening-tree.spec.md

The Italian Game as a tree from the Lichess explorer, with Explore and Practice.
