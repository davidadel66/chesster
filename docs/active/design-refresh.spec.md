# Spec: design-refresh

David's direction (2026-10-04):
- **Back to light mode** everywhere: landing, gallery, study.
- **Modern fonts:** Inter for UI, Instrument Serif for headlines.
- **Modern transitions:** route view-transitions, micro-interactions, scroll reveals.
- **The landing page redesigned** as a **scroll story** that walks through what Chess Tree does, using the app's real components.

Status: [ ] = not started, [x] = done.

## 1. Codebase context

Read `CLAUDE.md` and `docs/done/{app-shell,side-moves,openings-gallery,multi-opening}.*` first.

**Theme:**
- All colours are tokens on `:root` in `src/App.css`, starting at line 3 under `/* ---- Tokens (always dark) ---- */`, with `color-scheme: dark`.
- No colour literals exist outside `:root`; the colour-grep rule is in `docs/done/app-shell.spec.md` §4.2. The light switch is mostly **new token values**.
- **Dark-specific code:**
  - `src/components/TreeCanvas.tsx:74` `colorMode="dark"`, plus the `.react-flow { --xy-* }` overrides in App.css.
  - The `src/components/MaterialRow.tsx:5` drop-shadow comment ("dark pieces on the dark surface").
  - The eval bar's `--eval-white`/`--eval-black`.
- `body` font is `system-ui …` (App.css:41).

**Landing:**
- `src/components/Landing.tsx` (63 lines): top bar, hero with `LandingDemo` (a `StudyBoard` with react-chessboard), 3 feature cards and a footer.
- It preloads `loadOpening('italian')` in its body, and the demo is wrapped in `ErrorBoundary fallback={null}`.

**Reusable for the story:**
- `src/gallery/AnimatedBoard.tsx` (`{moves, played, size}`) and the `.g-board3d` tilt CSS.
- `src/gallery/GalleryStage.tsx` (`{config, band, stats}`): the full board → flatten → tree sequence, all timers scheduled at mount.
- `LandingDemo` (board, eval bar and note auto-playing the main line), `MiniBoard`, `src/data/openings.stats.json`, `OPENINGS`/`AVAILABLE`.

**Routing:** `src/route.ts` `useRoute()` (`useSyncExternalStore` on `hashchange`) and `src/Root.tsx`. The gallery is a lazy chunk.

**Tests that touch what changes:**
- e2e `app.spec.ts`:
  - **18:** two tests, `dark theme: landing` and `dark theme: study`, using luminance helpers.
  - **16:** landing brand, hero, 3 features and footer, with the demo auto-playing.
  - **17:** navigation: `cta-start` → `#/italian`, plus brand/back.
  - **21:** landing reduced motion.
  - **Material landing rows**, inside the "every StudyBoard gets the column" test.
  - **Failed demo load.**
- The gallery e2e doesn't assert colours.
- React is **19.3.0** in the lockfile, but this spec uses the manual View Transition recipe, not `<ViewTransition>`.

### 1.1 Verified (spike 2026-10-04, `scratchpad/ui-spike`, Playwright repeat-each 20, green)

- **Fonts** (OFL-1.1):
  - `import '@fontsource-variable/inter/wght.css'` (5.3.0) → family `'Inter Variable'`, 100–900.
  - `import '@fontsource/instrument-serif/400.css'` and `…/400-italic.css` (5.3.0) → `'Instrument Serif'`.
  - `unicode-range` means browsers download only the latin files, about 90 KB at most.
- **View Transitions:** Chrome 111+, Safari 18+, Firefox 144+.
  - Recipe: on `hashchange`, `document.startViewTransition(() => flushSync(() => setRoute(next)))`. **`flushSync` is required.** If the API is missing or reduced motion is on, set the route directly.
  - During a transition the old page is a snapshot, not DOM, so Playwright sees exactly one page.
  - `<html>` intercepts clicks for the transition's duration, so keep the duration short (≤ 250ms).
- **Scroll reveal:** IntersectionObserver with threshold ≤ 0.25 and `data-active` on the section. Playwright: `scrollIntoViewIfNeeded()` then `toHaveAttribute('data-active','true')`. CSS `animation-timeline` isn't used, because it's behind a flag in Firefox and can't be asserted.

## 2. Decisions

| Decision | Why |
|---|---|
| Light everywhere (David). Warm off-white page, white surfaces, the wood board as the hero colour | One consistent, modern look |
| Inter Variable (UI/body) + Instrument Serif (display headings), self-hosted via @fontsource (David) | Editorial and modern; no runtime CDN |
| Route transitions use the native View Transitions API with the manual `flushSync` recipe: a 220ms cross-fade with a 6px rise. Disabled under reduced motion | Works on React 19.2 and 19.3, needs no dependency, and is Baseline |
| Scroll story sections reveal and **start their animations** when first ≥ 20% visible (IntersectionObserver, `once`). Sections already on screen at load start immediately | Deterministic and testable; animations play when you reach them |
| The story reuses the real components: `AnimatedBoard` (hero), `GalleryStage` (branches), `LandingDemo` (engine + notes), `AnimatedBoard` + status chips (practice), `MiniBoard` (openings strip) | It shows the actual product, and nothing new needs testing in isolation |
| The landing's gallery-dependent sections are lazy-loaded, as one `React.lazy` boundary for the story's below-the-fold sections | Keeps the main chunk from growing |

## 3. Out of scope

- A theme toggle or dark mode, and a board colour change.
- New pages or routes, and copy beyond the landing.
- Changing study or gallery layout or behaviour (only colours, fonts and transitions).
- Scroll-jacking or snap scrolling; the page scrolls normally.
- Parallax beyond the simple reveals.
- Analytics and SEO meta.
- Mobile below 1200px.

**Included cleanup:**
- Delete the old landing CSS (`.features`, `.landing-top`, `.landing-hero`, `.landing-pitch`, `.landing-footer` and any other unused rules).
- Update `CLAUDE.md`, whose "always-dark" line becomes light.
- Add a `docs/decisions.md` entry superseding "always-dark".

## 4. Design

### 4.1 Tokens (`src/App.css` `:root`)

Rename the comment to `/* ---- Tokens (light) ---- */` and set `color-scheme: light`.

| Token | Value |
|---|---|
| `--bg` | `#faf8f5` |
| `--surface` | `#ffffff` |
| `--surface-2` | `#f4f1ec` |
| `--hover` | `#ece7df` |
| `--border` | `#e5dfd5` |
| `--text` | `#1c1917` |
| `--muted` | `#6b645b` |
| `--accent` | `#1d4ed8` |
| `--accent-strong` | `#2563eb` |
| `--success` | `#166534` |
| `--danger` | `#b91c1c` |
| `--edge` | `#8a8174` |
| `--eval-white` | `#ffffff` |
| `--eval-black` | `#1c1917` |
| `--on-accent` | `#ffffff` |
| `--board-shadow` | `rgba(28, 25, 23, 0.18)` |

Add these tokens:

| Token | Value |
|---|---|
| `--shadow-sm` | `0 1px 2px rgba(28,25,23,.06), 0 1px 1px rgba(28,25,23,.04)` |
| `--shadow-md` | `0 8px 24px rgba(28,25,23,.08), 0 2px 6px rgba(28,25,23,.05)` |
| `--font-sans` | `'Inter Variable', ui-sans-serif, system-ui, sans-serif` |
| `--font-serif` | `'Instrument Serif', ui-serif, Georgia, serif` |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` |

Contrast was checked against WCAG:
- `--muted` reaches ≥ 4.7:1 on every surface.
- `--on-accent` on `--accent` is 6.7:1.
- `--success` on `--surface-2` is ≥ 6:1.
- `--edge` on white is ≈ 3.8:1, above the 3:1 minimum for non-text elements.
- Inactive gallery `.g-dot`s use `--edge`, because `--border` is too faint for a standalone mark.

`rgba(...)` is allowed inside `:root` token values. The colour rule (no literals outside `:root`) still holds and the grep must stay clean.

**Component adjustments:**
- `TreeCanvas`: `colorMode="light"`. Remap the `.react-flow --xy-*` overrides to the light tokens: background = `--surface`, pattern = `--border`, edge = `--edge`, controls = `--surface` / `--hover` / `--text` / `--border`.
- **Eval bar:** keep the ring (`box-shadow: 0 0 0 1px var(--border)`). The white part is `--eval-white` and the black part is `--eval-black`. Label colours stay readable: `--eval-black` text on white, `--eval-white` text on black.
- **Material chips** on tree nodes: `[data-side='white']` gets `--eval-black` text on `--eval-white`, and `[data-side='black']` gets `--eval-white` text on `--eval-black`. With the old token pairs both would read at about 1:1.
- **`MaterialRow`:**
  - The drop-shadow on dark pieces is removed.
  - Update the comment.
  - White pieces get `filter: drop-shadow(0 0 1px var(--muted))` so they stay visible on light surfaces.
- **Surfaces:** cards and panels (`.moves-panel`, gallery `g-node`, stats cards, note card) use `--surface` with `--border` and `--shadow-sm`; `--shadow-md` on hover where they're interactive.
- **Elevation:** the board wrapper gets `--shadow-md`.

### 4.2 Fonts

- `src/main.tsx` imports the three @fontsource CSS files (§1.1).
- `body { font-family: var(--font-sans); font-feature-settings: 'cv11', 'ss01'; -webkit-font-smoothing: antialiased; }`.
- `font-variant-numeric: tabular-nums` on numbers: eval text, stats values, percentages in node labels, and move rows.
- **Serif headings** (`font-family: var(--font-serif); font-weight: 400; letter-spacing: -0.01em`):
  - landing headings (`landing-title`, section `h2`s)
  - the gallery `gallery-title`
  - the study header `h1` (the opening name)
- The brand wordmark `Chess Tree` uses the serif too, at **weight 400** (Instrument Serif ships only 400, so no faux bold), 22px, with *Tree* in italic.
- The @fontsource packages go in `dependencies`, pinned exactly at `5.3.0`.

### 4.3 Transitions & micro-interactions

**Route transitions** (`src/route.ts`): the store keeps a module-level `current: Route`, initialised from `location.hash` and memoized as today, and `getRoute()` returns `current`. The `hashchange` listener:
1. Computes `next = parseRoute(location.hash)`.
2. Reads `matchMedia('(prefers-reduced-motion: reduce)')` **on every event**, since tests switch it mid-run.
3. If `document.startViewTransition` exists and reduced motion is off, calls `document.startViewTransition(() => { current = next; window.scrollTo(0, 0); flushSync(notify) })`.
4. Otherwise sets `current = next`, then `scrollTo(0, 0)`, then calls `notify()`.

This keeps the old snapshot unscrolled and stops any stray re-render from committing the new route outside the transition. `flushSync` runs outside a React render, so it raises no warning.
- **CSS:** `::view-transition-old(root) { animation: 160ms var(--ease-out) both vt-fade-out } ::view-transition-new(root) { animation: 220ms var(--ease-out) both vt-rise-in }`, with keyframes for a fade and a 6px rise. Reduced motion sets all `::view-transition-*` animations to `none`.

**Micro-interactions**, in CSS only, all under `@media (prefers-reduced-motion: no-preference)`:
- **Buttons**, exactly these selectors: `.btn-primary, .btn-secondary, .band-switcher button, .mode-toggle button, .step-buttons button, .gallery-nav button, .drill-header button, .canvas-toolbar button`. Adapt the names to the real classes and list the final set in the decisions file.
  - They get `transition: background-color 150ms, box-shadow 150ms, transform 150ms`. Hover raises `translateY(-1px)` with `--shadow-sm`, and active presses `scale(.98)`.
  - **Never** `.node-toggle`, which relies on its own transform.
- **Card lift** on hover (`translateY(-2px)` + `--shadow-md`) applies **only** to `.opening-card` (landing) and `.position-node` (the study tree's inner node element, **not** `.react-flow__node`, whose transform is inline). Gallery cards aren't interactive and don't lift.
- **Focus:** `:focus-visible { outline: 2px solid var(--accent-strong); outline-offset: 2px }` on `a, button` (always on, not motion-gated).
- **`.btn-secondary`:** `--surface` background, a 1px `--border` border, `--text` text and `--shadow-sm`; the same radius and padding as `.btn-primary`.

### 4.4 Landing scroll story (`src/components/Landing.tsx` + `src/landing/*`)

**Files:**
- `src/landing/useInView.ts`: the `useInView(threshold = 0.2)` hook. It returns `[ref, inView]`, is once-only, and makes `inView` true immediately when `IntersectionObserver` is missing.
- `src/landing/StorySection.tsx`: `<section className="story" data-testid="landing-section" data-section={id} data-active={inView}>` with a two-column grid (text and visual), which can flip sides via a `flip` prop.
- `src/landing/HeroBoard.tsx`: loops the Italian trunk on an `AnimatedBoard` (440px).
  - **Tilt:** in its own `position: relative` wrapper, using the tilt transform that `GalleryStage.tsx` keeps as a private `TILTED` constant. **Export `TILTED`** and reuse it.
  - **Timing:** one move every `MOVE_MS + MOVE_GAP_MS` (950ms), from `src/gallery/timeline.ts`.
  - **Loop:** an inner `HeroLoop` component schedules all of its timers at mount: `played = i+1` at `i*950`, then at `trunk.length*950 + 2500` it calls `onDone`. `HeroBoard` remounts `HeroLoop` with `key={loop}` (incrementing), so pieces reset without gliding back. Timers are cleared on unmount.
  - **Reduced motion:** the final trunk position, with no loop.
- `src/landing/PracticeDemo.tsx`: an `AnimatedBoard` (360px, flat) plays a fixed Italian practice line: the trunk plus `mainLineLeaf` of the default band, taken from the Italian tree via `loadOpening` + `use()`.
  - **Plies:** one per `MOVE_MS + MOVE_GAP_MS` (950ms), all scheduled when the section becomes active.
  - **Status chip** `<span data-testid="practice-chip">`: `Your move` while the next ply is White's, `Opponent is thinking…` while it's Black's, then `Line complete!` after the last ply. It **does not loop**: it stops on `Line complete!` (about 17 plies, so ≈ 16s).
  - **Reduced motion:** jump straight to the end with `Line complete!`.
  - **Failure:** it's wrapped in `ErrorBoundary fallback={null}` + `Suspense fallback={null}`, so a failed Italian load leaves the practice visual empty.
- `src/landing/OpeningsStrip.tsx`: 5 cards (`data-testid="opening-card"`, `href="#/learn/<id>"`), one per `AVAILABLE` opening in `OPENINGS` order.
  - Each card shows a `MiniBoard` (140px) of the trunk's final position, the name (serif), `formatLine(trunkSan)`, and `formatPercent(stats.openings[id][DEFAULT_BAND].reach) + ' of games'`.
- `src/landing/StorySection.tsx` also takes a `wide` prop: one column, with the text centred above a full-width visual. The openings section uses it.
- **Composition:** `Landing.tsx` renders the nav and the hero eagerly. The branches, engine, practice and openings sections **plus the footer** live in one `React.lazy` chunk (`src/landing/StoryBelowFold.tsx`).
  - The chunk is wrapped in `ErrorBoundary fallback={null}` + `Suspense fallback={<div className="story-loading" data-testid="story-loading" />}`, where `.story-loading` has `min-height: 100vh`.
  - If the lazy chunk fails, the hero still renders.

**Structure, top to bottom:**

1. **Sticky top nav** (`.landing-nav`, `data-testid="landing-nav"`, `height: var(--header-h)` = 56px): `position: sticky; top: 0`, a translucent `--bg` at 80% (`color-mix(in srgb, var(--bg) 80%, transparent)`), and `backdrop-filter: blur(12px)`, with a bottom border once scrolled (`data-scrolled` set by a scroll listener at > 8px).
   - Left: the brand (`data-testid="brand"`).
   - Right: a link `Openings` (`href="#/openings"`, `data-testid="nav-openings"`) and the button `Start learning` (`btn-primary`, `href="#/openings"`, `data-testid="nav-start"`).
2. **Hero** (`data-section="hero"`, at least `calc(100vh - var(--header-h))`).
   - **Left:**
     - an eyebrow line, `Five openings · real games · engine-checked`;
     - `<h1 data-testid="landing-title">Learn chess openings the way they're <em>really</em> played</h1>`, serif at 64px with *really* in italic;
     - a sub paragraph (18px, `--muted`);
     - the CTAs: `Explore openings →` (`btn-primary btn-large`, `href="#/openings"`, `data-testid="cta-start"`) and `Start with the Italian` (`btn-secondary btn-large`, `href="#/learn/italian"`, `data-testid="cta-italian"`).
   - **Right:** `HeroBoard`.
   - **Scroll cue:** a small `Scroll to see how it works ↓` that fades out once you scroll.
3. **Branches** (`data-section="branches"`): the eyebrow `01 — Real games`, h2 `Every branch you'll actually face`, and text about up to 5 replies per move from millions of Lichess games at your level.
   - **Visual:** `GalleryStage` for the Italian at `DEFAULT_BAND`, **mounted only when the section becomes active**, so its timeline starts then. Its container is a fixed 640×520 box.
4. **Engine** (`data-section="engine"`, `flip`): the eyebrow `02 — Engine-checked`, h2 `Stockfish checks every move you learn`, and text about the eval bar and the one-sentence "why" notes.
   - **Visual:** the existing `LandingDemo`, mounted when active, inside the existing `ErrorBoundary fallback={null}` + `Suspense`.
5. **Practice** (`data-section="practice"`): the eyebrow `03 — Practice`, h2 `Drill it until it sticks`, and text about playing White while the app answers like real opponents.
   - **Visual:** `PracticeDemo`, started when active.
6. **Openings** (`data-section="openings"`): h2 `Five openings, every level`, then `OpeningsStrip`, then the CTA `Explore all openings →` (`btn-primary btn-large`, `href="#/openings"`, `data-testid="cta-openings"`).
7. **Footer:** `Move data: Lichess opening explorer · Engine: Stockfish 19 · Built with Chess Tree`, in `--muted`.

**Reveal motion:** inside a `.story` section, `.story-text` and `.story-visual` start at `opacity: 0; transform: translateY(16px)`. When `[data-active="true"]`, they transition over 600ms `var(--ease-out)`, with the visual delayed 120ms. Reduced motion shows them immediately with no transform.

**Reduced motion overall:** every section is active (`useInView` returns true at once under reduced motion), and the animations render their end states (`GalleryStage` / `LandingDemo` / `PracticeDemo` already honour it; `HeroBoard` does the same).

### 4.5 Header and brand across the app

- The study header and the gallery top bar use the serif brand wordmark.
- The study h1 (the opening name) uses the serif at 24px.
- Nothing else changes in layout.

## 5. Tests

**e2e** (a test-writer edits and appends; these are the only permitted edits to existing tests):
- **Test 18:** replace both `dark theme:*` tests with `light theme: study` (**D1**) and `light theme: landing` (**D3**). Extend the luminance helper `ColourCheck` to accept both min and max bounds for backgrounds and text.
  - **Study:**
    - `body`, `.app-header`, `.moves-panel` and `.tree-panel` backgrounds: alpha 1 and luminance > 0.85.
    - `body`, `h1` and `move-note-text` text: luminance < 0.2.
    - `.react-flow` has class `light`.
    - A white material chip, if any, has text luminance < 0.2.
  - **Landing:** the body background luminance is > 0.85, and the `opening-card` background luminance is > 0.85.
- **Test 16** (landing): replace its assertions with:
  - `landing-nav`, `brand`, `landing-title`, `cta-start` (href `#/openings`) and `cta-italian` (href `#/learn/italian`) are visible.
  - Exactly 5 `landing-section`s in order: hero, branches, engine, practice, openings.
  - Scrolling each into view → `data-active="true"`.
  - After `branches` activates, `gallery-stage` appears inside it.
  - After `engine` activates, `move-note-title` changes at least twice within 5s.
  - After `practice` activates, `practice-chip` reaches `Line complete!` within 30s.
  - `opening-card` count = the `AVAILABLE` count; clicking the Ruy Lopez card → study h1 `Ruy Lopez`.
  - `cta-openings` → `gallery` is visible.
  - Save `test-results/landing.png` (hero) and `landing-story.png` (full page, `fullPage: true`).
- **Test 17** (navigation): `cta-start` → hash `#/openings` and `gallery` visible; back → `landing`; `cta-italian` → h1 `Italian Game`; `brand-link` → `landing`.
- **Test 21** (reduced motion): once the `landing-section` count reaches 5 (the lazy chunk has loaded), every one has `data-active=true` immediately, measured from that moment, `practice-chip` reads `Line complete!` at once, and the engine `move-note-title` shows the last move and is stable for 3s.
- **Material landing rows:** they now apply to the engine section's `LandingDemo`. Scroll it into view first.
- **Failed demo load** (aborting `italian.tree`): the landing still renders with all 5 sections. The engine and practice visuals are empty, and the hero board still renders, since it needs no data.
- **New test 26, fonts:**
  - The computed `font-family` of `body` starts with `"Inter Variable"`.
  - `landing-title` and the study `h1` start with `"Instrument Serif"`.
  - `document.fonts.check('16px "Inter Variable"')` is true after `document.fonts.ready`.
- **New test 27, route view transition** (D2), on `/#/learn/italian` with reduced motion **off**:
  - `page.evaluate` wraps `document.startViewTransition` to count calls, then clicking the study header's `nav-openings` → the count is 1 and `gallery` is visible.
  - With `emulateMedia({ reducedMotion: 'reduce' })` → the count stays 0 and navigation still works.
- **New test 28, focus ring** (D2): on `/#/learn/italian`, press Tab until `brand-link` is focused. Its computed outline is `rgb(37, 99, 235)`, `2px` wide and `solid`, with `outline-offset` `2px`.

**Vitest:** `src/landing/useInView.test.ts` is optional; skip it (it's DOM-bound and covered by e2e).

## 6. Stages

- [ ] **D1 Light theme + fonts:** tokens, `colorMode`, eval/material/chip adjustments, surfaces and shadows, fonts and headings. A test-writer replaces test 18's study half and adds test 26 first. Test 26's landing-title check uses the current landing h1, which still exists. Gates: `npm test`, lint, build, colour grep, `npm run e2e` (all green except the landing tests D3 rewrites). Read the study and gallery screenshots.
- [ ] **D2 Transitions:** the route view transition, micro-interactions and focus. A test-writer adds tests 27 and 28 first. Gates: `npm test`, lint, build, colour grep, `npm run e2e` (all green except the landing tests D3 rewrites).
- [ ] **D3 Landing scroll story:** `src/landing/*` and `Landing.tsx`. A test-writer updates 16, 17, 21, the material landing rows and the failed demo load first. Gates: all green. Read `landing.png` and `landing-story.png`.
- [ ] **D4 Verify:** full gates, code-reviewer, close-out.
