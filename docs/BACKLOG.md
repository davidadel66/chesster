# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`docs/active/`, `docs/done/`).

## Next session
- Last session: shipped study-board (v2) — board-first layout, precomputed Stockfish 19 eval bar, 260 one-sentence "why" notes, ⏮/⏭ and a prominent Restart; 427 unit + 12 e2e green.
- Mid-flight: nothing
- Start with: Decide on the engine veto: should `build-tree` refuse learner moves Stockfish rates ≥ 1.0 worse (7 today, e.g. 4…Nxe4 5.Nxf7 +3.1 → −0.5)? If yes, spec it via /autopilot.

## In progress
(none)

## Next
- Engine veto for learner moves in `build-tree` (7 taught White moves lose ≥ 1.0; notes flag them but Practice still demands them)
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
- 2026-10-03 — study-board: board-first layout, Stockfish eval bar, why-notes, Explore ⏮/⏭, Practice Restart (`docs/done/study-board.spec.md`)
- 2026-10-03 — opening-tree: Italian Game branching tree, 3 rating bands, Explore + Practice, progressive disclosure (`docs/done/opening-tree.spec.md`)
