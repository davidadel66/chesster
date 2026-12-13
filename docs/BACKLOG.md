# Backlog

Status board for this project, updated by `/wrap` at session end. One line per story; details live in specs (`.scratch/<feature>/` now; older ones in `docs/done/`).

## Next session
- Last session: wrote the gamification and harness specs, then shipped gamification 01–07 (one commit each; 06 = Chess.com import beside Lichess; 07 = the game review popup and the two-column progress page; 08 = Your games as a report with filters, two charts, the top opening and the game list): the slip card in Practice; Lichess import and the Your games report on `#/progress` (hotspots link to `#/learn/<id>?node=…&band=…`); mistakes in every tree (221, build-tree + engine best moves), Punish mode and the Explore "?" row, the Italian's 61 mistake/punish notes; bot games against Stockfish lite in a worker with out-of-book scoring; Ready N in the gallery and per level, day extras and the Full day toast. 2898 unit + 114 e2e green.
- Mid-flight: nothing (the other eleven openings' mistake/punish notes are optional extras: `npm run notes-todo` lists them as `kind: punish`)
- Start with: David runs `bash scripts/setup-account.sh` (creates the Supabase project and the Google client, applies the migrations, fills `.env.local`), then `vercel link` + env + `vercel --prod`, `npm run smoke-account`; then tries sign-in, Connect Lichess and a sync for real. Code-wise next: the simple engine verdict (ticket 09 candidate) or harness 01 on the Vercel stack.

## In progress
- Practice: the fork on the board (`.scratch/practice-fork/spec.md`, tickets 01–08, ADR 0011; amends ADR 0003): all eight tickets built on `feat/practice-fork` (08 on `pf/08-panels`): real line names, a planned session with dots, one review per move per session with a fast replay, the fork arrows and labels (both sides), the hint ladder, 949 idea cues as checked data, and the calm three-column shell with a phone layout. Left for David: the merges into master, and the three owner's calls in its decisions.md (the goal gets harder, no note on a slip, sessions of 8 lines).

## Next
- Practice onboarding (owner, 2026-11-20, "later"): an "i" next to the chapter picker that explains chapters (the opponent's first replies, learned most-played first; new lines only from the current chapter, due reviews from all) and shows the opening's first branching as a small tree; plus a first-run tutorial for Practice (the fork, idea cues, the hint ladder, sessions and chapters). Do together with the gamification pass (the daily-goal ring reading "41 of 20 today" past the goal is part of that pass).
- Fast, seamless sync (`.scratch/fast-sync/spec.md`, tickets 01–08, ADR 0010; amends ADR 0004): faster matching, one account store, Chess.com ETags, stale after 2 minutes with a 10-second throttle, re-match from stored moves, games in the sync's answer, a first sync in small calls with progress. Specified 2026-11-19; tickets 01–08 built on `feat/fast-sync` and its ticket branches (08 on `fs/08-first-sync`), left for the owner to merge; migration 0005 to apply first.
- One tree per opening (`.scratch/one-tree/spec.md`, tickets 01–06, ADRs 0008–0009; supersedes auto-level): no levels; 01 (revert), 03 (the app on one tree, progress carried over) and 04 (bots at your rating) built; 02, 05–06 to go.
- Before a public launch: move the Supabase project (E4Pawn) to a paid plan. The free plan pauses a project after about a week without activity, and with the daily backstop gone (ADR 0004, 2026-11-11) only visits keep it awake; David chose on 2026-11-11 to accept pauses until launch and restore by hand.
- Profiles: the human steps (`bash scripts/setup-account.sh`: Supabase project, Google OAuth client, keys; then `vercel link`, env, `vercel --prod`, `npm run smoke-account`), then a hand check of sign-in, a Lichess connection and a sync against the real project
- The simple engine verdict (ticket 09 candidate, parked by David on 2026-10-09 pending the profiles work): the Practice part is done (easier-learning 03 and 05, ADR 0014: every tried move has a cost, a move within 20 cp is also good); left: "Engine prefers" in Explore at ≥ 0.3 (the cost table has the numbers for your positions), builder veto 0.5 / candidates 1%
- The coaching harness (`.scratch/harness/spec.md`, tickets 01–06): a `server/` coach (Socratic hint, game debrief, weekly plan, note writer) with OpenRouter + Anthropic adapters, Langfuse tracing, golden sets, a model matrix and gates, online outcomes
- Hands-on UX pass: tree-node legibility in the 380px sidebar, Practice flow feel
- Deploy the static `dist/` somewhere shareable

## Ideas
- Punish notes for the other eleven openings (hand-written, or harness 05's note writer); a mistake's own note must not name the punish
- Punish mode could animate the line to the node instead of showing it at once; "Skip line" reads oddly there
- build-tree could refuse to write a tree whose root has < 2 replies (today only the data test catches it)
- Some taught moves lose ground in the evals without tripping the veto (e.g. Scandinavian 6.Bd2 Nc6, Caro-Kann 5.Ng3 Bg6): consider a lower veto threshold or a wider candidate floor
- Code-split the bundle (Vite >500 kB warning)

## Recently done
<!-- newest first, max 10; older entries are deleted — git history is the archive -->
- 2026-10-09 — profiles 01–04: Supabase accounts and the merged synced record, connected sites (Lichess OAuth, Chess.com username), server sync + cron, `#/games`, `#/progress` trimmed, Vercel config and smoke (`.scratch/profiles/spec.md`)
- 2026-10-09 — audit-moves: the engine's best move against every taught move (`.scratch/audit/taught-moves.md`)
- 2026-10-07 — gamification 01–08: slips teach, Your games (Lichess and Chess.com import, the report with filters, charts, top opening and game list, the game review popup, the two-column progress page), deviation drills (mistakes in the trees, Punish mode, the Explore "?" row), bot games (Stockfish lite worker, out-of-book scoring), readiness and full days (`.scratch/gamification/spec.md`)
- 2026-10-06 — specs: gamification (`.scratch/gamification/`) and the coaching harness (`.scratch/harness/`: providers, tracing, evals, gates)
- 2026-10-05 — progress: your moves remembered in the browser (New / Learning / Known, spaced review), due-first Practice with a New allowance, daily goal and streak, mastery in the gallery and on `#/progress`, two toasts (`.scratch/progress/spec.md`)
- 2026-10-05 — black-openings: the Black menu is seven openings chosen on move 1 (1…e5, Sicilian, French, Caro-Kann, Scandinavian; 1…d5, Dutch), per-opening rarity cutoff (2% for Black), the five openings "as Black" removed (`.scratch/black-openings/spec.md`, ADR 0002)
- 2026-10-05 — black-side: the five openings as Black (per-level first move, flipped study/Practice/gallery, `#/openings/black`), 5% share floor for your move (`.scratch/black-side/spec.md`, ADR 0001)
- 2026-10-04 — design-v2: light redesign from the Claude Design export (study, focused Practice, three.js gallery, landing) (`docs/done/design-v2.spec.md`)
- 2026-10-04 — openings-gallery: `#/openings` full-screen gallery (tilted board plays the opening, flattens into a branching tree; stats; ←/→/scroll) (`docs/done/openings-gallery.spec.md`)
- 2026-10-04 — multi-opening: Ruy Lopez, Scotch, London, Queen's Gambit live with trees, evals, notes and stats; lazy per-opening data, `#/learn/<id>` (`docs/done/multi-opening.spec.md`)
