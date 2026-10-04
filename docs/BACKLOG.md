# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`docs/active/`, `docs/done/`).

## Next session
- Last session: shipped study-board (v2 layout, eval bar, 259 notes), engine-veto (10 bad White moves replaced; 0 taught moves now lose ≥ 1.0) and branch-replay (clicked branches animate); 458 unit + 15 e2e green.
- Mid-flight: nothing
- Start with: Spec "band switch keeps your place" via /autopilot: switching level keeps the selected line + expanded branches (falling back to the nearest existing ancestor) instead of resetting.

## In progress
(none)

## Next
- Band switch keeps your place: preserve the selected line + expanded branches across levels (fall back to the nearest existing ancestor) instead of resetting
- Landing page that introduces the app and leads into the Italian Game board
- Hands-on UX pass: tree-node legibility in the 380px sidebar, Practice flow feel
- Second opening (config is parameterized; needs a trunk, `build-tree`, `build-evals` and a notes pass)
- Deploy the static `dist/` somewhere shareable

## Ideas
- LLM tutor harness: a backend where an LLM coaches, grounded in Stockfish + explorer data (it explains, never calculates)
- Repertoires as Black (learner side is fixed to White today)
- Track which lines you've practiced; bias Practice toward unseen or missed lines
- Code-split the bundle (Vite >500 kB warning)

## Recently done
<!-- newest first, max 10; older entries are deleted — git history is the archive -->
- 2026-10-03 — branch-replay: clicking a branch animates parent → Black's move → White's reply, with Replay and reduced-motion support (`docs/done/branch-replay.spec.md`)
- 2026-10-03 — engine-veto: `build-tree` teaches the engine's better candidate when the popular White move is ≥ 1.0 worse (`docs/done/engine-veto.spec.md`)
- 2026-10-03 — study-board: board-first layout, Stockfish eval bar, why-notes, Explore ⏮/⏭, Practice Restart (`docs/done/study-board.spec.md`)
- 2026-10-03 — opening-tree: Italian Game branching tree, 3 rating bands, Explore + Practice, progressive disclosure (`docs/done/opening-tree.spec.md`)
