# 04: Bot games: play on from the end of a line

**What to build:** "Play on" at the end of a line starts a game against Stockfish 19 lite in a Web Worker at the level's strength; the first eight moves past book are scored and saved. See the spec: "Bot games" and `.scratch/bot-games/research.md`.

**Blocked by:** 02 (the `games` record and summaries)

**Status:** ready-for-agent

- [ ] **Engine files:** `scripts/prepare-engine.ts` copies `stockfish-19-lite-single.{js,wasm}` from the devDependency into `public/engine/` (git-ignored) with `Copying.txt` and `SOURCE.md`; `npm run build` and `npm run dev` run it. Reword CLAUDE.md "Never bundle Stockfish" and the decisions entry: served as a separate worker for bot games only, never imported from `src/`.
- [ ] **Engine wrapper** (`src/game/engine.ts`): starts the worker on demand, UCI over postMessage, `setStrength(level)`, `bestMove(fen)`, `evaluate(fen, depth)`, `dispose()`; an interface so Playwright can inject a fake worker script.
- [ ] **Game screen:** from Practice's end of line and Explore's "End of line" row. The Practice board, Resign, the move list, material rows, a 600–1500 ms thinking delay, natural game end. "Engine: Stockfish 19 (GPL-3.0) · source" visible. No WebAssembly → message.
- [ ] **Scoring:** after the game, depth-12 evals around your first eight out-of-book moves; loss per move clamped at 0; average loss and blunders (≥ 200); the worst move on a mini board with the better move as an arrow. The summary (source bot, moves kept) goes into `games`.
- [ ] **Lichess link:** "Play this on Lichess" with the FEN deep link.
- [ ] **E2E:** with a fake worker, a game plays to a resign and `#/progress` shows the game; the licence link is present.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
