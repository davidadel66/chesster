# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`docs/active/`, `docs/done/`).

## Next session
- Last session: shipped the opening-tree MVP — Italian Game tree from real Lichess data (3 rating bands), expand-on-click canvas, Explore + Practice modes; 302 unit + 8 e2e green.
- Mid-flight: nothing
- Start with: Run `npm run dev`, play a few Practice lines by hand (drag and click), and list what feels off before picking the next story.

## In progress
(none)

## Next
- Hands-on UX pass: label legibility at the initial zoom, node sizing, Practice flow feel
- Second opening (config is parameterized; needs a trunk + a `build-tree` run)
- Deploy the static `dist/` somewhere shareable

## Ideas
- Repertoires as Black (learner side is fixed to White today)
- Track which lines you've practiced; bias Practice toward unseen or missed lines
- Short "why" notes per key move (only Lichess opening names today)
- Code-split the bundle (Vite >500 kB warning)

## Recently done
<!-- newest first, max 10; older entries are deleted — git history is the archive -->
- 2026-10-03 — opening-tree: Italian Game branching tree, 3 rating bands, Explore + Practice, progressive disclosure (`docs/done/opening-tree.spec.md`)
