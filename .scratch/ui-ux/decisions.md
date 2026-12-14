# UI/UX pass: decisions

The plan is `plan.md` (synthesis of five research reports, a critic and a verifier; its "verifier's corrections" section overrides the items above it). `chrome-walk.md` holds the walk in the owner's Chrome. Research files and screenshots: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/`.

## Owner's answers

- 2026-12-13: "yes go. do all of them" — after reading the eight-batch summary. Taken as approval of every batch and of the owner calls the plan lists as approvals (1.3 result off the board, 6.1 the Progress template, 6.2 My Games' phone rows, 7.1 the phone Practice header, 7.4 the PWA dependency, 4.6 the first-run picker now, 8.1, 8.6, 8.9). Product calls that need a real choice were asked separately (see Open below).

## Calls made for the owner (two-way doors unless marked)

1. **Order.** The design foundation (plan batch 5) goes first, alone, because it rewrites values across all of `src/App.css`; every later ticket builds on its tokens. Layout fixes and the card-less pass for a page are one ticket per page, so two tickets never restyle the same section.
2. **Result off the board (1.3).** The line's result ("7 of 8 clean", "Session done · …", "All caught up …") sits in PracticeFoot's left slot. It replaces the LineStrip below 1100px and gives way to an open Why note. Tone: every move clean → success; any slip → neutral (no '!'); 0 clean of m > 0 → danger. A line with no move played by hand (m = 0, e.g. Review anyway on settled lines) shows "Line complete" with no count. The fork labels stay where practice-fork put them (no evidence they cover pieces).
3. **The result survives a bot game (1.1).** `CompletedLine` in App carries the hand list, so Leave game shows the same result, cues and slip marks.
4. **"Playable" copy (1.4).** `consequence.ts`'s playable verdict stops saying "also": the head stays "not quite", the slip stays (ADR 0014).
5. **Landing strip (1.9).** The strip gets the White/Black toggle; this supersedes black-side story 42 and black-openings story 27 (the owner's "do all of them").
6. **Settings gear (3.3).** At 390px a gear doesn't fit in every page's one-row header, so it lives in the study pages' end slot (Explore, Practice, the bot game), where sound and board matter. The board colour applies to every board in the app; settings are one guarded localStorage key, `chess-tree:prefs` = `{ sound: 'on' | 'off', board: 'wood' | 'green' | 'blue' | 'grey' }`, never in the progress record. M toggles sound on study pages.
7. **Sound source (3.2).** Synthesised with Web Audio for now (a knock = a short band-passed noise burst plus a low sine; cues = soft sines): no files, no licence, no download. The six names (move, capture, check, wrong, done, end) are the seam, so recorded CC0 files or the owner's own recordings can replace them later. On by default; replay plies at about 0.4 gain.
8. **Number style (5.3).** Headline numbers stay in the serif face (design-v2 and the prototype the owner saw: "12 of 20", "16 moves due"); numbers in rows, tables and inline stats are Inter with `tabular-nums`. One rule each.
9. **Visual baselines (5.1).** No asserted screenshot baselines while the look changes (every ticket would rewrite binary baselines and conflict). Ticket 01 adds an axe check per route and a `npm run shots` capture script (git-ignored output) for before/after images; asserted baselines come in the last ticket once the look settles.
10. **Review across openings (8.1).** A session still runs inside one opening (ADR 0011/0012). When it ends with nothing left due here and another opening has moves due, the session end's one action is "Next: {opening} · N due". The "Review · N due" link (4.1) opens the opening with the most due (ties: the one practised last).
11. **First run (4.6).** No rating question; side, then opening, then straight into Practice.
12. **Gallery knight (7.3).** A better procedural knight, no downloaded model.
13. **Dark theme (8.9).** Follows the system setting (`prefers-color-scheme`), no in-app toggle; light stays the default look.
14. **Docs.** Tickets don't edit `CLAUDE.md`, `CONTEXT.md` or `docs/BACKLOG.md` (they would conflict); each records its As built in its own ticket file, and the last ticket brings the docs up to date. New ADRs use the numbers their ticket names.
15. **E2E in parallel.** `playwright.config.ts` reads `E2E_PORT` (default 5199) so ticket worktrees run their own dev servers.

## Owner's answers to the four product questions (2026-12-13)

- **New moves per session follow the daily goal** ("Follow the goal"): the New allowance equals the goal (10/20/30/50), so a first session reaches it. Built as ticket 30 after ticket 16; ADR 0012 gets an addendum.
- **Review reminders: skip for now.** Ticket 28 is wontfix for this pass.
- **Choosing your own repertoire move: skip for now** (ADR 0009 stands). Ticket 27 is wontfix for this pass.
- **Piece sets: yes, download two** permissively licensed sets (CC0, MIT or Apache, per lila's COPYING) from lichess-org/lila on GitHub, credited on the Credits page, chosen in the settings popover. Built as ticket 26 after ticket 14.

## Calls made after the build and the review (2026-12-14; two-way doors)

16. **Due counts that open Lines count only your moves** (review practice-spec-1): "Review · N due", Progress's due link and "Next: {opening} · N due" count and rank by due moves of yours; due punishes stay with Punish.
17. **Masters agrees with Lines** (review practice-spec-3): at a position still in the opening's tree, the move Lines teaches counts as a good guess ("also good", neutral, like ADR 0014's equal move), then the master's move plays. build-masters asks each chapter's position as well, prefers over-the-board classical games when the event says so (falls back otherwise), keeps the explorer's 3100 ms interval through the shared client, and normalises player names with a small table.
18. **An opening with no master games has no file**, and the registry finds the files with `import.meta.glob` (review scripts-e2e-correctness-3).
19. **A new service worker never breaks the open page** (review pages-correctness-1): the fix is chosen by the fixer with a test that switches builds; recorded in ticket 21's As built.
20. **The implementers' open questions** (`/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/owner-questions.md`) keep the implementers' choices unless the review found a defect; the few that need the owner's eye (the sounds by ear, the gallery knight, the app icon, toast placement) go to the owner in the final report.
