# chesster: UI/UX plan (2026-12-13)

Repo root: `/Users/davidboktor/code/chess`. Code paths below are relative to it. Inputs: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/research.json` (five reports, cards, sound, cardless, competitors and sweep, plus the critic, whose corrections override the reports) and `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/chrome-walk.md`. Screenshots are under `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/{sweep,cards,cardless,competitors,critic}/shots/`.

## Diagnosis

What holds chesster back most is that its pages don't match each other, more than any one bad screen. Practice is calm and has no cards, but every other page puts similar items in faint boxes: 35 card rules, 24 boxes on My Games alone, borders at 1.25–1.33:1, all built from 25 font sizes and 19 radii with no spacing scale, so the app looks like a template. Next to every leading app the board feels silent and bare: no sound, no legal-move dots, no check highlight, no settings, and a focus ring removed on purpose. Several layouts break at common sizes: Explore at 1366×650 (board 370px, chips read "3…") and on phones (board 0px, then a crash), the landing, gallery and bot game on phones, and the header between 721 and 1000px.

## Conflicts resolved

| Conflict | Choice | Why |
|---|---|---|
| Where sound plays from | A `useMoveSound` hook in PracticePanel, ExplorePanel and GamePanel only, never in `Board` | `Board` also renders GameDialog, StageViews, BookBody, EngineShowcase and ProfileSignIn, and several loop on timers. A sound plays only when the moves grow by exactly one ply. |
| Where the sound setting lives | One guarded localStorage key, `chess-tree:prefs` (`{sound, board}`) | The progress record merges into the account, so muting a phone would mute the laptop, and the record must stay version 1. The board theme shares the key. |
| Replay volume | Replay plies at about 0.4 gain, the fork's new reply at full volume | The critic took the sound report's design. If it sounds busy on the first listen, fall back to the stop ply only. |
| Mute and settings, with no room in the header | Fix the 721–1000px collision first, then one icon-only gear built into `SiteHeader` (far right, every page) with Sound on/off and Board swatches; M toggles sound | One icon, not a speaker plus a gear. Built into SiteHeader, it keeps the one header geometry that `e2e/header.spec.ts` checks. The board colour applies on every page that has a board, so a site-wide gear fits. No slider: the device has one. |
| The result chip's place | Off the board, into PracticeFoot's left slot, next to Review · Play on · Next. Success when all clean, neutral with slips, danger only for 0 clean. **Owner call.** | The chip hides the back rank of the position just played (the queen and king in the sweep shot). The foot is already Practice's feedback slot, and a neutral tone matches easier-learning's neutral slip. It reverses practice-fork decisions.md:68 and :76. |
| Type scale | The cards report's scale: 11/12/13/14/16/20/24/28/34/44/64 (52/68 landing only) | It keeps every heavily used size (13 ×60, 12 ×40, 14 ×35, 11 ×13), so it changes the least while cutting 25 sizes to 11. |
| Spacing and radius | 4/8/12/16/24/32/48/64/96; radius 4 (boards) / 8 (controls) / 12 (overlays) / 999 (pills) | A merge of both proposals. The rule "gap between groups ≥ 2× gap inside" does the grouping. |
| Number style | Inter 600 tabular-nums for every number, 34 headline / 24 inline, label above; serif for names and titles only | Practice, the template, already does this (serif line name, sans "8 of 20 today"). Tabular digits line up in rows and don't jitter as the analysis fills in. |

## Batches

| # | Batch | Items | Size | Owner calls |
|---|---|---|---|---|
| 1 | Bugs and wrong text | 10 | all S | result chip (1.3) |
| 2 | Layouts that hold at real sizes | 5 | all M | none |
| 3 | Board feel: sound, dots, check, keyboard, one gear | 7 | 6 S, 1 M | pick the sounds (3.2) |
| 4 | The daily loop: one step to what's due | 6 | 5 S, 1 M | allowance vs goal (4.2), first run (4.6) |
| 5 | Card-less foundation: one scale, one set of parts | 7 | S–M | none |
| 6 | Card-less, page by page | 8 | S–M | approve the Progress template (6.1), My Games' phone decision (6.2) |
| 7 | Speed, phones and install | 4 | M | phone header (7.1), PWA dependency (7.4) |
| 8 | Bigger features | 9 | S–L | most |

Why this order: batch 1 is wrong today and cheap. Batch 2 is the "looks broken" problem, and the new look has to sit on layouts that hold. Batch 3 is what you asked for by name (sound) plus the board basics every leading app has. Batch 4 is small and fixes the core review loop for returning learners. Batches 5–6 are the card-less pass: tokens and baselines first, then pages starting with the Progress template. Batch 7 is gated on an owner call (phone header) and on measurement. Batch 8 is new features.

### 1. Bugs and wrong text
1. **1.1 "0 of 0 clean" after leaving a bot game** (high, S). App unmounts PracticePanel for GamePanel (`src/App.tsx:302-313`), and `hand` is local state (`PracticePanel.tsx:182, 425`). Keep the finished line's result in App next to `completed`, and add an e2e test. Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/game-d-exit.png`.
2. **1.2 Header collision at 721–1000px** (high, S). `.nav-link` nowrap, centre slot on a second row from 1000px, title ellipsis, overlap checks in `e2e/header.spec.ts` at 740/820/900. Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/header-820-practice.png`.
3. **1.3 The result chip covers the back rank, and one slip reads as an alarm** (medium, S). The result moves to the foot's left slot with a neutral tone for slips, and the fork labels move to the square's edge. **Owner call** (reverses practice-fork decisions.md:68, :76). Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/practice-d-g-end.png`.
4. **1.4 "not quite … also playable"** (medium, S). Reword only `consequence.ts:73` and keep the slip (ADR 0014). Make CLAUDE.md's "never the taught move" cite ADR 0013.
5. **1.5 A paused backend sends sign-in to a raw browser error** (medium, S). Check that auth answers before redirecting, show "Accounts are offline right now", and replace raw errors with short text (`session.ts:69-79`, `ProfileSignIn.tsx:164`, `GamesPage.tsx:131`).
6. **1.6 Practice's foot below the fold at 723px** (medium, S). Size `--drill-board-size` from a two-line foot and cap the Why note at two lines.
7. **1.7 The goal toast covers the foot** (low, S). Toasts move to the top, under the header, on every page.
8. **1.8 Line breaks inside moves** (low, S). Nowrap move tokens and U+2011 in "c‑file".
9. **1.9 Landing copy** (low, S). "at your rating" goes (ADR 0008), and the strip headed "both sides" gets the White/Black toggle.
10. **1.10 Tab titles** (low, S). `document.title` per route.

### 2. Layouts that hold at real sizes
1. **2.1 Explore at laptop sizes** (high, M). When the board is height-limited, cap the tree column; give chips a min-width that fits the SAN; keep the note in view; add Playwright checks at 1440×780, 1366×650 and 1280×600. Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/critic/shots/explore-1366x650.png`.
2. **2.2 Explore on tablets and phones** (high, M). Clamp the board, never render it at 0px, a Tree tab at ≤1180px, one column at ≤760px, and a styled ErrorBoundary that tells the truth. Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/crash-390.png`.
3. **2.3 Landing breakpoints** (high, M). At ≤1100 and ≤760px; no sideways scroll (scrollWidth is 931 at 390px today).
4. **2.4 Gallery on phones** (high, M). Stage stacked over the stats; "Drag to look around" on touch; at 1100×800 the fifth card and the CTA stay in view.
5. **2.5 Bot game on Practice's shell** (high, M). Fixes the missing board at 390px and removes four nested boxes.

### 3. Board feel
1. **3.1 Legal-move dots and a check highlight** (high, S). A pure `destinations()` helper, squareStyles, and tokens `--dest-dot`, `--dest-capture`, `--check`.
2. **3.2 Board sound** (high, M). Full plan below. **Owner call:** listen and pick the files, or record your own pieces.
3. **3.3 One settings gear** (medium, S). Sound and Board in `chess-tree:prefs`. Depends on 1.2. If it doesn't fit one row at 390px, that is an owner call.
4. **3.4 The board reads the square tokens; four presets** (medium, S). `lightSquareStyle` / `darkSquareStyle` from tokens, `data-board` presets, and the gallery reads the computed tokens.
5. **3.5 Focus ring and inert boards** (medium, S). `:focus-visible` in place of `outline: none` (`App.css:1644-1646`), `inert` on boards that take no input, React Flow edges out of the Tab order, a "Skip to controls" link.
6. **3.6 Screen readers hear the moves** (medium, S). "Black played 2…Nc6. Your move."
7. **3.7 Credits page** (low, S). Pieces, fonts, Stockfish, sounds, explorer data.

### 4. The daily loop
1. **4.1 "Review · N due"** (high, S). The landing nav and hero, the Progress due total and the empty state open Practice on the opening with the most due.
2. **4.2 One clear next step at the session end** (medium, S). **Owner call:** should the allowance (10) match the goal (20)? This is tied to practice-fork owner's call 1.
3. **4.3 Opening switcher** in the study header (medium, S).
4. **4.4 '?' sheet + H/S/F/M keys**, with one shared key filter (medium, S).
5. **4.5 "Punish it"** in Punish's foot (low, S).
6. **4.6 First-run side and opening picker** (medium, M). **Owner call:** onboarding is "later" in BACKLOG.

### 5. Card-less foundation
1. **5.1** Screenshot baselines (1440×900, 1366×650, 1100×800, 390×844) and an axe pass per route, before any restyle (medium, S).
2. **5.2** Type scale and weights (high, M).
3. **5.3** Number style (medium, S).
4. **5.4** Spacing, radius and shadow tokens (medium, M).
5. **5.5** One chip (with the king glyph in place of the checkbox-like square), one segmented control, one overlay style (medium, M).
6. **5.6** One grid, one background, one board frame (medium, M).
7. **5.7** Contrast, aliases, dead CSS (low, S).

### 6. Card-less, page by page
1. **6.1 Progress**, the template (high, S). **Owner call:** approve its before/after.
2. **6.2 My Games** (high, M). **Owner call:** replaces game-analysis decisions.md:28 ("games as cards" on phones). Re-check on real data once Supabase is restored.
3. **6.3 Explore** (high, M). Prototype the board-only tree nodes first.
4. **6.4 Gallery stats** (medium, S).
5. **6.5 Profile** (medium, S).
6. **6.6 Landing** (medium, M).
7. **6.7 Practice's chapter list and empty This line** (low, S).
8. **6.8 Game dialog chrome** (low, S).

### 7. Speed, phones and install
1. **7.1 Phone Practice**: a shorter header, a bottom bar, `100svh`, safe areas (high, M). **Owner call:** breaks CLAUDE.md's one-header rule.
2. **7.2 Split the 282 KB gzip entry chunk**, with a board-shaped loading state (medium, M). Measure before and after.
3. **7.3 Gallery stage** at about 250 ms per ply, a CC0 knight model, cards spread apart (medium, M).
4. **7.4 PWA** (medium, M). **Owner call:** the vite-plugin-pwa dependency.

### 8. Bigger features (owner calls)
Review all across openings (high, L) · type a move with '/' (medium, M) · Analyse on Lichess link (low, S) · choose your own repertoire move (medium, L; amends ADR 0009) · review reminders (medium, L; reopens ADR 0004) · model games with guess-the-move (medium, L) · right-click circles and arrow colours (low, S) · more piece sets (low, M) · dark theme that follows the system (low, M; you prefer light).

## Sound in full

**Source and licence.**
- Take nothing from Lichess. Its default 'standard' set is non-free per COPYING. futuristic, nes, piano and sfx are AGPLv3+ and sound wrong for this app; lisp is CC BY-NC-SA, non-commercial only. Even 'standard' has no real check or result sounds (Check.mp3 links to Silence.mp3).
- Take nothing from Chess.com: User Agreement §2.A/B.
- Build one set of six from CC0 sources:
  - **Knocks (move, capture, check):** cut single hits from Freesound CC0 chess takes (IENBA 755250 "Chess Pieces Drop", Amatsuuu 629182, JJTaynos 733927), or record your own wooden pieces on a board with a phone, which is the cleanest option.
  - **Cues (wrong, done, end):** from Kenney Interface Sounds (CC0).
- No candidate has been listened to yet, so listening comes before choosing. Prototype first with Web Audio synthesis, which needs no files and no licence (a knock is a 3–5 ms bandpassed noise burst plus a ~150 Hz sine; a chime is two soft sines), then swap the recorded files in under the same six names.
- Credit the authors on the Credits page even though CC0 doesn't require it.

**Files.**
- move (a light knock), capture (a heavier knock), check (a knock plus a faint high tick), wrong (a soft low thud, never a buzzer), done (two soft rising notes), end (one low bell).
- MP3, mono, 44.1 kHz, about 96 kbps. Knocks at most 200 ms and 5 KB, cues at most 800 ms and 12 KB, about 40 KB in all.
- Same loudness across all six, with silence trimmed at the start.
- Imported from `src/sound/` through Vite (hashed URLs) and fetched on the first user gesture, never inside the JS bundle.

**Playback** (`src/sound/player.ts`, plain Web Audio, about 60 lines, no dependency, modelled on Lichess's `ui/site/src/sound.ts`):
- One `AudioContext({latencyHint:'interactive'})`, created lazily.
- A capture-phase primer on window (pointerdown, pointerup, touchend, mousedown, keydown) calls `resume()` with a 400 ms timeout, loads and decodes the six buffers (the promise form of `decodeAudioData`), then removes itself.
- The context is rebuilt when its state is neither running nor suspended (iOS reports 'interrupted').
- `play(name, {gain, delayMs})` starts a fresh AudioBufferSourceNode into a GainNode, at a master gain of about 0.6.
- A play is dropped, never queued, when the context isn't running. A repeat of the same name within 60 ms is dropped, and nothing plays while the tab is hidden.
- `navigator.audioSession` stays unset, so the iPhone's silent switch still mutes the app and the learner's music isn't paused.

**Rules and wiring.**
- Pure `src/sound/moveSound.ts` (Vitest): `moveSound({san, flags})` picks check > promote (falls back to capture or move) > castle (move twice, 90 ms apart) > capture (en passant included) > move. `stepSound(prev, next)` returns a sound only when next is prev plus one ply.
- `useMoveSound(moves, {quiet, landMs})` keeps the previous list in a ref and is used in PracticePanel (`drill.moves`, quiet while `replaying`), ExplorePanel (the moves up to the cursor) and GamePanel.

**Event map** (gains and delays are guesses, to tune by ear):

| Event | Sound | Gain | Timing |
|---|---|---|---|
| Your move (drop or click) | moveSound | 1.0 | at once (a dropped piece has no slide) |
| Opponent's reply (550 ms timer); the hint's auto-played move on Learning/Known moves | moveSound | 1.0 | after the 300 ms slide |
| Replay ply (260 ms per ply) | moveSound | ~0.4 | after the 180 ms slide |
| The fork's new reply | moveSound | 1.0 | as it lands after the 1000 ms hold |
| Explore forward step (→, autoplay, a one-ply branch step) | moveSound | 1.0 | after the slide |
| Line mount, Skip / takeOver, Home/End, ← back, any jump of more than one ply | none | | stepSound returns null |
| Wrong try (not also-good: where the square flashes, `PracticePanel.tsx:353`) | wrong | ~0.5 | with the flash |
| Also-good try | none | | |
| Line complete, Session done | done | 1.0 | ~350 ms after the last knock, once per line |
| Bot game over (win, draw, loss or resign) | end | 1.0 | ~400 ms after the final move |
| Hint, Skip, toasts, goal ring; landing, gallery, dialog and profile boards; hidden tab | none | | |

Under reduced motion there is no slide, so there is no delay. Reduced motion never mutes anything.

**Mute.**
- The gear in SiteHeader holds Sound on/off. The M key toggles it on study pages, and the '?' sheet lists M.
- Stored in `chess-tree:prefs` as `{"sound":"on"|"off","board":"wood"|"green"|"blue"|"grey"}`. Absent means on and wood. Access is guarded like `src/progress/storage.ts` (unavailable storage falls back to memory).
- On by default. No slider, and no "reduced sound" media query, since CSSWG #5607 has been open since 2020.

**Tests.**
- Vitest: e4 → move, exd5 → capture, en passant → capture, O-O and O-O-O → castle, Bxf7+ → check, Qxf7# → check, e8=Q → promote. stepSound returns null on mount, on a back step, on +2 plies and on another line. The prefs parser reads 'off' as muted.
- Playwright: `addInitScript` installs a fake AudioContext that logs each started buffer's name to `window.__sounds`, and `page.route` serves `**/*.mp3`. Check: a correct drop → move; a wrong drop → wrong; an also-good try → nothing; a line's end → done; Skip → no burst; Explore → then ← → one sound; mute → silence that survives a reload; landing and gallery → nothing.
- By ear: iPhone with the silent switch both ways, macOS Safari, and Chrome on a direct load of Practice (silent until the first touch, no error).

## The card-less system in full

**Rules**
1. **One page background** (`--bg`). Practice's tint and Explore's tree canvas are the deliberate exceptions, because both are workspaces.
2. **One grid:** 1180px maximum, 12 columns, 32px gutters, narrower text columns inside (Progress centred at 760).
3. **Type and space do the grouping:** the gap between groups is at least twice the gap inside a group (24px between blocks, 48 between sections, 96 on the landing).
4. **Lines, not boxes:** a 1px ink rule (`--text`) over each list or section, 1px `--border` hairlines between rows, vertical hairlines between number columns.
5. **At most one emphasis per page:** one full-width tinted band (`--surface-2`, edge to edge, no border, no radius) for the page's key item. On My Games that is the costliest habit; on the landing, the §01 tree.
6. **Surfaces only for things that float or are objects:** dialogs, popovers, the toast, the tooltip, boards, and the Profile player card. Nothing nests.
7. **One filled button per screen;** every other action is a text button, as in Practice's foot.
8. **Selection:** a 2px accent left rule or underline plus text weight, never a ring around a box.
9. **Empty states:** a heading, at most one line and one button, on the page. An empty section collapses to one muted line.
10. **Borders only on inputs.** The segmented control is the borderless `.games-segmented`.

**Tokens** (on `:root`, alongside the existing colour tokens)
- Type: `--fs-11 12 13 14 16 20 24 28 34 44 64`, plus 52 and 68 for the landing only. Weights 400/500/600, with `strong, b, h3 {600}`. Roles: H1 44 serif (34 on phones), H2 34 serif (28 on phones), H3 16/600, eyebrow 11/600/.08em uppercase, body 14, meta 13 muted, micro 12.
- Numbers: Inter 600, `font-variant-numeric: tabular-nums`, 34 headline and 24 inline, label above in the eyebrow style.
- Spacing: `--space-1…9` = 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Radius: `--radius-board 4`, `--radius-control 8`, `--radius-pop 12`, `--radius-pill 999`.
- Shadows: `--shadow-board`, `--shadow-pop`, `--shadow-segment`. The six '0 8px 24px' variants and `--shadow-md` are retired.
- Colour: no new hues for the system. Alias the duplicates, fold the three `:root` blocks into one, and give `--border-strong` about 3:1 where it carries meaning. The new board tokens (`--dest-dot`, `--dest-capture`, `--check`) arrive in batch 3.

**Per-screen treatment**

| Screen | Today | Card-less |
|---|---|---|
| Progress (template) | 2 cards + 1 per opening, left-aligned 760px column, dense stat line | Centred column; summary band "12 of 20 · streak \| 16 due" (due links to Review); opening rows under AS WHITE / AS BLACK with an ink rule, serif name, accent due count, 6px segmented bar, Practise as a text link; Reset as a quiet text button |
| My Games | 24 boxes on the Book stage, cards inside cards | Status as a meta line; the stage strip as tabs topped by a stage-colour rule; the opening list with a left accent rule; KPI rows with vertical hairlines; the habit as the one tinted band; charts on the page under hairlines; hotspots and blunders as hairline rows; the table without a frame |
| Explore | Shadowed note card, chip cards, card per tree node, boxed step buttons | Note as plain text under a hairline; replies as one ruled text row with share bars; nodes as bare mini boards (prototype first); bare step icons; material as '+2 ♞' |
| Gallery | 4 stat tiles plus a readiness box | 2×2 grid split by a hairline cross; readiness as one line with its bar; Study as the one filled button |
| Landing | 14 cards and 14 pills; inset tree box; white board mats | §01 as a full-width tinted band; boards shown alone; openings as a museum-label strip; plain eyebrow |
| Profile | Site tiles, rating chips, perk pills, inbox box | The player card stays; sites in two open columns under ink rules; ratings as text rows; perks and the inbox notice as single lines |
| Practice | 0 cards (the chapter list keeps popover styling in the panel) | Chapter list as a plain indented list at ≥1100px; This line hidden until the first move |
| Overlays | Two dialog styles, r6–r16 | One `--radius-pop` + `--shadow-pop`; game dialog with a text-link Lichess and a bare × |
| Header chips | 11 chip kinds, 4 radii, 3 border styles | One chip (r999, tinted, no border); side marker as the king of your colour |

## Owner calls, collected
1.3 the result chip off the board, neutral tone · 3.2 pick or record the sounds · 3.3 only if the gear doesn't fit at 390px · 4.2 allowance vs goal · 4.6 first-run picker now? · 6.1 approve the Progress template · 6.2 My Games' phone decision replaced · 7.1 phone header collapse (CLAUDE.md) · 7.4 PWA dependency · 8.x each feature.

## What to skip
- Copying Lichess or Chess.com sounds (licences).
- Howler, use-sound or Tone.js.
- Sound in `Board` or on decorative boards.
- Sound settings in the progress record.
- Separate sounds for your move and the opponent's, sounds for Hint/Skip/toasts/ring, a volume slider.
- Two header icons.
- Taking pieces out of the Tab order (they are the keyboard path).
- Reordering the DOM.
- Treating 'playable' as equal (ADR 0014).
- Reopening the New-move rings (ADR 0013).
- Confetti on every line, or by default.
- Premoves.
- Zen mode.
- Resize handle, 3D boards, sliders, 40 piece sets, a coordinates setting.
- A speed setting.
- Intro pop-ups and coach marks.
- Haptics.
- chessground (GPL-3.0).
- Lichess board image files (AGPL).
- An in-app theme toggle.
- Removing surfaces from overlays or the player card.
- Using Lichess's check and victory sounds as a model (they are silent links).

## Sources
- Research files: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/research.json` (cards CA0–28, sound SO0–11, cardless CL0–12, competitors CO0–18, sweep SW0–18, critic C0–17), `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/chrome-walk.md`, `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/scale.txt`, `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/audit.json`, `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/cardless.css`, `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sound/lila-COPYING.md`.
- Repo: `docs/adr/0004`, `0008`, `0009`, `0011`–`0014`; `.scratch/practice-fork/decisions.md`; `.scratch/practice-chapters/decisions.md`; `.scratch/easier-learning/decisions.md`; `.scratch/game-analysis/decisions.md`; `docs/BACKLOG.md`.
- Design: NN/g cards and gestalt proximity; Appian on avoiding clutter; Linear's 2026 refresh notes; Duolingo's tabs redesign; Refactoring UI; Apple HIG dark mode; WCAG 2.2 non-text contrast.
- Sound: lila COPYING.md, `ui/site/src/sound.ts`, `public/sound/standard` listing; the Chess.com User Agreement; Kenney Impact and Interface Sounds (CC0); Freesound CC0 chess search; MDN Autoplay and OfflineAudioContext; the Chrome autoplay blog; CSSWG #5607; WebKit bug 237322; caniuse mp3/ogg/opus.
- Competitors: Lichess analysis, the dasher panel, preferences.xml; Chessbook's tutorial and the 64squares review; Chess.com support articles (legal-move dots, board and pieces, sound, haptics, Game Review); chessentials' Chessable review.
- Libraries: react-chessboard 5.12.1 dist (KeyboardSensor, default square colours, 25px keyboard step), chessground (GPL-3.0), vite-plugin-pwa (MIT), canvas-confetti (ISC), Wikimedia's cburnett licence page.

## The verifier's corrections (read with each item above)

- **1.1 (fix)**: The bug is real. App renders GamePanel in place of PracticePanel, and on Leave the panel remounts with `hand` = [], so the result reads "0 of 0 clean" in the success tone, This line loses its cues and slip mark, and Why is gone (game-d-exit.png against practice-d-g-end.png). Drop the alternative "keep PracticePanel mounted under the game": its 2.2 s NEXT_LINE timer and Enter handler would still advance the session while the game is on screen. Instead, extend CompletedLine (leafId, slips) with the hand list. The remount also restarts the 2.2 s auto-advance, so the e2e must read the result straight after Leave. Effort S is honest.
- **1.2 (fix)**: Measured on master. Study page: Progress overlaps Italian Game at 740, and My Games overlaps it at 740, 820 and 900. Gallery: My Games overlaps White/Black at 740 and 820. On the study page "My Games" wraps to two lines (34px) from 740 up to 1000. The nowrap and second-row fix is right. What it misses: a second row makes the header taller than --header-h (64px), and --board-size, --drill-board-size and --practice-board-size all subtract that value. Set --header-h inside the new ≤1000px media query too, or the board columns overflow by one row. Also drop the claim that this makes room for the gear (see 3.3: at 390px it doesn't).
- **1.3 (fix)**: The tone problem and the chip covering the board are real (practice-d-g-end.png; in that position only the queen is covered, the king is on e6). Three corrections. (a) The left slot is not empty at a line's end: below 1100px it shows the LineStrip, and with Why open it shows the note. Say which wins, for example the result replaces the LineStrip and gives way to an open note. (b) Handle m = 0: a line where every move plays itself, for example after Review anyway on settled lines, would read "0 of 0" and get the danger tone under the new rule. (c) Drop or re-evidence the fork-label part. The cited shot advance-d-3-line2-yourmove.png shows Session done, not the fork labels, and label placement is a recorded decision (practice-fork decisions, As built ticket 04). The owner call is right: decisions :68/:76 are agent two-way doors, but the chip on the board was the approved prototype's.
- **1.4 (fix)**: The copy fix holds: "a3 not quite" over "a3 is also playable." contradicts itself, and keeping the slip follows ADR 0014. Drop the CLAUDE.md half: on master the Cues and hints line already cites ADR 0013 and describes the New-move rings. Its remaining "never the taught move" is about the text and is still accurate. Add the tests that must change: consequence.test.ts:32-34, :94, :103.
- **1.5 (fix)**: The problem is real: signInWithGoogle redirects with no check first. Impact is low, not medium: it only happens while the free project is paused, which David accepted until launch. Run the health probe when the Google button is pressed (and on email submit), not on every Profile or My Games load, which would add a request to each visit. The raw email error is ProfileSignIn.tsx:27-28, not :164 (that line is the Google button). The fake needs a per-test switch to answer the probe with 503.
- **1.6 (fix)**: Measured, and the diagnosis needs correcting. Hint, Skip and Next stay inside the viewport at 1440×723, 1366×650 and 1280×600 because the foot is top-aligned, so the proposed test would pass today. An also-good try grows the left slot to 48px, which fits in 56. What breaks is the Why note's text: 1.e4's 131-character note ends 16px past the shell at 1366×650 and 36px past it at 1280×600. That tail can't be reached because `.practice-shell[data-wide]` has overflow: hidden. Over all 2,842 notes the median is 122 characters, p90 139 and the max 170, so about half overflow at 1366×650. A two-line scrolling note would cut most notes. Instead, let the wide shell scroll (overflow: hidden auto) and/or reserve about 4 note lines (foot 80px, so 172px in place of 156). The test should check the foot's bottom against the viewport with the longest note.
- **1.7 (holds)**: From the CSS: the toast (bottom 24px, about 40px tall) covers the foot at 1366×650 (586-626 over a foot at 570-626) and also at 1440×900. Toasts only come from Practice reviews (goal reached, opening Known), so at the top centre they cover only the static line name for 4 s. No decision fixes the toast's place.
- **1.8 (holds)**: Seen in practice-d-g-end.png: the session row breaks as "Fried Liver Attack · 7…" / "Ke6". Line breaking allows a break after U+2026, so a nowrap span per move token is the right fix. The fontsource Latin subset includes U+2011.
- **1.9 (fix)**: The "at your rating" copy fix holds (ADR 0008). The White/Black toggle on the strip contradicts the specs: black-side story 42 and black-openings story 27 keep the strip White-only "so the landing stays simple and picking a side happens in the gallery". Either make it an owner call, or fix the copy only by changing the strip's heading. .tree-showcase already has justify-content: center; the offset comes from the tree's own layout width (and the empty bottom), so it is a small fix in treeLayout.
- **1.10 (fix)**: No title is set today. But Explore/Practice is App state (ModeToggle calls setMode), not a route, so Root's route switch can't produce "· Practice ·". Set the study title in an effect in App keyed on config.name and mode, and the other pages' titles in an effect in Root, never during render.
- **2.1 (fix)**: The problem is real (board 370px and chips reading "3…" at 1366×650). The mechanism is wrong. --board-size is limited by height (100vh − 280px, which is 370px at 650), so capping the tree column's width can't make the board bigger. The lever is height: take the note (104px minimum plus its 14px gap) out of the board column when the window is short, for example into the moves column. Only then is the ≥430px target reachable. `.study` already scrolls (overflow-y: auto). Chip min-widths don't fit five columns in about 406px: hide the share % or let the chips wrap instead.
- **2.2 (fix)**: The scope is overstated. The width term 100vw − 708px reaches 0 at about 708px and below, which is the only place it crashes (390). At 760 the board is about 56px and at 1000 about 296px with truncated chips, but neither crashes (sweep probe-crash_timing.txt, crash-1000.png). The fixes are right. Keep "Couldn't load this opening." for real chunk failures (LoadError) and give render errors their own fallback. M is light given the tree drawer (React Flow needs a refit when it opens).
- **2.3 (holds)**: The landing CSS has no width breakpoints at all: 120px padding, 1fr 560px and 520px 1fr columns, five strip columns of 200px boards. scrollWidth is 931 at 390, confirmed again by my run. Effort M is fair.
- **2.4 (fix)**: The stacking and the broken layout are real (gallery-white-s-1.png). "Drag to look around" would be untrue: the stage only reads pointermove/pointerleave (Stage.ts:179), a touch drag with the default touch-action pans the page (pointercancel), and touch-action: none would break the scroll stepping between openings. Hide the hint under (hover: none) / (pointer: coarse). The 1100×800 card and CTA part is unverified.
- **2.5 (fix)**: The problem is real: --practice-board-size is 100vw − 388px, about 2px at 390. Moving onto Practice's shell is fine (practice-fork recorded the old layout as out of scope, a two-way door). But the plan drops required content. Gamification spec story 30 keeps the engine's licence and source link visible on the game screen (GPL-3.0). The result title ("You won"), the score (pawns lost per move, blunders, the worst-move board), the no-engine and error messages and the material rows each need a visible home. Only the turn status should move to the hidden live region.
- **3.1 (holds)**: There are no dots and no check highlight today. onPieceDrag exists in react-chessboard 5.12.1. One implementation note: `paint` merges by spreading, so a dot set as `background` would wipe LAST_MOVE or SELECTED, and a capture ring set as boxShadow would wipe the hint RING on the same square. Draw the dots as backgroundImage layers.
- **3.2 (holds)**: The design is right: hooks in the panels, not in Board, which also renders GameDialog, StageViews, EngineShowcase and, through BoardPair, BookBody. One evidence error: ProfileSignIn uses AnimatedBoard, not Board, and that is another reason not to put sound in a shared board. The first replay sounds on a Practise link come before any user gesture and are dropped until the AudioContext resumes; that is acceptable. "On by default" is a product default the owner should confirm alongside the six sounds.
- **3.3 (fix)**: Measured at 390: the gear doesn't fit, so the owner call is triggered, not conditional. On #/progress the account chip ends at x 378 (only the 12px padding is left), and a 32px gear plus its 12px gap would push header-end to a second row, breaking CLAUDE.md's one row at 390. On the landing the chip already sits on a second row beside Start learning; on Practice it is on the third row. Options: put the gear only in the study pages' end slot, where sound and board matter, or let David pick what gives way. The prefs key design holds.
- **3.4 (fix)**: True: Board passes no square colours, and react-chessboard's #B58863/#F0D9B5 only happen to match the tokens. The coordinates are hard-coded too (darkSquareNotationStyle/lightSquareNotationStyle default to the same hexes), so pass those through the tokens as well or the presets show wood-coloured labels. If the stage reads the computed tokens, update CLAUDE.md's colors.ts exception.
- **3.5 (fix)**: The focus-ring part holds (App.css:1644-1646). `inert` also blocks pointer input. Explore's board keeps right-drag arrow drawing on (allowDrawingArrows defaults to true and ExplorePanel doesn't turn it off), and 4.4 even documents right-drag arrows. Use inert only on GameDialog, StageViews and EngineShowcase (EngineShowcase already sets allowDrawingArrows: false). For Explore, take the pieces out of the Tab order another way, or decide that the arrows go. The opponent's 16 dead Tab stops in Practice remain either way.
- **3.6 (fix)**: The gap is real, but this is not "a string change only". 88 e2e assertions read drill-status (19 of them `toHaveText('Your move')` and 14 more with OPPONENT_WAIT), and practice-fork decided the live region keeps its status titles. Put the move in its own span inside practice-live, before drill-status ("Black played 2…Nc6."). GamePanel's status is a visible h2 today, so its half waits for 2.5 or goes in a hidden span.
- **3.7 (holds)**: There is no credits page today. The page is reasonable and S. It must not replace the licence line on the game screen (gamification story 30).
- **4.1 (holds)**: Verified: the CTA uses learnHash(id) with no mode, App defaults to Explore, and DueTotal is plain text. Define the tie-break in startTarget (most due, then last practised): header.spec's SICILIAN_LAST record has one due move in each of two openings. The header.spec landing tests that expect "Start learning" with that record must change.
- **4.2 (fix)**: The real problem in the evidence is that a first session ends at "10 of 20 today": the New allowance is 10 and the goal 20. Put that owner call first. A filled button departs from Practice's text-button foot (CLAUDE.md; the practice-fork prototype). Keep it a data-primary text button and add Enter and ↵ for the stop's one action: today Enter works only when complete && !stopped.
- **4.3 (holds)**: Verified: the h1 is plain text. Due counts per opening come from the index without trees. A popover with keyboard handling, focus return and outside-click close is S to M.
- **4.4 (holds)**: Verified: Explore's window handler has no target filter, unlike Practice's at :268. The shared filter must also skip a focused piece: dnd-kit draggables are role=button divs, which closest('button, a, …') misses, and keyboard moves use Space and the arrows.
- **4.5 (holds)**: At ≥1100px the left slot is empty when a punish starts (Punish has no cues). Below 1100 it already shows the LineStrip, because a punish opens with moves, so "Punish it" applies to the wide layout only, or must take the strip's place until the first try.
- **5.1 (fix)**: Right tools, and @axe-core/playwright is not on the not-allowed list. Effort is M, not S: 8 routes × 4 sizes, with seeded progress and the fake account. Emulate reducedMotion: 'reduce', which the app honours and which stops replays and reveals, and mask the WebGL stage and the hero loop, or the baselines will flake.
- **5.2 (fix)**: The counts check out: 25 sizes; 13px ×60, 12px ×40, 14px ×35, 11px ×13. The mapping misses 18px (5 uses), 10px (the eval label at App.css:605, sized to fit the 24px bar) and 9px (the material chip, :970). The only 700s in App.css are those two labels, and there is no 900, so "Profile's 700 and 900" can only come from the browser's bolder on strong/b. The base rule does fix that.
- **5.3 (fix)**: This needs an owner call. It reverses design-v2's serif numbers from the Claude Design export: the inventory gives the gallery stat values serif 34/1 and the counters serif 30/1. That is a look-and-feel choice, not a conflict between reports. .practice-counter-value disappears with 2.5 anyway.

## Missing from the plan (verifier)

- The entry chunk is 946 KB raw / 282 KB gzip, with React Flow and Supabase loaded on #/ (critic gap). Lazy-load App, GamesPage and ProfilePage the way Gallery is (src/Root.tsx:45). None of batches 1–5 covers this.
- The owner's main ask, fewer div cards, has no item in batches 1–5: 5.2 and 5.3 are only the foundation. Make sure a later batch removes the cards (note card, reply chips, tree nodes, Progress cards, gallery stat boxes, the landing's big bordered panels) with before/after shots for David.
- Practice's empty "This line" column at a line's start leaves a dead left third on the calm screen (chrome-walk P1, critic small gap 3).
- The White side swatch, a bordered white square in the study header's side chip and on Progress, reads as an unchecked checkbox (chrome-walk R3).
- 0-of-0 lines: when every move plays itself (for example Review anyway on settled lines), the chip reads "0 of 0 clean". Both 1.1 and 1.3 should define that case.
- The first session ends at 10 of 20 today (New allowance 10 against goal 20). It is the biggest daily-loop issue in the evidence, but it appears only as an owner call buried in 4.2.
- Practice still has the opponent's 16 pieces as dead Tab stops; 3.5's inert covers only the display boards.
- Product calls from the critic: review reminders (they reopen ADR 0004's no-scheduled-job choice) and choosing your own repertoire move (ADR 0009/0014). They may sit in later batches, but they answer 'do we need to add anything?'.
