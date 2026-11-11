# Decisions

Cross-feature decisions, newest first: date, what, why — a few lines each. Feature-scoped decisions belong in that feature's `docs/*/<feature>.decisions.md`.

## 2026-10-09 — Accounts on Supabase; the API as Vercel functions; games synced by the server
What: Supabase Auth (Google, email link) and Postgres with row-level security hold the account, its progress record (one jsonb, merged on sign-in, written debounced) and its games; Lichess is connected by its own OAuth PKCE flow (verified; the token is discarded), Chess.com by username. Vercel serves the static app and `api/` functions (connect, sync); games sync when you visit (any page or tab return, a site over 15 minutes stale), with no scheduled job (ADR 0004: 2026-11-09 replaced the hourly `pg_cron` job and the Games page's refresh on open, keeping Vercel's daily cron as a backstop; 2026-11-11 removed the backstop). `#/games` holds the report; `#/progress` the openings; the manual import is gone.
Why: progress in one browser was the single biggest loss risk, and "import games" was a chore nobody repeats. Supabase gives auth and a database with no server of ours to run; functions keep the engine-free parts of the harness on the same stack later. Lichess can't be a Supabase sign-in (OAuth 2, not OIDC), so it is a connection.

## 2026-10-06 — Mistakes live in the tree; punishes are your moves; their notes are optional extras
What: `build-tree` keeps per branching position up to three opponent moves (share ≥ 2%, ≥ 300 games, not a reply) that Stockfish punishes by ≥ 1.0, with the engine's best move as the punish (`TreeNode.mistakes`, optional in the type so older data loads). A punish's key is `moveKey(after the mistake, punish)`: it enters `recordReview`, the due counts and a separate punish index unchanged. `showableMoves` stays the tree's own moves (notes required); `mistakeMoves` are optional extras that `notes-todo` lists apart and the notes test tolerates.
Why: punishing a mistake is understanding, not recall, and reusing the move key means no second progress system. Requiring notes for every mistake would have blocked the data (221 mistakes); the Italian's 61 are written by hand and the rest wait for the note writer (harness 05).

## 2026-10-06 — Your games are read from Lichess in the browser; the gallery shows readiness, not Known %
What: `#/progress` imports your last 100 rated games straight from Lichess's public export (no token, no backend), matches them to the trees by position key, and keeps summaries in the progress record (still version 1). The gallery's "Known N%" became "Ready N": Known share (50) + punish share (25, when any) + out-of-book accuracy over the last five bot games (25, when any), re-weighted.
Why: the app talking about your own games is the strongest hook, and it needs no server; one number that combines recall, punishing and playing on says more than Known % alone.

## 2026-10-06 — The engine runs in the browser for bot games only, as a separate worker program (refines "never in the browser" below)
What: bot games (gamification 04) load Stockfish 19 lite single-threaded from `public/engine/` as a Web Worker speaking UCI (`src/game/engine.ts`), at Skill 0 / 1600 / 2000 Elo per level, only when a game starts; the files are copied from the devDependency by `scripts/prepare-engine.ts` (git-ignored) with `Copying.txt` and `SOURCE.md`, and the game screen shows the licence and a source link. Evals stay precomputed; the study pages never load the engine.
Why: once learners play past the book, something must answer and score their moves, and the GPL engine must stay a separate program that is never bundled or imported from `src/` (see `.scratch/bot-games/research.md`).

## 2026-10-04 — Practice is a session of whole lines, with rounds and a retry queue (rounds superseded by docs/adr/0003)
What: `src/practice/session.ts` picks a whole line (a leaf, weighted by `pathShare`) up front and drills it with `startDrill(tree, band, leafId)`; the opponent then plays toward that leaf without `rng`. A round covers the root replies: leaves under replies already done this round are skipped until all are done. A line finished with any slip is queued and comes back after 2 other lines. Slips are a wrong attempt once per move, a hint once per move, and every Show move. The session lives in `App` and resets on a band, opening or mode change. `rng` is only called in event handlers and timers, never during render (StrictMode).
Why: David wanted a focused, tree-less Practice that keeps practising lines. Sampling replies per node can't give rounds or retries, and "it will come back sooner" is now true.

## 2026-10-04 — Light theme everywhere; the gallery is a three.js stage (supersedes "always dark" and the CSS-3D gallery)
What: the app is light (design-v2 tokens on `:root`), with Inter and Instrument Serif self-hosted via @fontsource and route view transitions. The colour-grep rule stands, with one documented exception: the stage's `src/gallery/stage/colors.ts`. The openings gallery uses plain three.js (0.186.1, lazy chunk only): procedural pieces, card textures from the cburnett SVGs, absolute-time tweens, and a full dispose plus `forceContextLoss` on every remount. A 2D fallback covers browsers without WebGL. The piece set stays react-chessboard's cburnett.
Why: David approved the Claude Design "Chess Tree v2" export. The design's own piece set looks like Lichess "maestro" (likely non-commercial), so cburnett stays.

## 2026-10-04 — Openings are a registry with lazy, per-opening data
What: `src/openings.ts` holds `OPENINGS` and an `AVAILABLE` list, made available by hand once an opening's tree, evals and notes all exist. Each opening's three JSON files load lazily (`src/data/registry.ts`) and reach the UI through `OpeningDataContext`. Scripts take an opening id. A trunk must be legal and must branch at the root (the odd-length rule was dropped for the black-side spec, 2026-10-04): if you're to move after the trunk, the root carries your first move and its replies are the opponent's answers to it.
Why: five openings in the main bundle would be about 1 MB. Incremental `AVAILABLE` let data and notes land one opening at a time without breaking the build.

## 2026-10-03 — Hash routing and an always-dark token theme (theme superseded 2026-10-04: light)
What: routes are hash-based (`#/` landing, `#/italian` study; `?seed=` stays in `location.search`), via a tiny `useSyncExternalStore` hook with no router dependency. All colours are tokens on `:root` (dark only), and `App.css` holds no colour literals outside `:root`; there's a grep check in `docs/done/app-shell.spec.md` §4.2.
Why: hash routes work on any static host. A single token set keeps a future light theme or second opening cheap, and stops colour drift.

## 2026-10-03 — The engine vetoes bad learner moves (refines the "most played ≥ 45%" rule below)
What: in `build-tree`, if the popular learner move is ≥ 1.0 (100cp, Stockfish 19 depth 20) worse than the best candidate Lichess players actually play there (share ≥ 2%), the tree teaches that candidate instead. The engine never picks moves outside the Lichess candidates.
Why: David approved it after 7 taught moves turned out to be engine mistakes (e.g. 4…Nxe4 5.Nxf7, +3.1 → −0.5). Staying within played candidates keeps real data under every line.

## 2026-10-03 — Move notes are static, keyed by position + move, and never leak the answer
What: `src/data/italian.notes.json` maps `positionKey(fenBefore)|uci` to one sentence, shared across bands. Black-move notes describe only Black's idea: they never name White's reply, never point at its refutation, and never name an opening. They're written by Claude, grounded in the engine evals, and gated by `italian.notes.test.ts`.
Why: Practice shows the Black note before the learner answers, so a hint in it gives the answer away. Keying by position lets a new opening or tree refresh reuse existing notes, and `npm run notes-todo` lists any gaps.

## 2026-10-03 — Engine evaluations are precomputed at build time, never in the browser
What: `npm run build-evals` runs Stockfish 19 (npm devDependency, depth 20, Threads 1) over every position the app can show, and commits the scores in White's view as `src/data/italian.evals.json`. Game-over positions are scored by chess.js.
Why: every displayed position is a tree position, so a live engine adds nothing. Precomputing keeps the app static and fast, and keeps the GPL engine out of the bundle. A live engine only becomes necessary once learners can leave the tree (the LLM-tutor idea).

## 2026-10-03 — Learner's move = most-played reply that scores ≥ 45%
What: on the learner's turn the tree shows exactly one move: the most-played reply among those scoring at least 45% for the learner, falling back to the most-played reply if none qualify. Only opponent moves branch.
Why: "most likely" is the product's premise, but amateur-popular traps (e.g. 3…Nd4 4.Nxe5?, played 22% of the time and scoring 23%) must never be taught. Applies to every opening added later.

## 2026-10-03 — Opening data is precomputed offline; the browser never calls Lichess
What: `npm run build-tree` fetches from the Lichess explorer with `LICHESS_API_KEY` (from `.env.local`) and commits the result as JSON; the app bundles that JSON.
Why: since 2026-03 the explorer requires an OAuth token and allows about 20 requests/min per user. Live calls would force every learner to log in and wait minutes per tree.
