# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`docs/active/`, `docs/done/`).

## Next session
- Last session: shipped engine-veto, branch-replay and app-shell (the Chess Tree landing page with a live demo, always-dark theme, two-column layout with a 644px board, material indicators); 487 unit + 24 e2e green.
- Mid-flight: nothing
- Start with: Spec "band switch keeps your place" via /autopilot: switching level keeps the selected line + expanded branches (falling back to the nearest existing ancestor) instead of resetting.

## In progress
- Openings gallery: CSS 3D board → 2D branching tree + stats (`docs/active/openings-gallery.spec.md`, awaiting David's approval)

## Next
- Band switch keeps your place: preserve the selected line + expanded branches across levels (fall back to the nearest existing ancestor) instead of resetting
- Landing page redesign (David: "the landing design sucks")
- Hands-on UX pass: tree-node legibility in the 380px sidebar, Practice flow feel
- Deploy the static `dist/` somewhere shareable

## Ideas
- LLM tutor harness: a backend where an LLM coaches, grounded in Stockfish + explorer data (it explains, never calculates)
- Repertoires as Black (learner side is fixed to White today)
- Track which lines you've practiced; bias Practice toward unseen or missed lines
- Code-split the bundle (Vite >500 kB warning)

## Recently done
<!-- newest first, max 10; older entries are deleted — git history is the archive -->
- 2026-10-04 — multi-opening: Ruy Lopez, Scotch, London, Queen's Gambit live with trees, evals, notes and stats; lazy per-opening data, `#/learn/<id>` (`docs/done/multi-opening.spec.md`)
- 2026-10-03 — side-moves: moves panel beside a 700px board, opening info in the panel, why-note below the board (`docs/done/side-moves.spec.md`)
- 2026-10-03 — app-shell: Chess Tree landing page with live demo, always-dark theme, two-column layout (644px board), material indicators (`docs/done/app-shell.spec.md`)
- 2026-10-03 — branch-replay: clicking a branch animates parent → Black's move → White's reply, with Replay and reduced-motion support (`docs/done/branch-replay.spec.md`)
- 2026-10-03 — engine-veto: `build-tree` teaches the engine's better candidate when the popular White move is ≥ 1.0 worse (`docs/done/engine-veto.spec.md`)
- 2026-10-03 — study-board: board-first layout, Stockfish eval bar, why-notes, Explore ⏮/⏭, Practice Restart (`docs/done/study-board.spec.md`)
- 2026-10-03 — opening-tree: Italian Game branching tree, 3 rating bands, Explore + Practice, progressive disclosure (`docs/done/opening-tree.spec.md`)
