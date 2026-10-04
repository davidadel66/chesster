# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`docs/active/`, `docs/done/`).

## Next session
- Last session: shipped design-v2 from David's Claude Design export: light theme, Inter + Instrument Serif, view transitions; 3-column study with top-down tree; focused tree-less Practice (rounds, retries, counters); three.js openings gallery; scroll-story landing. 1465 unit + 63 e2e green.
- Mid-flight: nothing
- Start with: David plays through Practice and the gallery by hand (`npm run dev`); collect what feels off, then pick between "band switch keeps your place" and an LLM tutor spike.

## In progress
(none)

## Next
- Band switch keeps your place: preserve the selected line + expanded branches across levels (fall back to the nearest existing ancestor) instead of resetting
- Hands-on UX pass: tree-node legibility in the 380px sidebar, Practice flow feel
- Deploy the static `dist/` somewhere shareable

## Ideas
- LLM tutor harness: a backend where an LLM coaches, grounded in Stockfish + explorer data (it explains, never calculates)
- Repertoires as Black (learner side is fixed to White today)
- Code-split the bundle (Vite >500 kB warning)

## Recently done
<!-- newest first, max 10; older entries are deleted — git history is the archive -->
- 2026-10-04 — design-v2: light redesign from the Claude Design export (study, focused Practice, three.js gallery, landing) (`docs/done/design-v2.spec.md`)
- 2026-10-04 — openings-gallery: `#/openings` full-screen gallery (tilted board plays the opening, flattens into a branching tree; stats; ←/→/scroll) (`docs/done/openings-gallery.spec.md`)
- 2026-10-04 — multi-opening: Ruy Lopez, Scotch, London, Queen's Gambit live with trees, evals, notes and stats; lazy per-opening data, `#/learn/<id>` (`docs/done/multi-opening.spec.md`)
- 2026-10-03 — side-moves: moves panel beside a 700px board, opening info in the panel, why-note below the board (`docs/done/side-moves.spec.md`)
- 2026-10-03 — app-shell: Chess Tree landing page with live demo, always-dark theme, two-column layout (644px board), material indicators (`docs/done/app-shell.spec.md`)
- 2026-10-03 — branch-replay: clicking a branch animates parent → Black's move → White's reply, with Replay and reduced-motion support (`docs/done/branch-replay.spec.md`)
- 2026-10-03 — engine-veto: `build-tree` teaches the engine's better candidate when the popular White move is ≥ 1.0 worse (`docs/done/engine-veto.spec.md`)
- 2026-10-03 — study-board: board-first layout, Stockfish eval bar, why-notes, Explore ⏮/⏭, Practice Restart (`docs/done/study-board.spec.md`)
- 2026-10-03 — opening-tree: Italian Game branching tree, 3 rating bands, Explore + Practice, progressive disclosure (`docs/done/opening-tree.spec.md`)
