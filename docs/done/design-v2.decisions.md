# Decisions: design-v2

## V1: extra `:root` tokens for the other inventory colours
**Why:** §8.13 asks for a named token per inventory colour. Added: `--border-strong` (#b5ada2), `--dot-inactive`, `--grid-dot`, `--link-hover`, `--success-bg`, `--success-border`, `--square-light`, `--square-dark`, `--frame-wood`, `--frame-wood-edge`, `--nav-bg`, `--nav-border`, plus the shadows `--shadow-card` (.05), `--shadow-node` (.07), `--shadow-segment` and `--shadow-cta`. Later stages add shadow tokens as they use them.
**Date:** 2026-10-04

## V1: `--board-shadow` stays as an ink colour until V4; `--shadow-board` is the main-board shadow
**Why:** The CSS-3D gallery uses `--board-shadow` as a colour inside its own two box-shadows. Keeping it (as `rgba(28,25,23,.22)`) avoids touching code that V4 deletes. `--shadow-board` is §8.13's full shadow on `.board-wrapper`.
**Date:** 2026-10-04

## V1: `route.ts` initialises `current` lazily, and compares each hashchange with the newest route
**Why:** `route.test.ts` imports the module under Node, where `location` doesn't exist, so `getRoute()` reads the hash the first time it's called. A `latest` route is set as soon as a hashchange arrives, so a quick A → B → A still ends on A while B's transition is pending. An alias change (`#/italian` ↔ `#/learn/italian`) is the same page, so it gets no transition and no scroll.
**Date:** 2026-10-04

## V1: the study header keeps the trunk beside the h1; the band and mode controls sit together on the right
**Why:** V1 restyles the header without the dropdown. `loads` and `24b` still assert the trunk, and V2 drops it along with those assertions. Until V2 adds the band chip, the segmented band control sits next to Explore/Practice.
**Date:** 2026-10-04

## V1: the gallery header is the same 3-column grid; the dots use `--edge`
**Why:** The dots and arrows are wrapped in `.header-end`, so the band control is centred as in inventory §1.9. Inactive dots use `--edge` (3:1 on the page) rather than the design's `#d6cfc3`. The arrows mark the ends only by the `--border-strong` glyph colour, as the design does.
**Date:** 2026-10-04

## V1: the selected and on-path tree states draw a border on `.position-node`, not an outline on React Flow's wrapper
**Why:** §4.1 lifts `.position-node` on hover, and an outline on the wrapper would stay behind as the card moved. This takes §4.2's border style early: 2px `--accent` when selected, `--accent` at 40% (via `color-mix`) on the path.
**Date:** 2026-10-04

## V1: the note card keeps 10px 16px padding and a 1.45 line height
**Why:** The design's 16px 20px padding and 1.55 line height overflow the 100px note row with Inter, and `fits one screen, Explore` needs the longest note unscrolled. V2 re-sizes the note to 648px wide anyway.
**Date:** 2026-10-04

## V1: board overlays use the tokens through inline `var()`
**Why:** react-chessboard's `squareStyles` are inline CSS, so `lineView` uses `var(--last-move)` and Practice uses `var(--select)` for its selection. The hint arrow keeps a literal until V3 replaces it with the ring, because react-chessboard draws arrows as SVG attributes, where `var()` doesn't resolve.
**Date:** 2026-10-04

## V1: `.board-wrapper` clips to radius 4
**Why:** Inventory §1.8 rounds the main boards. `overflow: hidden` is safe for dragging, because react-chessboard's DragOverlay is `position: fixed` and nothing between it and the wrapper sets a transform.
**Date:** 2026-10-04

## V1: one grouped serif rule with `font-synthesis-weight: none`; the gallery title is 56px until V4
**Why:** Instrument Serif ships weight 400 only, so every serif element sets 400 and forbids a faux bold. The design's 64px title assumes the 480px panel that V4 builds, and today's panel is 380px.
**Date:** 2026-10-04

## V1: the focus ring also matches `[role^='menuitem']`
**Why:** V2's band menu uses `role="menuitemradio"`, which `[role=menuitem]` wouldn't match.
**Date:** 2026-10-04

## V1: fonts load in `main.tsx`, for every route
**Why:** The landing, the study app and the gallery all use both families. Import order is fonts, then React Flow's CSS, then `App.css` (imported by `App`).
**Date:** 2026-10-04

## V2: "Expand" fits the whole tree; every other focus keeps the 0.85–1 zoom
**Why:** At a 0.85 floor, an expanded band (31–45 leaves, about 3,300–4,900px wide) shows only the middle of the tree, and nodes outside the panel can't be clicked (React Flow resets any scroll on its wrapper). The overview fits every node however small, as the LR tree did. Clicking a node then refocuses it at ≥ 0.85.
**Date:** 2026-10-04

## V2: the focus is a top-anchored `setViewport`, not `fitView`
**Why:** The design hangs the tree from the top of the panel, while `fitView` centres it vertically and left a half-empty panel above the root. The layout already gives every box, so the focused nodes are centred across the panel, 24px from its top (or centred if they're taller than the panel). It's applied through `useEffectEvent` and re-applied when the panel is resized.
**Date:** 2026-10-04

## V2: the eval bar is 24px wide with a 10px label; the note is centred under the bar + board row
**Why:** The design's 14px bar clips "+0.3", and §1 asks for a label area of at least 20px. The 648 note and the 656px row (24 + 12 + 620) are both centred, so the note sits 18px right of the board's centre, inside the test's tolerance.
**Date:** 2026-10-04

## V2: the note card grows with its text (min-height 104px) instead of a fixed 100px cell
**Why:** The 620 board leaves about 170px below it at 1440×900, so the longest note fits unscrolled at the design's 16px 20px padding and 1.55 line height. Only the card's bottom edge moves between notes, and nothing sits below it.
**Date:** 2026-10-04

## V2: Practice keeps its two-column layout (`.study--practice`, the 692px board) until V3
**Why:** §8.5 gives Explore the 3-column grid now and Practice its own grid in V3. Keeping `PracticePanel` inside a legacy `section.study` keeps every practice test green until it's rewritten. `App` sets `app-body--explore` or `app-body--practice`.
**Date:** 2026-10-04

## V2: the root card reads "{last trunk move} · Start" and tints the last trunk move's squares
**Why:** §4.2 says root shows "Start" plus the last trunk move. The label row puts the move on the left and "Start" where children show their share. The root has no learner or opponent move of its own, so its last-move squares come from the trunk.
**Date:** 2026-10-04

## V2: the note title falls back to the nearest named ancestor, then `config.name`
**Why:** §4.2 names the node reached at the cursor, but `TreeNode.opening` can be null. Today every node is named, so the fallback never shows.
**Date:** 2026-10-04

## V2: a material row shows "—" when it has neither captures nor a lead
**Why:** "When level" alone would leave the losing side's row empty when it has no captures. The lead is green (`--success`, 600); "—" is muted. The landing demo's rows get the side labels too, until V5 replaces the demo.
**Date:** 2026-10-04

## V2: band menu details
**Why:** A `pointerdown` outside the menu closes it, so the click that closes it still reaches its target. Escape returns focus to the chip. The checked item is accent-coloured with a ✓. The gallery keeps the segmented `BandSwitcher`, which nothing in the study uses now.
**Date:** 2026-10-04

## V2: mini-board piece SVGs are `display: block`; React Flow's handles are hidden, and its attribution stays
**Why:** Inline SVGs sat on the text baseline and spilled into the square below, which at 10px squares hid most of each piece. The design draws no handle dots. The attribution is React Flow's default, so hiding it is a call for David, not for this stage.
**Date:** 2026-10-04

## V3: `App` owns the session, the drill and the line just completed; `PracticePanel` owns the board's moment-to-moment state
**Why:** §4.3 puts the session in `App`. One `startLine(from, band)` handler calls `pickLine` and `startDrill(…, leafId)`. Only these call it: the mode click, a band change in Practice, Skip, and the auto-advance timer (§8.4). `PracticePanel` is keyed `${bandId}:${lineNo}`, so the selection, rings, flash and per-move slip flags reset for every line. The key also cancels a pending reply or auto-advance when the band changes.
**Date:** 2026-10-04

## V3: completing a line is detected in `App.updateDrill`, which keeps `{ leafId, slips }` before `completeLine` clears `current`
**Why:** §8.17 has `completeLine` clear `current`, but the done sub, the line name and Review this line need the leaf and its slip count. Timer callbacks (the opponent's reply, Show move, auto-advance) go through `useEffectEvent`, so they always see the latest session.
**Date:** 2026-10-04

## V3: a slip counts once per move for wrong attempts and once per move for Hint; Show move counts every time
**Why:** §4.3 and §8.12 say so. A wrong attempt and a hint at the same move count as 2 slips, because they're separate rules. Illegal and legal-wrong attempts share the wrong flag. Hint and Show move are disabled while it isn't the learner's move.
**Date:** 2026-10-04

## V3: "Not quite" lasts until the next correct move
**Why:** It's derived from `drill.lastResult`, which only a submission changes. So selecting another piece or taking a hint keeps the status, and the e2e tests accept it.
**Date:** 2026-10-04

## V3: the wrong flash also marks an illegal target, and a wrong drop flashes its target too
**Why:** The design flashes any non-book target, and §6.2 merges illegal into "Not quite". A wrong drop snaps the piece back. There's no selection to keep after a drop.
**Date:** 2026-10-04

## V3: the practice board is a plain `Board` (split out of `StudyBoard`); the done chip is drawn over it
**Why:** Practice has no eval bar. `Board` keeps react-chessboard in one place, with the same coordinate styles. The chip is absolutely positioned in the board wrapper with `pointer-events: none`. Its 220ms drop-in is the only motion beyond the design's.
**Date:** 2026-10-04

## V3: the practice board is `min(680px, …)` and the label rows are a fixed 20px
**Why:** That's 680 at 1440×900, as in inventory §6.1, and it shrinks on shorter windows. The fixed rows mean "Thinking…" never moves the board.
**Date:** 2026-10-04

## V3: "Review this line" focuses the leaf and its parent
**Why:** §8.12 selects the leaf with its ancestors expanded. Focusing the leaf alone would show it without the move that led to it.
**Date:** 2026-10-04

## V4: tweens use absolute times and run in insertion order every frame
**Why:** Per §8.18, `play()` queues every tween at `playStart + its stageTimeline offset` and none of them chain. A single frame after any clock jump then shows the exact state. Running them in insertion order means a later move of the same piece wins when one frame finishes several at once. The wrapper's `data-phase`/`data-played` timers come from the same `stageTimeline`, and `data-played` counts a move when it starts.
**Date:** 2026-10-04

## V4: shadows use `PCFShadowMap` with a 2048 map and `shadow.radius = 3`
**Why:** r186 removed `PCFSoftShadowMap`. Unlike PCFSoft, `PCFShadowMap` honours `radius`, so 3 gives the soft contact edge the design's renders show. The radius was picked by eye.
**Date:** 2026-10-04

## V4: WebGL2 is probed once, at mount, and the probe's context is released
**Why:** three r186 needs WebGL2. Probing in a `useState` initializer chooses the 2D fallback before the first render, with no setState in an effect (oxlint's `set-state-in-effect`). It also never creates a renderer that would have to be torn down. The fallback shows the overlays, a 320px `MiniBoard` of the trunk's end and the visible reply list, but no "Move your cursor" hint.
**Date:** 2026-10-04

## V4: the stage owns and disposes everything it creates
**Why:** `own()` records each mesh's geometry and material; the board and card `CanvasTexture`s are tracked too. `PieceKit` caches piece geometries per type and frees them with its two materials. `dispose()` follows the §8.18 order: rAF and tweens, observers and listeners, resources, `shadow.dispose()`, then `renderer.dispose()`, `forceContextLoss()` and removing the canvas. It is idempotent for StrictMode. In e2e, 20 opening switches leave one canvas and no context warning.
**Date:** 2026-10-04

## V4: the render loop sleeps while offscreen, hidden or under reduced motion
**Why:** An IntersectionObserver and `visibilitychange` stop the rAF loop, and `wake()` restarts it. Reduced motion finishes every tween at once and renders on demand, after cards arrive and on resize. That gives a still camera, with no sway, bob or parallax. The "Move your cursor" hint is hidden there as well.
**Date:** 2026-10-04

## V4: the trunk replays through chess.js in the stage
**Why:** Captures (including en passant) and castling's rook come from chess.js `Move` flags rather than the design's hand-rolled square map. Branch destinations and the after-reply card boards come from replaying the stats SAN on the trunk's end.
**Date:** 2026-10-04

## V4: card text uses `"Inter Variable"` after `document.fonts.load`, and cards without a reply skip the "→" line
**Why:** §8.10. Stats branches can have `reply: null`, and the design has no copy for that case. Piece images are the cburnett SVGs serialized at 90×90 by a small local serializer. A piece that fails to load is just not drawn.
**Date:** 2026-10-04

## V4: the gallery dots are buttons (`gallery-dot`, `aria-current`) and inactive ones use `--edge`
**Why:** They're clickable in the design. `--edge` keeps the 3:1 contrast that `#d6cfc3` (`--dot-inactive`, kept as a named token) misses. A 6px padded hit area keeps the dot itself 6px.
**Date:** 2026-10-04

## V4: the W/D/L segments are sized by width % (transition 400ms), and the CTA text is one template string
**Why:** Width (not flex-grow) animates between openings, as inventory §1.10 says. A single string can't lose the spaces around `{name}`, which is the design's "Study theItalian Game→" bug.
**Date:** 2026-10-04

## V4: the gallery chunk is 605 kB (155 kB gzip) with three; the main chunk is unchanged at 545 kB
**Why:** three is imported only under `src/gallery/stage/`, which is reached only through the lazy `Gallery` import. The e2e test G11 checks that the study and landing never request it.
**Date:** 2026-10-04

## V5: the hero loops with a keyed `HeroLoop`: a ply every 950ms, a 2.5s hold, then a remount
**Why:** §4.5 says the hero remounts via `key`. Each pass then starts from a fresh `AnimatedBoard`, with no state to rewind and no capture fade carried over. Reduced motion mounts it at the final ply and schedules nothing. The chip shows the trunk's last move ("3.Bc4 · Italian Game") the whole time.
**Date:** 2026-10-04

## V5: `AnimatedBoard` gains `upright` and tints the last played move
**Why:** Standing pieces need the counter-rotation (`rotateZ(30deg) rotateX(-52deg) scale(1.12)`, origin 50% 88%) on an inner element, inside a `preserve-3d` chain. The outer element keeps its glide transform. Every mini board now shows `--last-move` (§1), and that includes the hero and the §03 demo.
**Date:** 2026-10-04

## V5: §03's demo board is 508px in the design's 520px card (spec §4.5 said 400px)
**Why:** The design's practice column is 520 wide, and a 400 board left the card a third empty beside the 1fr text. It plays the trunk plus the default band's first reply and answer (§8.19), a ply every 950ms once revealed.
**Date:** 2026-10-04

## V5: §01's pills are positioned by the layout but sized by their text
**Why:** `layoutLandingTree` stays pure (no text measuring), and it gives pills a nominal 120px box that the tests check against the 880 canvas. The rendered pill is content-width (padding 0 10px), as in the design. Card→pill and root→card edges draw with the `pathLength=1` dash trick, and cards and pills pop in, staggered by branch.
**Date:** 2026-10-04

## V5: the §02 arrow is coloured by CSS, not by react-chessboard's `color`
**Why:** react-chessboard writes the arrow colour into SVG presentation attributes, where `var()` doesn't resolve. The arrow uses `currentColor`, and `.engine-board` sets `color: var(--accent)`, so the token stays the single source. The board, eval chip, caption and note come from the real Italian data ("Stockfish 19 · depth 20" is derived from `evals.engine`/`depth`).
**Date:** 2026-10-04

## V5: data-dependent visuals each sit in `ErrorBoundary fallback={null}` + `Suspense`; the tree and cards use only bundled data
**Why:** §4.5. `EngineShowcase` and `PracticeDemo` need `loadOpening('italian')`, and if it fails their slots stay empty. The hero (`OPENINGS` trunk), §01 (`openings.stats.json`) and the opening cards don't need it, so they still render, which the failed-load test checks. Vite now puts `openings.stats.json` in a small shared chunk for the gallery and the story.
**Date:** 2026-10-04

## V5: new landing tokens and the removed CSS
**Why:** These shadows get named tokens: `--shadow-chip-sm` (.08), `--shadow-branch` (.06), `--shadow-root` (.1), `--shadow-hot` (accent .16), plus `--hero-shadow`. The old landing CSS (`.landing-top`, `.landing-hero`, `.landing-demo`, `.features`, `--demo-board-size`) and `LandingDemo.tsx` are deleted. NotFound's bar is now `.simple-page-top`.
**Date:** 2026-10-04

## Review fix: a renderer that can't get a context falls back to 2D for that mount
**Why:** The WebGL2 probe can pass while the renderer's own request fails, for example after a GPU loss or at the context limit. `new Stage(el)` now runs in a ref callback with cleanup (React 19). A `WebGLUnavailableError` switches that mount to the 2D fallback instead of reaching the ErrorBoundary, and a regression e2e test in `gallery.spec.ts` covers it.
**Date:** 2026-10-04

## Review fix: one source for square colours, reduced motion and move replay
**Why:** `MiniBoard`'s `LIGHT`/`DARK` are now `var(--square-light)`/`var(--square-dark)`, and `AnimatedBoard` uses them too. The 3D stage keeps its documented copies in `colors.ts`. `src/motion.ts` `prefersReducedMotion()` replaces four copies (route, ExplorePanel, the gallery stage, the landing). The gallery stage, its wrapper and the landing tree replay moves with `replayUcis`/`playUci`. Dead code is gone: `StudyBoard`'s `size="demo"`, the `.gallery-nav` selectors and `--board-shadow`.
**Date:** 2026-10-04

## Review: the §03 PracticeDemo board stays 508px (coordinator-approved)
**Why:** It fills the design's 520px board card (6px padding), where the spec's 400px left the card a third empty.
**Date:** 2026-10-04

## Known gaps at close-out
- **Bundle:** the main chunk is about 549 kB and the gallery chunk about 583 kB (three is in the gallery only). Vite's > 500 kB warning remains, and `manualChunks` is still fenced.
- **Rating bands:** still 3 (Under 1400 / 1400–1800 / 1800+); the design's 4 bands were placeholders, so 4 would need a data rebuild.
- **Piece set:** stays cburnett. The design's piece set (likely Lichess "maestro", non-commercial) isn't shipped.
- **Design renders:** the comparison renders live in `design/renders/` (gitignored, local only).
**Date:** 2026-10-04
