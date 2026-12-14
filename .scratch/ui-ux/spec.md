# UI/UX pass: one calm look, a board that feels alive, layouts that hold

Status: done (merged into master at 2a03eaa)

Source: the UI/UX review of 2026-12-13 (five research reports: cards, sound, card-less, competitors, a sweep of every screen at three sizes; a critic; a verifier who measured every item on master) and a walk in the owner's Chrome. The plan is `plan.md` beside this file: its items are numbered (1.1 … 8.9) and its last two sections, "The verifier's corrections" and "Missing from the plan (verifier)", override the items above them. The owner's answer and the calls made for him are `decisions.md` (binding). The walk is `chrome-walk.md`. Research and screenshots live outside the repo: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/` (`research.json` has every finding with its evidence; shots under `sweep/`, `cards/`, `cardless/`, `competitors/`, `critic/`, `verify/`). Read them for evidence; never copy them in.

## Problem Statement

David: "do a full check on UI/UX improvements … sound of board steps … i dont really love div cards in the UI … do we need to add anything?"

The review found that the pages don't match each other, more than any one bad screen:

1. **Boxes everywhere but Practice.** Practice, at 1440px, is calm and has no cards. Every other page puts like items in faint boxes: 35 card rules, 24 boxes on My Games alone, borders at 1.25–1.33:1, from 25 font sizes, 19 radii, 7 near-identical shadows and no spacing scale. The app looks like a template.
2. **A silent, bare board.** No sound, no legal-move dots, no check highlight, no board colours, no settings, and the focus ring on the pieces removed on purpose. Every leading app has these.
3. **Layouts that break at common sizes.** Explore at 1366×650 (board 370px, reply chips reading "3…") and on phones (board 0px, then a crash); the landing (scrollWidth 931 at 390px), the gallery and the bot game on phones (the bot game's board is about 2px wide at 390); the header between 721 and 1000px (links overlap the opening's name).
4. **Bugs and wrong text.** "0 of 0 clean" after leaving a bot game; the result chip covers the back rank and one slip reads as an alarm; "a3 not quite … a3 is also playable"; a paused backend sends sign-in to a raw browser error; Practice's Why note runs past the fold at 1366×650; the goal toast covers the foot; line breaks inside moves ("7…" / "Ke6"); "at your rating" on the landing (ADR 0008 removed levels); no tab titles.
5. **The daily loop.** A returning learner has no one step to what's due ("Start learning" opens Explore); the session end's next step is a small link; no way to switch openings from the study page; no first-run choice of side and opening.
6. **What's missing** (the owner's last question): settings, keyboard shortcuts, a screen-reader line for the opponent's move, a credits page, a phone layout for Practice, an install/offline mode, a dark theme that follows the system, review across openings, typing a move, an Analyse link, right-click marks, model games; and three product questions (review reminders, choosing your own repertoire move, more piece sets).

## Solution

One design foundation first, then each page made card-less with its layout fixed in the same ticket, then the board, the daily loop, phones and speed, and the bigger features.

1. **A foundation** (ticket 01): one type scale (11/12/13/14/16/20/24/28/34/44/64, plus 52/68 on the landing), three weights, spacing (4…96), radius (board 4, control 8, overlay 12, pill 999) and shadow tokens (board, pop, segment); one number rule (headline numbers in the serif face, numbers in rows and inline in Inter with tabular digits; decisions #8); one chip, one segmented control, one overlay style; the side marker as the king of your colour in place of the bordered square that reads as a checkbox; one page background, grid and board frame; contrast, aliases, dead CSS; an axe check per route and an `npm run shots` capture script for before/after images. Values change; no page is restyled card-less here.
2. **Card-less, page by page, with its layout fixed** (tickets 02, 05–10, 11): lines, spacing and type in place of boxes, following the card-less rules in `plan.md` ("The card-less system in full"). Practice keeps its look; its result moves off the board into the foot (ADR 0015) and survives a bot game. Explore holds at laptop sizes, tablets and phones. The landing, gallery, Progress (the template), My Games, Profile and the bot game (moved onto Practice's shell) follow.
3. **Board feel** (tickets 12–14): legal-move dots and a check glow; board colours from tokens with four presets; a focus ring and no dead Tab stops; synthesised board sound (ADR 0016; decisions #7) from three panels only; one gear in the study pages' header with Sound and Board (decisions #6), stored on the device.
4. **The daily loop** (tickets 15–18, 23, 30): the opponent's move read to screen readers; a Credits page; "Review · N due" everywhere a learner starts; the session end's one action on Enter; "Punish it"; an opening switcher; a "?" sheet with H/S/F/M; a first run that asks side, then opening, then starts Practice; at a session end with nothing left due here, "Next: {opening} · N due"; and a session's New moves follow the daily goal, so a first session reaches it (ADR 0012 addendum).
5. **Phones, speed, install, dark** (tickets 19–22): a phone Practice with a short header and a bottom action bar (ADR 0017); the entry chunk split so the landing doesn't download the study app, React Flow or Supabase, with a board-shaped loading shell; an installable PWA where Practice works offline once an opening was opened; a dark theme that follows the system (ADR 0018).
6. **Bigger features** (tickets 24–26): type a move with "/", an Analyse link to Lichess, right-click circles and modifier arrow colours; model games with "Guess the move" (ADR 0019); two more permissively licensed piece sets from lila, chosen in the gear.
7. **Docs and baselines last** (ticket 29), once the look settles. The owner skipped review reminders and choosing your own repertoire move for this pass (tickets 27 and 28, wontfix).

## User Stories

1. As a learner, every page looks like Practice: no boxes around ordinary content, one type scale, numbers that line up, so the app feels like one calm product.
2. As a learner, I can tell my side at a glance from a small king of my colour, not a box that looks like an unchecked checkbox.
3. As a learner finishing a line, I read "7 of 8 clean" in the foot beside Review · Play on · Next, and the board's back rank stays visible.
4. As a learner who slipped once, the result reads in a neutral tone, not as an alarm; only a line with no clean move reads in the danger tone.
5. As a learner who leaves a bot game, I come back to the same result, cues and slip marks I left.
6. As a learner who tries a playable but worse move, the line doesn't contradict itself ("not quite" and "also playable").
7. As a learner on a 1366×650 laptop, Practice's foot and Why note stay in view, and a toast never covers them.
8. As a learner, a move name never breaks across two lines.
9. As a learner on a 820px-wide window, the header's links never overlap the opening's name, and each tab has a title I can find.
10. As a visitor while the account service is down, signing in says "Accounts are offline right now" instead of a browser error page.
11. As a learner on a laptop, Explore's board is big enough to read, the replies under it are readable, and the note is in view; on a tablet the tree is a tab; on a phone Explore is one column and never crashes.
12. As a visitor on a phone, the landing, the gallery and the bot game fit the screen without sideways scrolling.
13. As a visitor, the landing's openings strip shows White's or Black's openings by a toggle, and its copy doesn't promise "at your rating".
14. As a visitor, the gallery's stage plays quickly, its knights look like knights and its reply cards never overlap.
15. As a learner, Progress is one centred column of ruled rows under a summary band.
16. As a player, My Games reads as open sections under hairlines with one tinted band for my costliest habit; on a phone the games are rows, not cards.
17. As a player, Profile keeps my player card as its one object; the sites sit in open columns; nothing on the page shows made-up numbers.
18. As a learner who plays on from a line, the bot game looks and works like Practice, on a phone too, and still shows the engine's licence, the result, the score and the worst move.
19. As a learner, picking a piece shows where it can go, and a king in check glows.
20. As a learner, the board makes a soft knock when a move lands (a heavier one for a capture, a tick with check), a low thud on a wrong try and a short chime at a line's end; decorative boards stay silent.
21. As a learner, one gear in the study header turns sound off and picks a board colour; my choice stays on this device and applies to every board.
22. As a keyboard user, I see where focus is, I don't tab through 16 pieces I can't move, and I can jump to the controls.
23. As a screen-reader user, I hear what the opponent played before "Your move".
24. As a learner, a Credits page names whose pieces, fonts, engine, sounds and data the app uses.
25. As a returning learner, "Review · N due" takes me straight into Practice on the opening with the most due.
26. As a learner at a session's end, the one next step is a clear button that Enter presses; when nothing is due here but something is due elsewhere, it takes me to that opening.
27. As a learner starting a punish, the foot says "Punish it".
28. As a learner, I can switch openings from the study header, and "?" lists the keys of the screen I'm on; H hints, S skips, F flips, M mutes.
29. As a first-time visitor, "Start learning" asks my side, then shows that side's openings as boards, then starts Practice.
30. As a learner on a phone, Practice has a short header, the board fills the width and the buttons sit at the bottom within thumb reach.
31. As a visitor on a slow phone, the landing paints without downloading the study app, and an opening loads behind a board-shaped placeholder.
32. As a learner, I can install chesster and keep practising an opening I've opened while offline.
33. As a learner whose system is dark, the app is dark too.
34. As a learner, I can type a move after "/", open a position on Lichess's analysis board, and mark squares and arrows with the right mouse button.
35. As a learner, I can replay a master game in my opening and guess my side's moves.
36. As a learner, I can pick one of two more piece sets in the gear, and every board uses it.
37. As a new learner, my first session introduces as many New moves as my daily goal, so I can reach the goal in one sitting.

## Acceptance Criteria

- Practice at 1440×900 looks as it does today, except the result in the foot (ticket 02) and the side marker (ticket 01).
- No page outside the overlays and the Profile player card draws a bordered or shadowed box around ordinary content; `App.css` has no `.progress-card` / `.games-card` rule (tickets 08, 09).
- One `:root` token block (plus the `data-board` and dark overrides); every `font-size`, `border-radius` and `box-shadow` in `App.css` reads a token (ticket 01's style test).
- Explore at 1366×650: the board is at least 430px, every reply's SAN reads in full, the note is in view; at 390px it renders in one column with no error (ticket 05).
- The landing, gallery, Practice, the bot game, Progress, My Games and Profile have no sideways scroll at 390×844.
- The header's items never overlap at 740, 820 and 900px; every route sets `document.title`.
- The axe check passes (no serious or critical violations) on every route, in light and (ticket 22) dark.
- A board sound plays only from Practice, Explore and the bot game, only when the moves grow by one ply, never while muted; nothing plays on the landing, gallery, dialogs or profile.
- The landing's entry chunk no longer includes the study app, React Flow or Supabase (sizes before and after recorded in ticket 20).
- Practice works offline after an opening was opened once (ticket 21).
- `npm run lint && npm test && npm run build && npm run e2e` green after every ticket.

## Implementation Decisions

- **Binding calls**: `decisions.md` (the owner's answer, calls 1–15, and the owner's answers to the four product questions: the New allowance follows the goal (ticket 30), two piece sets (ticket 26), no reminders (28) and no own repertoire move (27) for now). Tickets cite them by number ("decisions #2"). Do not repeat or reopen them here.
- **Order and conflicts** (decisions #1): ticket 01 rewrites values across `src/App.css` and goes first, alone. A page's layout fix and its card-less pass are one ticket, so two tickets never restyle the same section. Tickets that share a file (`PracticePanel.tsx`, `GamePanel.tsx`, `Root.tsx`, `App.tsx`) are ordered by their blocking edges; where two unblocked tickets touch one file (11 and 15 on `GamePanel.tsx`), the later one rebases.
- **The plan's verifier corrections win** over the plan's items (for example 1.6: let the wide shell scroll or reserve four note lines, not a two-line note; 2.1: the lever is height; 3.5: `inert` only on display boards).
- **Before/after**: every ticket that changes how a page looks runs `npm run shots` (ticket 01) before and after on its routes and lists both folders in its As built, for the owner.
- **New ADRs** use the numbers their ticket names: 0015 the line's result in the foot (02), 0016 board sound (13), 0017 the phone Practice header (19), 0018 the theme follows the system (22), 0019 model games (25); and an addendum to ADR 0012, the New allowance follows the goal (30).
- **Docs** (decisions #14): tickets don't edit `CLAUDE.md`, `CONTEXT.md` or `docs/BACKLOG.md`; each records an "## As built" section in its own ticket file; ticket 29 brings the docs up to date from them.
- **E2E in parallel** (decisions #15): `playwright.config.ts` reads `E2E_PORT`; each ticket runs its suite on port 5300 + its number (`E2E_PORT=5307 npm run e2e` for ticket 07).
- **The owner's taste** applies to every ticket: a calm look; minimal UI text (short titles, no description lines under sections or charts); no div cards (lines, spacing and type instead); Practice at 1440px is the template.
- **Unchanged rules** (`CLAUDE.md`): plain CSS in `src/App.css`, colours as tokens on `:root` only (the exception: `src/gallery/stage/colors.ts`), motion respects `prefers-reduced-motion`, extensionless imports, function components with named exports, state in `App`/`Root` passed down, resets by `key`, never `react-dom/server`, no CSS frameworks or state libraries.

## Testing Decisions

Seams (pre-agreed; each ticket names its own):

- **Vitest, pure modules only** (`node` environment, `*.test.ts` beside the module): helpers such as the result's tone and text, `destinations()`, `moveSound()` / `stepSound()`, `parsePrefs()`, the review target and next-due opening, the typed-move parser, the Lichess analysis URL, the friendly account error text, the card layout of the gallery stage, the stage timeline, and the style test that reads `src/App.css` as text (as the data tests read JSON). No React Testing Library, no jsdom.
- **Playwright, behaviour and layout** (`e2e/*.spec.ts`, Chromium only, the fake Supabase from `e2e/fakes/account.ts`, the scripted engine from `e2e/fakes/engine.ts`): what a learner sees and does, at the viewports each ticket lists (1440×900, 1366×650, 1280×600, 1100×800, 820/740/900 for the header, 390×844 for phones), with `reducedMotion: 'reduce'` where motion would make it flaky. Sound is checked with a fake `AudioContext` installed by `addInitScript`. The dark theme with `colorScheme: 'dark'`.
- **Accessibility**: `@axe-core/playwright` per route (ticket 01), failing on serious or critical violations; later tickets keep it green.
- **Visual baselines**: none asserted while the look changes (decisions #9); `npm run shots` writes images to a git-ignored folder for review. Ticket 29 adds asserted baselines for the settled screens.
- Existing assertions that a ticket's change makes false are updated in that ticket (for example `practice-done-chip` in `e2e/app.spec.ts`, "Start learning" in `e2e/header.spec.ts`, the `consequence.test.ts` texts).

## Out of Scope

From the plan's "What to skip":

- Copying Lichess or Chess.com sounds (licences); Howler, use-sound or Tone.js; sound in `Board` or on decorative boards; sound settings in the progress record; separate sounds for your move and the opponent's, for Hint, Skip, toasts or the ring; a volume slider; a "reduced sound" media query.
- Two header icons (one gear only, and only on the study pages).
- Taking your own pieces out of the Tab order (they are the keyboard path); reordering the DOM.
- Treating 'playable' as equal (ADR 0014); reopening the New-move rings (ADR 0013).
- Confetti on every line or by default; premoves; zen mode; a resize handle; 3D boards; sliders; 40 piece sets; a coordinates setting; a speed setting; intro pop-ups and coach marks; haptics.
- chessground (GPL-3.0) and Lichess board image files (AGPL).
- An in-app theme toggle (the theme follows the system; decisions #13).
- Removing surfaces from overlays or the Profile player card.
- Using Lichess's check and victory sounds as a model (they are silent links).
- Review reminders and choosing your own repertoire move: the owner's answer is "skip for now" (tickets 27 and 28, wontfix; ADR 0004 and ADR 0009 stand).

## Tickets

Order: 01 first and alone. Then 02–08 in parallel where their files allow (02, 05 and 08 touch different pages; 03 and 04 are small), then the rest by their edges. 27 and 28 are wontfix for this pass; 29 is last.

| # | Ticket | Blocked by | Size |
|---|---|---|---|
| 01 | [Design foundation](issues/01-design-foundation.md) | — | L |
| 02 | [Practice: the result in the foot, and the foot that fits](issues/02-practice-result-and-foot.md) | 01 | M |
| 03 | [The header fits, and every tab has a title](issues/03-header-fits.md) | 01 | S |
| 04 | [Accounts offline](issues/04-accounts-offline.md) | 01 | S |
| 05 | [Explore: holds at every size, card-less](issues/05-explore.md) | 01 | L |
| 06 | [Landing: breakpoints, both sides, card-less](issues/06-landing.md) | 01 | L |
| 07 | [Gallery: phones, card-less stats, a quicker stage](issues/07-gallery.md) | 01 | L |
| 08 | [Progress: the card-less template](issues/08-progress.md) | 01 | M |
| 09 | [My Games: card-less, and the game dialog's chrome](issues/09-my-games.md) | 01, 04 | L |
| 10 | [Profile: card-less around the player card](issues/10-profile.md) | 04 | M |
| 11 | [The bot game on Practice's shell](issues/11-bot-game-shell.md) | 02 | L |
| 12 | [Board basics: dots, check, colours, focus](issues/12-board-basics.md) | 05 | M |
| 13 | [Board sound](issues/13-board-sound.md) | 02, 05, 11 | L |
| 14 | [The settings gear](issues/14-settings-gear.md) | 03, 12, 13 | M |
| 15 | [Screen readers hear the moves; a Credits page](issues/15-screen-reader-and-credits.md) | 02, 03 | M |
| 16 | [The daily loop: Review · N due, one action, Punish it](issues/16-daily-loop.md) | 02, 06, 08 | M |
| 17 | [Opening switcher and shortcuts](issues/17-switcher-and-shortcuts.md) | 14 | M |
| 18 | [First run: side, then opening, then Practice](issues/18-first-run.md) | 16 | M |
| 19 | [Phone Practice](issues/19-phone-practice.md) | 02, 03, 11, 14 | L |
| 20 | [Split the entry chunk; a board-shaped loading shell](issues/20-entry-split.md) | 03, 15, 18 | M |
| 21 | [Installable, with offline Practice](issues/21-pwa.md) | 20 | M |
| 22 | [Dark theme that follows the system](issues/22-dark-theme.md) | 05, 06, 07, 08, 09, 10, 12 | M |
| 23 | [Review across openings](issues/23-review-across-openings.md) | 16 | M |
| 24 | [Board extras: type a move, Analyse, right-click marks](issues/24-board-extras.md) | 12, 17 | M |
| 25 | [Model games: Guess the move](issues/25-model-games.md) | 02, 11 | L |
| 26 | [More piece sets](issues/26-piece-sets.md) | 14, 15 | M |
| 27 | [Choose your own repertoire move](issues/27-own-repertoire-move.md) | — (wontfix) | L |
| 28 | [Review reminders](issues/28-review-reminders.md) | — (wontfix) | L |
| 29 | [Docs and visual baselines](issues/29-docs-and-baselines.md) | 01–26, 30 | M |
| 30 | [New moves per session follow the daily goal](issues/30-new-moves-follow-goal.md) | 16 | S |

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
