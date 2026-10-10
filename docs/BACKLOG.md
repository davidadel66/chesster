# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`.scratch/<feature>/` now; older ones in `docs/done/`).

## Next session
- Last session: wrote the gamification and harness specs, then shipped gamification 01–07 (one commit each; 06 = Chess.com import beside Lichess; 07 = the game review popup and the two-column progress page; 08 = Your games as a report with filters, two charts, the top opening and the game list): the slip card in Practice; Lichess import and the Your games report on `#/progress` (hotspots link to `#/learn/<id>?node=…&band=…`); mistakes in every tree (221, build-tree + engine best moves), Punish mode and the Explore "?" row, the Italian's 61 mistake/punish notes; bot games against Stockfish lite in a worker with out-of-book scoring; Ready N in the gallery and per level, day extras and the Full day toast. 2898 unit + 114 e2e green.
- Mid-flight: nothing (the other eleven openings' mistake/punish notes are optional extras: `npm run notes-todo` lists them as `kind: punish`)
- Start with: David confirms the two adjustments in `.scratch/profiles/spec.md`, then run the profiles tickets 01–04 (01 starts with the setup wizard for the Supabase project and the Google OAuth client).

## In progress
(none)

## Next
- Profiles (`.scratch/profiles/spec.md`, tickets 01–04, needs-triage): Supabase accounts (Google, email link) with the progress record synced and merged; Lichess connected by OAuth and Chess.com by username; hourly server sync + refresh on open; `#/games` for the report, `#/progress` for the openings only; Vercel deploy. Two adjustments for David to confirm: Lichess is a connection not a sign-in; hourly cron via pg_cron (Vercel Hobby crons are daily)
- The simple engine verdict (ticket 09 candidate, parked by David on 2026-10-09 pending the profiles work): store the engine's best move per taught position, "Engine prefers" in Explore at ≥ 0.3, Practice accepts it, builder veto 0.5 / candidates 1%
- The coaching harness (`.scratch/harness/spec.md`, tickets 01–06): a `server/` coach (Socratic hint, game debrief, weekly plan, note writer) with OpenRouter + Anthropic adapters, Langfuse tracing, golden sets, a model matrix and gates, online outcomes
- Band switch keeps your place: preserve the selected line + expanded branches across levels (fall back to the nearest existing ancestor) instead of resetting
- Hands-on UX pass: tree-node legibility in the 380px sidebar, Practice flow feel
- Deploy the static `dist/` somewhere shareable

## Ideas
- Punish notes for the other eleven openings (hand-written, or harness 05's note writer); a mistake's own note must not name the punish
- Punish mode could animate the line to the node instead of showing it at once; "Skip line" reads oddly there
- Relabel the level dropdown's "Rating band" to "Level" (CONTEXT.md term)
- build-tree could refuse to write a tree whose level has < 2 replies (today only the data test catches it)
- Some taught moves lose ground in the evals without tripping the veto (e.g. Scandinavian 6.Bd2 Nc6, Caro-Kann 5.Ng3 Bg6): consider a lower veto threshold or a wider candidate floor
- Code-split the bundle (Vite >500 kB warning)

## Recently done
<!-- newest first, max 10; older entries are deleted — git history is the archive -->
- 2026-10-07 — gamification 01–08: slips teach, Your games (Lichess and Chess.com import, the report with filters, charts, top opening and game list, the game review popup, the two-column progress page), deviation drills (mistakes in the trees, Punish mode, the Explore "?" row), bot games (Stockfish lite worker, out-of-book scoring), readiness and full days (`.scratch/gamification/spec.md`)
- 2026-10-06 — specs: gamification (`.scratch/gamification/`) and the coaching harness (`.scratch/harness/`: providers, tracing, evals, gates)
- 2026-10-05 — progress: your moves remembered in the browser (New / Learning / Known, spaced review), due-first Practice with a New allowance, daily goal and streak, mastery in the gallery and on `#/progress`, two toasts (`.scratch/progress/spec.md`)
- 2026-10-05 — black-openings: the Black menu is seven openings chosen on move 1 (1…e5, Sicilian, French, Caro-Kann, Scandinavian; 1…d5, Dutch), per-opening rarity cutoff (2% for Black), the five openings "as Black" removed (`.scratch/black-openings/spec.md`, ADR 0002)
- 2026-10-05 — black-side: the five openings as Black (per-level first move, flipped study/Practice/gallery, `#/openings/black`), 5% share floor for your move (`.scratch/black-side/spec.md`, ADR 0001)
- 2026-10-04 — design-v2: light redesign from the Claude Design export (study, focused Practice, three.js gallery, landing) (`docs/done/design-v2.spec.md`)
- 2026-10-04 — openings-gallery: `#/openings` full-screen gallery (tilted board plays the opening, flattens into a branching tree; stats; ←/→/scroll) (`docs/done/openings-gallery.spec.md`)
- 2026-10-04 — multi-opening: Ruy Lopez, Scotch, London, Queen's Gambit live with trees, evals, notes and stats; lazy per-opening data, `#/learn/<id>` (`docs/done/multi-opening.spec.md`)
- 2026-10-03 — side-moves: moves panel beside a 700px board, opening info in the panel, why-note below the board (`docs/done/side-moves.spec.md`)
- 2026-10-03 — app-shell: Chess Tree landing page with live demo, always-dark theme, two-column layout (644px board), material indicators (`docs/done/app-shell.spec.md`)
