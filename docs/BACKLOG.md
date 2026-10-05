# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`.scratch/<feature>/` now; older ones in `docs/done/`).

## Next session
- Last session: adopted mattpocock-skills (autopilot/copilot/tutor removed; `CONTEXT.md`, `docs/adr/`, local `.scratch/` tracker) and shipped black-side: all five openings studyable as Black (tickets 01–08, one commit each), plus the 5% share floor for your move on both sides (ADR 0001). 2271 unit + 77 e2e green.
- Mid-flight: nothing
- Start with: David plays the Black openings by hand (`npm run dev` → `#/openings/black`), then grill + spec Black's own openings.

## In progress
(none)

## Next
- Black's own openings (Sicilian, Caro-Kann, French, King's Indian…): the model already supports them; needs configs, trunks, mainstream first-move lists and data
- Band switch keeps your place: preserve the selected line + expanded branches across levels (fall back to the nearest existing ancestor) instead of resetting
- Hands-on UX pass: tree-node legibility in the 380px sidebar, Practice flow feel
- Deploy the static `dist/` somewhere shareable

## Ideas
- LLM tutor harness: a backend where an LLM coaches, grounded in Stockfish + explorer data (it explains, never calculates)
- Relabel the level dropdown's "Rating band" to "Level" (CONTEXT.md term)
- build-tree could refuse to write a tree whose level has < 2 replies (today only the data test catches it)
- London as Black teaches 6…Nbd7 after 5.Ne5 c5 6.Bb5+ (0.9 worse than 6…Ke7, just under the veto line): worth a look
- Code-split the bundle (Vite >500 kB warning)

## Recently done
<!-- newest first, max 10; older entries are deleted — git history is the archive -->
- 2026-10-05 — black-side: the five openings as Black (per-level first move, flipped study/Practice/gallery, `#/openings/black`), 5% share floor for your move (`.scratch/black-side/spec.md`, ADR 0001)
- 2026-10-04 — design-v2: light redesign from the Claude Design export (study, focused Practice, three.js gallery, landing) (`docs/done/design-v2.spec.md`)
- 2026-10-04 — openings-gallery: `#/openings` full-screen gallery (tilted board plays the opening, flattens into a branching tree; stats; ←/→/scroll) (`docs/done/openings-gallery.spec.md`)
- 2026-10-04 — multi-opening: Ruy Lopez, Scotch, London, Queen's Gambit live with trees, evals, notes and stats; lazy per-opening data, `#/learn/<id>` (`docs/done/multi-opening.spec.md`)
- 2026-10-03 — side-moves: moves panel beside a 700px board, opening info in the panel, why-note below the board (`docs/done/side-moves.spec.md`)
- 2026-10-03 — app-shell: Chess Tree landing page with live demo, always-dark theme, two-column layout (644px board), material indicators (`docs/done/app-shell.spec.md`)
- 2026-10-03 — branch-replay: clicking a branch animates parent → Black's move → White's reply, with Replay and reduced-motion support (`docs/done/branch-replay.spec.md`)
- 2026-10-03 — engine-veto: `build-tree` teaches the engine's better candidate when the popular White move is ≥ 1.0 worse (`docs/done/engine-veto.spec.md`)
- 2026-10-03 — study-board: board-first layout, Stockfish eval bar, why-notes, Explore ⏮/⏭, Practice Restart (`docs/done/study-board.spec.md`)
- 2026-10-03 — opening-tree: Italian Game branching tree, 3 rating bands, Explore + Practice, progressive disclosure (`docs/done/opening-tree.spec.md`)
