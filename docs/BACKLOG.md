# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`.scratch/<feature>/` now; older ones in `docs/done/`).

## Next session
- Last session: shipped progress (tickets 01–04, one commit each): Practice remembers each of your moves (New / Learning / Known, spaced 1/3/7/21 days) in browser storage and serves due moves first, then up to 10 New a session, else "All caught up"; a daily goal and streak (headers, `#/progress`, a goal toast); mastery per level in the gallery ("Known N%" / "Not started") and on `#/progress` (openings by side, due counts, Practise links, Reset), with an "every move Known" toast. 2744 unit + 96 e2e green.
- Mid-flight: nothing
- Start with: David practises a few days by hand (`npm run dev` → Practice, then `#/progress`), then grill bot games (`.scratch/bot-games/research.md`).

## In progress
(none)

## Next
- Gamification that makes you better (`.scratch/gamification/spec.md`, tickets 01–05): slips teach, Lichess game import and the Your games report, deviation drills (Punish mode), bot games (absorbs `.scratch/bot-games/research.md`), readiness and full days
- The coaching harness (`.scratch/harness/spec.md`, tickets 01–06): a `server/` coach (Socratic hint, game debrief, weekly plan, note writer) with OpenRouter + Anthropic adapters, Langfuse tracing, golden sets, a model matrix and gates, online outcomes
- Band switch keeps your place: preserve the selected line + expanded branches across levels (fall back to the nearest existing ancestor) instead of resetting
- Hands-on UX pass: tree-node legibility in the 380px sidebar, Practice flow feel
- Deploy the static `dist/` somewhere shareable

## Ideas
- Relabel the level dropdown's "Rating band" to "Level" (CONTEXT.md term)
- build-tree could refuse to write a tree whose level has < 2 replies (today only the data test catches it)
- Some taught moves lose ground in the evals without tripping the veto (e.g. Scandinavian 6.Bd2 Nc6, Caro-Kann 5.Ng3 Bg6): consider a lower veto threshold or a wider candidate floor
- Code-split the bundle (Vite >500 kB warning)

## Recently done
<!-- newest first, max 10; older entries are deleted — git history is the archive -->
- 2026-10-05 — progress: your moves remembered in the browser (New / Learning / Known, spaced review), due-first Practice with a New allowance, daily goal and streak, mastery in the gallery and on `#/progress`, two toasts (`.scratch/progress/spec.md`)
- 2026-10-05 — black-openings: the Black menu is seven openings chosen on move 1 (1…e5, Sicilian, French, Caro-Kann, Scandinavian; 1…d5, Dutch), per-opening rarity cutoff (2% for Black), the five openings "as Black" removed (`.scratch/black-openings/spec.md`, ADR 0002)
- 2026-10-05 — black-side: the five openings as Black (per-level first move, flipped study/Practice/gallery, `#/openings/black`), 5% share floor for your move (`.scratch/black-side/spec.md`, ADR 0001)
- 2026-10-04 — design-v2: light redesign from the Claude Design export (study, focused Practice, three.js gallery, landing) (`docs/done/design-v2.spec.md`)
- 2026-10-04 — openings-gallery: `#/openings` full-screen gallery (tilted board plays the opening, flattens into a branching tree; stats; ←/→/scroll) (`docs/done/openings-gallery.spec.md`)
- 2026-10-04 — multi-opening: Ruy Lopez, Scotch, London, Queen's Gambit live with trees, evals, notes and stats; lazy per-opening data, `#/learn/<id>` (`docs/done/multi-opening.spec.md`)
- 2026-10-03 — side-moves: moves panel beside a 700px board, opening info in the panel, why-note below the board (`docs/done/side-moves.spec.md`)
- 2026-10-03 — app-shell: Chess Tree landing page with live demo, always-dark theme, two-column layout (644px board), material indicators (`docs/done/app-shell.spec.md`)
- 2026-10-03 — branch-replay: clicking a branch animates parent → Black's move → White's reply, with Replay and reduced-motion support (`docs/done/branch-replay.spec.md`)
- 2026-10-03 — engine-veto: `build-tree` teaches the engine's better candidate when the popular White move is ≥ 1.0 worse (`docs/done/engine-veto.spec.md`)
