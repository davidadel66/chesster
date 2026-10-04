# Design v2 — implementation inventory

This is a reference for the spec and the executor. It lists every measurement, string, colour and behaviour in the Claude Design export at `design/extracted/`, and maps each one to the current app.

**Sources:**
- `Chess Tree v2.dc.html` (the 3 screens), `opening-stage.js` (the three.js gallery stage), `support.js` (the design-canvas runtime) and `pc/*.svg`.
- `shots/*.jpg` (the designer's captures; `d3.jpg` and `d4.jpg` include debug overlays).
- Fresh renders of the HTML made with Playwright at 1440 wide. They live in the session scratchpad `design-shots/` (`v2-0..2.png`, `land-hero.png`, `land-foot.png`, `prac-*.png`, `gal-*.png`) and may vanish with the session.
- **To re-render:** serve `design/extracted/` over HTTP (`python3 -m http.server`). Under `file://` the runtime's `fetch` of `opening-stage.js` fails. The stage imports three from unpkg, so it needs network.

`Chess Tree.dc.html` (v1) and `.thumbnail` are the previous iteration. In v1 the gallery used the static 2D diagram that v2's landing §01 now uses, and the boards used `pieces/`. **Ignore v1** except as history.

All pixel values are at the design's 1440-wide frame. "→" means "maps to (current app)".

---

## 1. Global

### 1.1 Palette (every distinct colour)

| Colour | Role in the design | design-refresh token |
|---|---|---|
| `#faf8f5` | Page background of every screen; practice move-number cells; practice counter cards | `--bg` |
| `#ffffff` | Surfaces: cards, study header, right panels, active segment, buttons | `--surface` |
| `#f4f1ec` | Secondary surface: segmented track, tree panel background, step buttons, move-number cells, bar track, landing §01 panel, practice board area, list header | `--surface-2` |
| `#ece7df` | Outer stop of the gallery stage's radial gradient | `--hover` |
| `#e5dfd5` | Every 1px border, divider and pending round segment | `--border` |
| `#1c1917` | Text; eval-bar black; W/D/L black; the "Black" swatch | `--text`, `--eval-black` |
| `#6b645b` | Muted text, captions, inactive segments | `--muted` |
| `#1d4ed8` | Accent: primary buttons, eyebrows, trunk text, selected and hot borders, the current move cell, the active dot, curves | `--accent` |
| `#1e40af` | Global `a:hover` colour, the only hover rule in the design | **new** (spec has `--accent-strong: #2563eb`, which is unused here) |
| `#166534` | Success: "Line complete!", the "Main line" badge text, material `+1`, done round segments | `--success` |
| `#b91c1c` | Practice "Not quite" title | `--danger` |
| `#8a8174` | Neutral connectors and curves, non-hot bar fill | `--edge` |
| `#b5ada2` | W/D/L draw segment; dashed "+N" chip border; disabled arrow glyph; the "White" swatch border | **new** |
| `#d6cfc3` | Inactive gallery dot | **new** (the spec says use `--edge` for contrast) |
| `#ddd6cb` | Dot-grid of the tree canvas | **new** |
| `#bbd7c3` | Border of the success chip | **new** |
| `#ecf4ee` | Background of the "Main line" badge | **new** |
| `#f0d9b5` / `#b58863` | Board light and dark squares (unchanged from today) | `LIGHT` / `DARK` in `MiniBoard.tsx` |
| `#a07650` / `#8a6240` | Hero CSS-board frame (10px) and its outer edge (1px) | **new** (landing only) |
| `#1f1a17` | Piece-SVG outline fill (inside the SVGs) | n/a |
| `#e9e4dc` | The design canvas behind the frames. **Not part of the app** | n/a |

**Translucent values:**
- `rgba(155,199,0,.42)` — the last-move square highlight on every board, 2D and 3D. → today `lineView.ts` HIGHLIGHT is `rgba(255,255,0,0.4)`.
- `rgba(29,78,216,.34)` — practice selected square. → today `PracticePanel` SELECTED is `rgba(20,85,30,0.5)`.
- `rgba(185,28,28,.5)` — practice wrong target square (for 650ms).
- `inset 0 0 0 4px rgba(29,78,216,.85)` — practice hint ring. → today the hint is an arrow, `rgba(37,99,235,0.8)`.
- `rgba(250,248,245,.78)` and `rgba(229,223,213,.7)` — landing nav background and its bottom border.
- Shadow inks: `rgba(28,25,23, .05 | .06 | .07 | .08 | .1 | .12 | .14 | .22)`. Accent shadows: `rgba(29,78,216,.3)` and `rgba(29,78,216,.16)`.
- **3D-only:**
  - frame `0x9a6c45`
  - white pieces `0xf3e8d2`, black pieces `0x2a2420`
  - hemisphere light `0xfffaf0` / `0xcfc4b2`, directional light `0xfff6e8`
  - highlight `0x9bc700` at opacity .42
  - curves `0x1d4ed8` / `0x8a8174`

**Colour-rule conflict:** the app forbids colour literals outside `:root`. The 3D stage needs numeric colours in JS. The spec must pick one:
- a typed constants module exempt from the grep, or
- read CSS variables with `getComputedStyle` at stage creation.

### 1.2 Typography

- **Families:** `Inter` at 400/500/600/700 (700 appears only in the 7.5px eval label) and `Instrument Serif` at 400, upright and italic. The design loads them from Google Fonts; the design-refresh spec self-hosts via @fontsource, so the family name is `'Inter Variable'`.
- **Canvas text:** the 3D card textures draw text with `'600 36px Inter, sans-serif'`. In the app the family string must be `'Inter Variable'`, and the font must be loaded (`document.fonts.load`) before drawing.
- **Body settings:** `font-family: Inter`, `color: #1c1917`, `font-variant-numeric: tabular-nums` (global), `-webkit-font-smoothing: antialiased`, `box-sizing: border-box` everywhere.
- **Links:** `a { color:#1d4ed8; text-decoration:none } a:hover { color:#1e40af }`.
- **Italics:** headings use `<em>` for the italic serif phrase. The brand is `Chess <em>Tree</em>`.

**Serif scale** (all weight 400):

| Size / line-height | Letter-spacing | Used for |
|---|---|---|
| 68px / 1.02 | −.02em, `text-wrap: balance` | Landing hero h1 |
| 64px / 1 | −.02em | Gallery opening name |
| 52px / 1.05 | −.015em | Landing section h2s |
| 36px / 1.05 | — | Practice status title |
| 34px / 1 | — | Gallery stat values |
| 30px / 1 | — | Practice counters |
| 26px | −.01em on the landing nav only | Brand wordmark (all headers) |
| 26px / 1.1 | — | Landing opening-card name |
| 24px | — | Study header opening name |
| 22px / 1.15 | — | Study right panel opening name |
| 18px | — | Footer brand |

**Inter scale:**

| Size / weight | Used for |
|---|---|
| 18px/1.55 · 400 | Hero sub |
| 17px/1.6 · 400 | Section body |
| 15px · 500 | Large buttons |
| 15px · 600 | Gallery trunk (blue) |
| 15px/1.55 · 400 | Gallery blurb |
| 14px · 500 | Nav links, move lists |
| 14px · 600 | Note titles, branch-card move, success chip |
| 14px/1.55 · 400 | Note text |
| 14px/1.5 · 400 | Practice sub |
| 13px · 500 | Segmented controls, eyebrow pill, hero chip, material rows, practice buttons and board labels, gallery stage trunk, move-number cells |
| 13px · 600 | "Opening tree" title |
| 13px/1.35 · 400 | Stat captions |
| 13px · 400 | Footer |
| 12.5px · 500 | W/D/L labels, opening-card moves |
| 12.5px · 400 | Study stats line, opening-card share, practice counter captions, "This round" |
| 12px · 600, .08em, uppercase, `#1d4ed8` | Section eyebrows |
| 12px · 600, .06em | Gallery ECO line |
| 12px · 600 | "+N" chip, engine caption, practice list header |
| 12px · 500 | Pills, zoom control, band chip, hero move badge |
| 12px · 400 | Gallery cursor hint |
| 11px · 600, .08em, uppercase, `#6b645b` | Micro labels ("MOST PLAYED REPLIES · …", "PRACTICE · ITALIAN GAME") |
| 11px · 600 | Board coordinates, tree node move |
| 11px · 500 | Tree node %, "Main line" badge |
| 7.5px · 700 | Eval-bar label (clips; see §10) |

### 1.3 Radii, borders, shadows

**Radii:**

| Radius | Used for |
|---|---|
| 2 | Side swatches |
| 3 | Mini boards, eval bar, hero board, dots, round segments |
| 4 | Main boards, landing board inside a card |
| 5 | "Main line" badge, the design's frame tag |
| 6 | Active segment, band chip, eval chip, landing opening-card board |
| 7 | Zoom control, step buttons |
| 8 | Nav button, tree card, practice buttons, gallery arrow buttons, §01 root board card |
| 9 | Segmented track, large buttons |
| 10 | Stat cards, branch cards, board cards (§02, §03), practice list and counters |
| 12 | Note cards, landing opening cards, §01 panel |
| 999 | Pills and chips |

**Borders:** always `1px solid #e5dfd5`, except:
- selected tree node: `2px solid #1d4ed8`
- hot branch card: `1.5px solid #1d4ed8`
- "+N" chip: `1px dashed #b5ada2`
- success chip: `1px solid #bbd7c3`
- list row dividers: `1px solid #f4f1ec`

**Shadows** (no design token; the spec's `--shadow-sm`/`--shadow-md` don't match exactly):

| Shadow | Used for |
|---|---|
| `0 8px 24px rgba(28,25,23,.05)` | Opening cards, study note |
| `0 8px 24px rgba(28,25,23,.06)` | Branch cards, landing note |
| `0 8px 24px rgba(28,25,23,.08)` | Board cards, hero chip, design frames |
| `0 8px 24px rgba(28,25,23,.1)` | §01 root card, landing success chip |
| `0 8px 24px rgba(28,25,23,.12)` | Study and practice boards |
| `0 8px 24px rgba(28,25,23,.14)` | Practice success chip |
| `0 8px 24px rgba(29,78,216,.16)` | Hot branch card |
| `0 4px 12px rgba(28,25,23,.07)` | Tree nodes |
| `0 1px 3px rgba(28,25,23,.12)` | Active segment |
| `0 1px 2px rgba(29,78,216,.3)` | Hero primary button |

### 1.4 Buttons

| Kind | Spec | Where |
|---|---|---|
| Primary, large | `#1d4ed8` bg, `#fff` text, 500 15px, padding `13px 20px`, radius 9 | Hero "Explore openings →" (adds `0 1px 2px rgba(29,78,216,.3)`); openings "Explore all openings →" (padding `13px 22px`); gallery CTA (padding `14px 20px`, full width, centred, `margin-top:auto`) |
| Primary, small | Same colours, 500 14px, padding `9px 16px`, radius 8 | Landing nav "Start learning" |
| Secondary, large | `#fff` bg, 1px `#e5dfd5`, `#1c1917` text, 500 15px, padding `12px 20px`, radius 9 | Hero "Start with the Italian" |
| Outline, small | Height 36, radius 8, 1px `#e5dfd5`, transparent bg, 500 13px, centred; the 3rd is muted `#6b645b` | Practice "Hint" / "Show move" / "Skip line" (3-col grid, gap 6) |
| Icon square | 36×36, radius 8, 1px `#e5dfd5`, `#fff`, 500 15px glyph `←`/`→`; `#1c1917`, or `#b5ada2` when at the end (no other disabled styling) | Gallery prev/next (gap 8) |
| Step buttons | 5-col grid, gap 4, each height 34, radius 7, `#f4f1ec`, 14px SVG icon in `#1c1917`; the **next** button is primary (`#1d4ed8` bg, white icon) | Study panel (§5.4) |
| Zoom group | White pill, radius 7, 1px border, gap 2; `−` and `+` 26×26 in `#1c1917`, "100%" with padding `0 4px`, 500 12px muted | Study tree header |

The design defines **no hover, active, focus or disabled styles** beyond `a:hover` and the arrow colour. Use design-refresh §4.3 (lift, press, focus ring) for those.

### 1.5 Segmented control (bands, Explore/Practice)

- **Track:** `#f4f1ec` bg, 1px `#e5dfd5`, radius 9, padding 3, gap 2, 500 13px.
- **Segment:** padding `6px 14px` (bands) or `6px 16px` (Explore/Practice), radius 6, `cursor:pointer`.
  - Active: `#fff` bg, `#1c1917` text, shadow `0 1px 3px rgba(28,25,23,.12)`.
  - Inactive: transparent, `#6b645b`.
- → `BandSwitcher` and `ModeToggle` (`.button-group`, `aria-pressed`). Keep the testids `band-<id>`, `mode-explore` and `mode-practice`.

### 1.6 Chips, badges, pills

| Element | Spec |
|---|---|
| Eyebrow pill (hero) | "Five openings · real games · engine-checked"; `#fff`, 1px border, radius 999, padding `6px 12px`, 500 13px muted |
| Move chip (hero) | White pill, 1px border, padding `7px 14px 7px 8px`, shadow `.08`, 500 13px, gap 8. Contains a blue badge (`#1d4ed8` / `#fff`, radius 999, padding `2px 8px`, 12px) reading "3.Bc4", then "Italian Game" |
| Band chip (study header) | "1200+ ▾"; `#f4f1ec`, 1px border, radius 6, padding `3px 8px`, 500 12px muted. The dropdown menu itself is **not designed** |
| "Main line" badge | `#ecf4ee` bg, `#166534` text, radius 5, padding `2px 7px`, 500 11px |
| Success chip | `#fff`, 1px `#bbd7c3`, `#166534`, 600 14px, radius 999, padding `8px 14px 8px 10px`, gap 8. Icon: a 20px green circle (`#166534`) holding a 12px check (`path d="M2.5 6.2l2.3 2.3 4.7-5"`, white stroke 1.8, round caps and joins) |
| Eval chip (landing §02) | "+0.3"; `#fff`, 1px border, radius 6, padding `3px 8px`, 600 12px `#1c1917` |
| Reply pills (landing §01) | Height 24, padding `0 10px`, radius 999, 500 12px, `white-space:nowrap`. Normal: `#fff`/`#1c1917` with a `#e5dfd5` border. Hot (first pill of the hot card): `#1d4ed8` bg, border and `#fff` text |
| "+N" more chip (study tree) | 44×28, radius 999, `#fff`, `1px dashed #b5ada2`, 600 12px muted |
| Side swatch | 10×10, radius 2: Black `#1c1917`; White `#fff` with 1px `#b5ada2` |
| Gallery dots | Height 6, radius 3, gap 7. Inactive 6px wide `#d6cfc3`; active 20px wide `#1d4ed8`; `transition: width .25s, background .25s`; **clickable** |
| Round segments (practice) | 22×6, radius 3, gap 6. Done `#166534`, current `#1d4ed8`, pending `#e5dfd5` |

### 1.7 Cards and panels

| Card | Spec |
|---|---|
| Stat card (gallery) | `#fff`, 1px border, radius 10, padding `14px 16px`, gap 4, no shadow |
| Note card (study) | `#fff`, 1px border, radius 12, padding `16px 20px`, gap 6, shadow `.05` |
| Note card (landing §02) | Same, but padding `18px 20px` and shadow `.06` |
| Board card (landing §02, §03) | `#fff`, **no border**, padding 6, radius 10, shadow `.08`; the board inside has radius 4 |
| Root board card (landing §01) | 232 wide, padding 6, radius 8, shadow `.1` |
| Branch card (landing §01) | 236×92, padding 8, gap 10, radius 10, `#fff`. Normal: 1px border, shadow `.06`. Hot: 1.5px `#1d4ed8` border, accent shadow `.16` |
| Opening card (landing) | `<a>`, `#fff`, 1px border, radius 12, padding `12px 12px 18px`, gap 14, shadow `.05` |
| Tree node (study) | Width 80, padding 6, gap 5, radius 8, `#fff`, 1px border (selected: 2px `#1d4ed8`), shadow `0 4px 12px rgba(28,25,23,.07)` |
| Practice counter | `#faf8f5`, 1px border, radius 10, padding `12px 14px`, gap 2 |
| Panel (landing §01) | `#f4f1ec`, 1px border, radius 12 |

### 1.8 2D board recipe (every flat board, mini and main)

- **Squares:** `repeating-conic-gradient(#b58863 0 25%, #f0d9b5 0 50%) 0 0 / 25% 25%`, which gives a light a8. Our `MiniBoard` and react-chessboard defaults already use these colours.
- **Highlight:** a 12.5% square tinted `rgba(155,199,0,.42)` on the from and to squares of the last move. It sits on every mini board too: tree nodes, branch cards, opening cards and the hero. **Today mini boards have no highlight.**
- **Pieces:** `<img src="pc/<c><T>.svg">` at 12.5%, absolutely positioned (see §7).
- **Coordinates (study and practice boards only):**
  - Files sit bottom-right on rank 1: `bottom:3px; padding-right:4px; text-align:right`.
  - Ranks sit top-left on the a-file: `top:<rank>; left:4px; margin-top:3px`.
  - Both are 600 11px Inter, `pointer-events:none`.
  - Colour is the opposite square colour: `#f0d9b5` on dark squares, `#b58863` on light ones. That matches react-chessboard's `dark/lightSquareNotationStyle`.
  - Only the font and offsets differ from react-chessboard (13px, `bottom:1 right:4` and `top:2 left:2`). → set `alphaNotationStyle` / `numericNotationStyle`.

### 1.9 Headers

**Landing nav** (sticky):
- `position:sticky; top:0; z-index:10`, height **64**, flex space-between, padding `0 120px`.
- Background `rgba(250,248,245,.78)` with `backdrop-filter: blur(14px)`, and a bottom border `1px solid rgba(229,223,213,.7)` that is **always on**. The spec instead adds the border only once scrolled.
- Left: the brand (serif 26px, −.01em) linking to the top.
- Right (gap 28): "Openings" (500 14px `#1c1917`) and the small primary button "Start learning".

**Gallery header** (not sticky):
- Height 64, `grid-template-columns: 1fr auto 1fr`, padding `0 40px`, bottom border, **no background** (the page's `#faf8f5` shows).
- Left (gap 32): brand + "Openings" as a plain span (`#1c1917`, the current page).
- Centre: the band segmented control.
- Right (gap 20, `justify-content:flex-end`): dots, then the arrow buttons.

**Study header** (not sticky):
- Height 64, the same 3-column grid, padding `0 32px`, bottom border, background **`#fff`**.
- Left (gap 32): brand + "Openings" link (500 14px **muted** `#6b645b`).
- Centre (gap 10): opening name (serif 24px) + band chip.
- Right: the Explore/Practice segmented control.

→ Today `.app-header` is flex with `--header-h: 56px`, `padding:10px 20px`, and shows the opening's trunk (`.app-trunk`). **Design: 64px, a 3-column grid, no trunk in the study header.**

### 1.10 Motion the design specifies

| Where | Motion |
|---|---|
| Gallery dots | `transition: width .25s, background .25s` |
| W/D/L bar | `transition: width .4s` (animates between openings) |
| Practice squares | `transition: background .15s` |
| Practice pieces | `transition: left .24s ease, top .24s ease, opacity .2s` (captures fade) |
| Practice: wrong flash | 650ms |
| Practice: opponent reply | 550ms after the learner's move (650ms at a branch-point start). → today 400ms |
| Practice: Show move | Auto-plays 700ms after the ring appears |
| Practice: next line | Auto-starts 2200ms after completion |
| 3D stage | See §4.6 |

Nothing else animates in the design. The landing, the hero board and the §01–§03 visuals are all **static**.

---

## 2. Landing (01) — 1440 wide, full scroll

Measured section offsets in the 1440 render:

| Section | Top | Height |
|---|---|---|
| Nav | 0 | 64 |
| Hero | 64 | 708 |
| §01 | 772 | 1001 |
| §02 | 1773 | 884 |
| §03 | 2657 | 713 |
| Openings | 3370 | 758 |
| Footer | 4128 | 89 |
| **Total** | | 4217 |

Every section after the hero has `border-top: 1px solid #e5dfd5`. The page background is `#faf8f5`.

### 2.1 Hero

**Container:** `grid-template-columns: 1fr 1fr`, gap 40, `align-items:center`, padding `72px 120px 96px`, `min-height:700px`.

**Left column** (flex column, gap 28):
1. Eyebrow pill: "Five openings · real games · engine-checked" (§1.6).
2. `h1`: "Learn chess openings the way they're *actually played*." The italic is on `<em>actually played</em>` and the final period is upright. Serif 68/1.02, −.02em, `text-wrap:balance`. It renders as 3 lines: "Learn chess openings / the way they're / *actually played*."
   - Note the spec's planned h1 differs: "…really played" (§9).
3. `p`: "See every reply your opponents really make at your level, understand why each move works, then drill it until it's automatic." 400 18/1.55, muted, `max-width:480px`, `text-wrap:pretty`.
4. CTA row (gap 12, `margin-top:4px`):
   - Primary large: "Explore openings →" links to the gallery.
   - Secondary large: "Start with the Italian" links to the study.

**Right column** (the tilted CSS board):
- The column is `position:relative; height:540px; display:flex; align-items:center; justify-content:center; perspective:1800px`.
- **Shadow blob:** `position:absolute; left:50%; top:62%; width:560px; height:160px; transform:translate(-50%,-10%); background:radial-gradient(closest-side, rgba(28,25,23,.22), rgba(28,25,23,0)); filter:blur(10px)`.
- **Board:** 420×420, `transform-style:preserve-3d; transform: rotateX(52deg) rotateZ(-30deg)`, the conic squares (§1.8), `border-radius:3px`.
  - The frame is drawn with `box-shadow: 0 0 0 10px #a07650, 0 0 0 11px #8a6240`: a 10px wood frame plus a 1px darker edge. It has no thickness, so there's no side face.
  - Highlights on **f1 and c4**.
- **Pieces stand up:** each `<img>` gets `transform-origin: 50% 88%; transform: rotateZ(30deg) rotateX(-52deg) scale(1.12)`. That exactly counter-rotates the board's tilt, so every piece faces the viewer like a billboard.
- **Position:** after 1.e4 e5 2.Nf3 Nc6 3.Bc4 (FEN `r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R`). It is static: no move animation in the design.
- **Chip:** `position:absolute; right:8px; bottom:36px`; the move chip "3.Bc4 · Italian Game" (§1.6). The visible text is the badge "3.Bc4" followed by "Italian Game".
- → The design-refresh spec planned an animated `HeroBoard` (AnimatedBoard with the gallery's `TILTED` = `rotateX(52deg) rotateZ(-10deg)`, flat pieces). **The design uses −30° and standing pieces.** If it animates, the standing-piece counter-rotation must be applied per piece.

### 2.2 §01 Real games (tree diagram)

**Container:** padding `96px 120px`, flex column, gap 48.

**Header** (`grid 1fr 1fr`, gap 40, `align-items:end`):
- **Left** (gap 16):
  - eyebrow "01 · Real games" (600 12, .08em, uppercase, `#1d4ed8`)
  - h2 "Every branch you'll *actually face*." (serif 52/1.05, −.015em; `<em>actually face</em>`)
- **Right** `p`: "Built from millions of games at your rating, so you learn the replies that show up on your board, ranked by how often they're played." 400 17/1.6, muted, `max-width:460px`.

**Panel** (§1.7): padding `56px 0`, centred. The inner canvas is **880×560**, `position:relative`.
- **Trunk label** at `left:0; top:132px`: "1.e4 e5 2.Nf3 Nc6 **3.Bc4**", 500 12px muted. The last move is a span in `#1d4ed8`, weight 600.
- **Root card** at `left:0; top:164px`: width 232, padding 6, a 220px board showing the position after 3.Bc4 with f1/c4 highlighted.
- **5 branch cards** at `left:320px; top:i*117` (0, 117, 234, 351, 468), each 236×92. Card `i=0` is "hot".
  - Inside each card:
    - A 76px mini board, radius 3, showing the position after the Black reply, with the reply's from/to squares highlighted.
    - A text column (flex column centred, gap 5, `min-width:0`):
      - `"3…Bc5 · 33%"`: 600 14px, with "· 33%" at 500 muted.
      - `"→ 4.c3"`: 500 13px; hot `#1d4ed8`, else `#1c1917`.
      - A 4px bar (`#f4f1ec`, radius 2) whose fill width is the pct; hot `#1d4ed8`, else `#8a8174`.
  - Design data (Italian):

    | Reply | Answer | Pills |
    |---|---|---|
    | 3…Bc5 33% | 4.c3 | 4…Nf6 · 56%, 4…d6 · 21%, 4…Qe7 · 9% |
    | 3…Nf6 29% | 4.Ng5 | 4…d5 · 78%, 4…Bc5 · 12% |
    | 3…h6 17% | 4.d4 | 4…exd4 · 64%, 4…d6 · 22% |
    | 3…d6 7% | 4.d3 | 4…Nf6 · 48%, 4…Be7 · 30% |
    | 3…Nd4 5% | 4.Nxd4 | 4…exd4 · 91%, 4…Qg5 · 6% |

- **Pills** at `left:600px`, centred on the card's middle `cy = top+46`, spaced 30px: `py = cy + (j-(n-1)/2)*30`, `top = py-12`.
- **SVG connectors** (`<svg width=880 height=560 fill=none>`):
  - Root to card: from the root's right edge (232, 280) to the card's left edge (320, cy). Curves use `M232 280 C276 280 276 cy 320 cy`; the middle card's is a straight `L`. Stroke `#8a8174` 1.5; the hot path `#1d4ed8` 2.5.
  - Card to pill: `M556 cy C578 cy 578 py 600 py`, stroke `#8a8174` 1.2. Even the hot pill's connector is grey.
- → **Data:**
  - Cards: `openings.stats.json` `[italian][DEFAULT_BAND].branches` (san, share, reply) with `moveLabel(trunk.length, san)` / `moveLabel(trunk.length+1, reply)`.
  - Pills: `branch.children` with `moveLabel(trunk.length+2, san) + ' · ' + formatPercent`.
  - Real values differ from the design's: d6 26%, h6 7%, Nf6 79%, an extra Nxe4 5%, exd4 73% and 99%, and so on. **Render all children (≤5)**; the design shows ≤3.
- → **Visually** this is today's `GalleryStage` level-1 cards and level-2 pills, restyled: horizontal card with the board left and text right, a bar, and the pills column. The design-refresh spec planned a live `GalleryStage` here. The design draws it **static and already laid out**.

### 2.3 §02 Engine-checked

**Container:** padding `96px 120px`, `grid-template-columns: 1fr 560px`, gap 96, `align-items:center`.

**Left** (gap 16):
- eyebrow "02 · Engine-checked"
- h2 "Stockfish checks *every move*."
- `p` (max 440): "Popular isn't always good. Every line is verified by the engine, and each move comes with a short note on the idea behind it, so you remember the why, not just the what."

**Right** (flex column, gap 16):
1. **Board row** (flex, gap 10):
   - **Eval bar:** 12px wide (`flex:none`), radius 3, `#1c1917` bg, 1px `#e5dfd5` border, flex column `justify-content:flex-end`, with a `#fff` fill at **56%** height from the bottom. No label.
   - **Board card** (flex 1, §1.7): the position after 3.Bc4, f1/c4 highlighted.
   - **SVG arrow overlay** (`viewBox 0 0 100 100`, inset 0) from c4 to f7:
     - `<line x1=31.25 y1=56.25 x2=64.4 y2=23.1 stroke=#1d4ed8 stroke-opacity=.75 stroke-width=2.2 stroke-linecap=round>`
     - head `<path d="M68.75 18.75 L60.4 22.3 L65.2 27.1 Z" fill=#1d4ed8 fill-opacity=.75>`
2. **Caption row** (`margin: -6px 0 0 22px`, space-between, 600 12px muted): the eval chip "+0.3" left; "Stockfish 17 · depth 32" right.
3. **Note card** (`margin-left:22px`, §1.7):
   - title "Why 3.Bc4" (600 14px)
   - text "The bishop aims straight at f7, the weakest square in Black's camp, defended only by the king." (400 14/1.55 muted)

→ **Mapping:**
- Eval bar: `EvalBar`. The design's is slimmer (12px, no label) than the study's.
- Board: `StudyBoard` / `MiniBoard`.
- Arrow: react-chessboard `arrows`. The design-only arrow has no data; hardcode the landing's or drop it.
- Note: `MoveNote`. Its title format "Why {moveLabel}" stays here.
- Caption: `evals.engine` / `evals.depth`, which today are "Stockfish 19 (npm stockfish@19.0.0, single-threaded NNUE)" and 20. Render it as **"Stockfish 19 · depth 20"**.
- Real eval after 3.Bc4 is **+0.1** (`cp 12`), not +0.3.
- Real note: "This is the Italian Game: the bishop aims at f7, the weakest point in Black's camp, and clears the way for quick castling."
- The spec planned an auto-playing `LandingDemo` here. **The design is a single static position.**

### 2.4 §03 Practice

**Container:** padding `96px 120px`, `grid-template-columns: 520px 1fr`, gap 96, `align-items:center`. The board is on the **left**.

- **Board card** (§1.7, 520 wide, `position:relative`): the position after **4.c3** in the Giuoco line (`r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R`), c2/c3 highlighted.
- **Chip:** the success chip "Line complete!" at `position:absolute; left:50%; top:-18px; transform:translateX(-50%)`. It straddles the card's top edge, with shadow `.1`.
- **Right** (gap 16):
  - eyebrow "03 · Practice"
  - h2 "Drill it until *it sticks*."
  - `p` (max 440): "Play your side from memory against the replies people really make. Miss a move and you'll see the right one, then the line comes back until you get it."
  - **Copy promises a feature we don't have** ("the line comes back"); see §8.

→ The spec planned `PracticeDemo`, which plays a line with a status chip. **The design is static and shows only the end state.**

### 2.5 Openings strip

**Container:** padding `96px 120px 112px`, flex column, gap 48, `align-items:center`.

**Heading** (centred, gap 12):
- h2 "Five openings, *every level*."
- `p` (400 17/1.6 muted): "Pick your rating band from 800 to 2000+. The tree adapts to what's played there." **The bands are fake**; see §8.

**Grid:** `repeat(5, minmax(0,1fr))`, gap 20, width 100% (1200), so each card is 224 wide with a 200px board.
- Card (§1.7) contents:
  - a board with radius 6, showing the trunk end with the last move highlighted
  - a text block (gap 6, padding `0 4px`):
    - name (serif 26/1.1)
    - moves (500 12.5px `#1c1917`)
    - "{share} of games" (400 12.5px muted)
- Design data:

  | Opening | Trunk | Share |
  |---|---|---|
  | Italian Game | 1.e4 e5 2.Nf3 Nc6 3.Bc4 | 6% |
  | Ruy Lopez | 1.e4 e5 2.Nf3 Nc6 3.Bb5 | 6% |
  | Scotch Game | 1.e4 e5 2.Nf3 Nc6 3.d4 | 3% |
  | London System | 1.d4 d5 2.Bf4 | 5% |
  | Queen's Gambit | 1.d4 d5 2.c4 | 4% |

- **Links:** every card is `href="#s2"` (the gallery) in the design. The spec planned `#/learn/<id>`.
- **CTA:** "Explore all openings →" (primary large, padding `13px 22px`).

→ `OPENINGS`/`AVAILABLE` order.
- Trunk: `formatLine(sanLine(trunk))`.
- Share: `formatPercent(stats[id][DEFAULT_BAND].reach)`. Real values are 6% / 3% / 1% / 2% / 5% (or 4%).
- Board: `MiniBoard` of the trunk's final FEN, plus a new last-move highlight.
- **Scotch trunk is 4.Nxd4 in our data** (7 plies), not 3.d4.

### 2.6 Footer

- Padding `32px 120px`, flex space-between, 400 13px muted.
- **Left:** "Chess *Tree*" (serif 18px `#1c1917`), then the text "  · Game data from Lichess. Analysis by Stockfish." There are 2 spaces before the "·" in the source.
- **Right** (gap 24, plain spans, **not links**): "Openings", "About", "© 2026". **No About page exists.**

---

## 3. Openings gallery (02) — 1440×900

**Frame:** a full-viewport column: 64px header (§1.9), then `flex:1`, `display:grid; grid-template-columns: minmax(0,2fr) minmax(0,1fr)`. At 1440 that's a **960px stage | 480px panel**, 836px tall.

### 3.1 Header

- **Left:** brand + "Openings".
- **Centre:** band segmented control: "800+", "1200+" (active), "1600+", "2000+".
- **Right:** 5 dots (clickable, set the index) and the `←` `→` buttons, coloured `#b5ada2` at the ends.
- **Keys:** ←/→ step through the openings (ignored while the study is in Practice; that's an artefact of one design component holding all screens).
- → `Gallery.tsx`. Keep 3 real bands. Today's `.g-dots` are `aria-hidden` and not clickable. **Design: clickable.**

### 3.2 Stage column (left)

- **Background:** `radial-gradient(120% 90% at 50% 70%, #faf8f5 0%, #f4f1ec 60%, #ece7df 100%)`, `border-right: 1px solid #e5dfd5`, `position:relative`.
- **Canvas:** `<opening-stage opening={index}>` fills it (`position:absolute; inset:0`), transparent WebGL over the gradient.
- **Top-left overlay** (`left:28px; top:24px`, flex column gap 4, `pointer-events:none`):
  - "MOST PLAYED REPLIES · {band label}" (micro label 600 11px .08em uppercase muted)
  - the trunk, e.g. "1.e4 e5 2.Nf3 Nc6 3.Bc4" (500 13px `#1c1917`)
- **Bottom-left hint** (`left:28px; bottom:22px`, 400 12px muted, `pointer-events:none`): "Move your cursor to look around".

### 3.3 Right panel

**Container:** padding `56px 48px 40px`, flex column, gap 24. The CTA is pushed to the bottom with `margin-top:auto`.

1. **Identity** (gap 10):
   - "C50 · 1 / 5" (600 12px, .06em, muted). → `opening.eco + ' · ' + (index+1) + ' / ' + count` (as today).
   - h1 "Italian Game" (serif 64/1, −.02em). → `config.name` (`gallery-title`).
   - "1.e4 e5 2.Nf3 Nc6 3.Bc4" (600 15px `#1d4ed8`). → `formatLine(sanLine(trunk))`.
   - blurb `p` (`margin:4px 0 0`, 400 15/1.55 muted, `text-wrap:pretty`). → `config.blurb`. The design's copy differs from ours (§8).
2. **W/D/L** (gap 8):
   - **Bar:** height 10, radius 5, `overflow:hidden`, 1px `#e5dfd5` border. Three segments sized by width %: White `#fff`, Draw `#b5ada2`, Black `#1c1917`, each with `transition: width .4s`.
   - **Labels:** flex space-between, 500 12.5px muted: "White 51%" | "Draw 4%" | "Black 45%".
   - → Today it's one text line, "White 51% · Draw 4% · Black 45%". **Design: three spans spread across the width.**
   - The designer's 924px captures show each label wrapped onto two lines. That's a capture artefact; the 1440 render shows one line each.
3. **Stats grid** (`grid 1fr 1fr`, gap 10). Four stat cards (§1.7); value serif 34/1, caption 400 13/1.35 muted:

   | Value (design) | Caption | → current |
   |---|---|---|
   | "6%" | `of games at this level` | `gallery-reach` (same) |
   | "45" | `lines to learn` | `gallery-lines` (same) |
   | "7" — **a count** | `opponent replies you can punish` | today `gallery-punish` shows `1 in N` (punishRate). Design: an integer → `stats.punishable` (Italian 1400–1800 = **17**; London = **0**) |
   | "+0.1" | `engine eval` | today's caption is "engine eval after the opening". **Design: shorter** |

4. **CTA:** primary, full width, centred. The design source reads `Study the {{ g.name }} →`; it **renders as "Study theItalian Game→"** (see §10). Intended: **"Study the Italian Game →"**, which is today's `gallery-cta` text. Links to `#/learn/<id>`.

---

## 4. `opening-stage.js` — three.js gallery stage

### 4.1 Packaging

- An IIFE that defines the custom element `<opening-stage>` (`customElements.define`, guarded).
- `static observedAttributes = ['opening']`. An attribute or property change calls `play(idx)` once ready, and is a no-op if the value is unchanged and it has already played.
- **three is loaded dynamically:** `const T = await import('https://unpkg.com/three@0.160.0/build/three.module.js')`.
  - **Port:** `npm i three @types/three` and import statically inside the gallery's lazy chunk only. Never import it into the main or landing chunk; three is hundreds of KB.
  - The code uses only stable APIs: `WebGLRenderer`, `Scene`, `PerspectiveCamera`, `HemisphereLight`, `DirectionalLight`, `Mesh`, `Group`, `PlaneGeometry`, `BoxGeometry`, `LatheGeometry`, `ExtrudeGeometry`, `Shape`, `TubeGeometry`, `RingGeometry`, `CubicBezierCurve3`, `Vector2/3`, `CanvasTexture`, `SRGBColorSpace`, `MeshStandardMaterial`, `MeshPhysicalMaterial`, `MeshBasicMaterial`, `ShadowMaterial`, `PCFSoftShadowMap`.
  - Check deprecation warnings on whichever version gets installed.
- **Setup order:**
  1. `await import(three)`
  2. `await document.fonts.load('600 30px Inter'); await document.fonts.ready` (errors swallowed)
  3. `await loadImgs()`: 12 `new Image()` of `pc/<c><T>.svg` into the global `IMG`, resolving on load **or** error
  4. build the renderer and scene
  5. `play(op)` and `loop()`
- **No `window` globals or debug hooks** exist in this file. The JSON overlays in `shots/d3.jpg` and `d4.jpg` were the designer's temporary debug:
  - `d3` reads `{"ready":true,"tok":1,"op":0,"n":32,"tw":33,"p0":{"y":1.39996,"sc":0.0854,"k":1,"vis":true},"br":false,"ch":36}`; `d4` reads `brG true n 32`.
  - **What they show:** a stalled capture in which the 32 pieces sit at their drop-in start (y≈1.4, scale≈.085) with 33 tweens pending. That is rAF not ticking (background or headless).
  - The empty-board shots (`01-d2`, `01-z`, `02-d2`; the dark speck above the board is the 32 collapsed pieces) are the same state.
  - **For the port:** expose state as data attributes on the wrapper, as today's `GalleryStage` does with `data-phase`/`data-played`, never as window globals.

### 4.2 Renderer, scene, camera, lights (verbatim constants)

```js
r = new WebGLRenderer({antialias:true, alpha:true, preserveDrawingBuffer:true})
r.setPixelRatio(Math.min(2, devicePixelRatio||1)); r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap
canvas css: position:absolute; inset:0; width:100%; height:100%; display:block
cam = new PerspectiveCamera(34, 1, .1, 200)            // fov 34; aspect set on resize
new HemisphereLight(0xfffaf0, 0xcfc4b2, 1.5)
dl = new DirectionalLight(0xfff6e8, 2.2); dl.position.set(-5,16,9); dl.castShadow = true
dl.shadow.mapSize.set(2048,2048); dl.shadow.camera = {left:-9,right:9,top:9,bottom:-9,near:1,far:40}
dl.shadow.radius = 4; dl.shadow.bias = -.0005            // radius is ignored by PCFSoftShadowMap
ground = Mesh(PlaneGeometry(80,80), ShadowMaterial({opacity:.13})); rotation.x=-π/2; y=-.42; receiveShadow
```

- **Alpha:** the clear colour is transparent, so the CSS radial gradient is the backdrop.
- **Tone mapping:** none (the default), with the default sRGB output.
- **`preserveDrawingBuffer:true`:** exists for the design tool's screenshots. Drop it unless e2e needs `toDataURL`, since it costs performance.
- **Resize:** a `ResizeObserver` on the element calls `renderer.setSize(clientWidth||960, clientHeight||800, false)` and updates the camera aspect.

### 4.3 Board

1 world unit = 1 square. `sqPos(s) = { x: file-3.5, z: 3.5-(rank-1) }`, so a1 is at (−3.5, +3.5) on the near side (the camera sits at +z) and rank 8 is far.

- **Frame:** `Mesh(BoxGeometry(8.7, .4, 8.7), MeshStandardMaterial({color:0x9a6c45, roughness:.6}))` at `y=-.2`, casting and receiving shadows. That gives a .35 border and a .4 thick slab.
- **Top:** `Mesh(PlaneGeometry(8,8), MeshStandardMaterial({map, roughness:.7}))`, `rotation.x=-π/2`, `y=.002`, receiving shadows.
  - The map is a `CanvasTexture` of a 512² canvas with 64px squares: `((i%8)+floor(i/8))%2 ? '#b58863' : '#f0d9b5'`, so a8 is light. It has `colorSpace=SRGBColorSpace` and `anisotropy=8`.
- **Last-move highlights:** 2 × `Mesh(PlaneGeometry(1,1), MeshBasicMaterial({color:0x9bc700, transparent:true, opacity:.42, depthWrite:false}))`, flat at `y=.006`, hidden until a move.
- **Group:** everything board-related is under `boardG` (a `Group`): frame, top, 2 highlights and pieces, so 36 children with 32 pieces.

### 4.4 Pieces (procedural; no models, no SVGs)

**Materials:**
- White: `MeshPhysicalMaterial({color:0xf3e8d2, roughness:.38, clearcoat:.4, clearcoatRoughness:.4})`
- Black: `MeshPhysicalMaterial({color:0x2a2420, roughness:.32, clearcoat:.5, clearcoatRoughness:.3})`
- Every mesh has `castShadow` and `receiveShadow`.

**Geometry:** `LatheGeometry(points, 40)` profiles, with x = radius and y = height.

```js
base = r => [[0,0],[r,0],[r,.07],[r*.86,.11],[r*.86,.16]]
arc  = (cy, rad, from=-75) => for a in from..90 step 15: [max(0, rad*cos a), cy + rad*sin a]
P: [...base(.33),[.18,.22],[.11,.44],[.19,.47],[.19,.51],[.09,.53],...arc(.65,.14)]                         // h ≈ .79
R: [...base(.36),[.25,.22],[.2,.62],[.28,.66],[.28,.88],[.21,.88],[.21,.82],[0,.82]]                        // cupped top, h .88
B: [...base(.35),[.2,.22],[.11,.64],[.2,.68],[.2,.71],[.1,.73],[.16,.8],[.17,.88],[.12,.98],[.04,1.04],...arc(1.09,.055,-60)]
Q: [...base(.38),[.23,.22],[.12,.8],[.24,.84],[.24,.87],[.14,.9],[.23,1.04],[.2,1.08],[.08,1.1],...arc(1.16,.07,-60)]
K: lathe [...base(.39),[.24,.22],[.13,.88],[.25,.92],[.25,.95],[.15,.98],[.22,1.14],[0,1.16]]
   + BoxGeometry(.07,.26,.07).translate(0,1.28,0) + BoxGeometry(.2,.07,.07).translate(0,1.3,0)       // cross; h ≈ 1.41
N: lathe [...base(.36),[.24,.22],[.21,.34],[0,.36]]
   + head = ExtrudeGeometry(Shape([[-.17,.28],[.19,.28],[.13,.5],[.27,.64],[.31,.76],[.24,.86],[.08,.93],
            [-.02,1.02],[-.07,.9],[-.18,.74],[-.22,.52]]), {depth:.2, bevelEnabled:true, bevelThickness:.04,
            bevelSize:.035, bevelSegments:3}).translate(0,0,-.1)
   head mesh rotation.y = white ? +π/2 : −π/2        // knights face the opponent
```

Geometries are built once and shared. Each piece is a `Group` of meshes with `userData {t, c}`.

### 4.5 Reply cards (canvas textures, billboarded)

**Texture** `cardTexture(br, pos, uci, hot)`: a 2D canvas at **360×468 logical ×2** (720×936 px).
1. `roundRect(3,3,354,462, r=22)`, filled `#fff`. Stroke `lineWidth hot?5:2`, `strokeStyle hot?'#1d4ed8':'#e5dfd5'`.
2. Board at (24,24), 312×312 (39px squares), clipped to a radius-8 rect, in the same two colours.
3. Highlights `rgba(155,199,0,.42)` on the reply's from and to squares.
4. Pieces drawn as `drawImage(IMG[cT], …, 39, 39)`: the pc/ SVGs of the position **after the Black reply**.
5. Text at baseline y=384: `br[0]` (e.g. "3…Bc5"), `'600 36px Inter'`, `#1c1917`. Right after it, `' · ' + pct + '%'` at `'500 36px Inter'`, `#6b645b`.
6. Text at baseline y=424: `'→ ' + reply` (e.g. "→ 4.c3"), `'600 30px Inter'`, `hot ? '#1d4ed8' : '#1c1917'`.
7. Bar at (24,444): a 312×8 track (radius 4, `#f4f1ec`) with a fill `max(8, 312*pct/100)` wide in `hot ? '#1d4ed8' : '#8a8174'`.
8. `CanvasTexture`, `colorSpace = SRGBColorSpace`, `anisotropy = 8`.

**Mesh:** `Mesh(PlaneGeometry(2.75, 3.58), MeshBasicMaterial({map, transparent:true, toneMapped:false}))`. That's the 360:468 aspect, unlit.

**Placement** for branch i of nB, where `uu = i-(nB-1)/2` (−2..2 for 5):

```js
cardP = Vector3(uu*3.05, 4.1 + (1-|uu|/2)*.45, -5.4 + |uu|*.8)
```

- x = −6.1, −3.05, 0, 3.05, 6.1.
- y: the centre card is highest (4.55); |uu|=1 is 4.325; |uu|=2 is 4.1.
- z: the centre is furthest back (−5.4); |uu|=1 is −4.6; |uu|=2 is −3.8.
- So the cards form a shallow arc behind and above the board. The top reply (i=0) is the **leftmost**.

**Billboard and bob:** every frame, `card.quaternion.copy(cam.quaternion)` and `y = base + sin(t*1.1 + i*1.3)*.07`.

**Interaction:** none. No raycasting, hover or click; the gallery CTA is the only way in.

**Second-level replies:** the 3D design does **not** show them (no pills). Today's gallery shows them, from `Branch.children`.

### 4.6 Curves and rings

- **Curve:** from the reply's **destination square** on the current (trunk-end) board, up to the bottom of its card. The move itself is not played on the 3D board.
  ```js
  st  = Vector3(tp.x, .12, tp.z);  end = cardP + (0, -1.82, 0)
  curve = CubicBezierCurve3(st, st+(0,2.4,0), end+(0,-1.6,0), end)
  TubeGeometry(curve, 80, hot ? .045 : .022, 8, false); MeshBasicMaterial({color: hot ? 0x1d4ed8 : 0x8a8174})
  ```
- **Ring marker** on that square: `RingGeometry(.26, .36, 40)`, flat at `y=.01`, `MeshBasicMaterial({color, transparent:true, opacity: hot?.9:.6, depthWrite:false})`.
- **Highlight for the top reply:** blue, a thicker tube, an opaque ring, and a blue 5px card border plus blue "→ reply" text and bar.

### 4.7 Animation sequence (`play(idx)`) and timings

The tween engine is a list of `{t0, dur, fn, res}`. Each frame computes `k = (now-t0)/dur`: it skips while `k<0`, calls `fn(1)` and resolves when `k≥1`, and otherwise calls `fn(k)`. `wait(ms)` is an empty tween.

```js
ease     = k => k<.5 ? 4k³ : 1-(-2k+2)³/2           // cubic in-out
easeBack = k => 1 + 2.5(k-1)³ + 1.5(k-1)²            // back-out overshoot (c1 = 1.5)
```

1. **Reset:**
   - `++token`; resolve every pending tween (without finishing it) and clear the list.
   - Dispose the branch group: tube geometries, materials, card textures.
   - Hide the highlights and remove the pieces. Piece geometries and materials are shared, so they aren't disposed.
2. **Drop-in, t = 0:** all 32 pieces of the start position appear in FEN order (a8…h1). Piece n has delay `n*14ms` and duration **380ms**, with `y = 1.4*(1-ease(k))` and `scale = easeBack(k)` (pops with overshoot). The last one finishes at ≈ 814ms.
3. **`await wait(700)`:** from t = 0, so the first move overlaps the tail of the drop-in.
4. **Trunk moves:** for each UCI in the trunk, `move(u, 600)` then `wait(160)`, so **760ms per ply**.
   - Highlights jump to from/to at the move's start.
   - Slide: x/z by `ease(k)`; `y = sin(πk)*hop`, where hop is **1.2 for knights** and .55 otherwise.
   - Captured piece: scales from 1 to 0 over `dur*.5` (300ms), starting at `dur*.55` (330ms), then it's removed.
   - Castling (king moves 2 files): the rook slides too, with hop .8.
5. **`wait(250)`.**
6. **Branches:** for each branch i, with `d = i*140ms`:
   - ring pops 0 → 1 with `easeBack` over **260ms** at `d`
   - tube draws over **720ms** with `ease` at `d+120`, using `setDrawRange(0, floor(total*ease(k)/6)*6)` (it grows from the square up)
   - card pops with `easeBack` over **460ms** at `d+700`
7. **Totals:**
   - Italian (5 plies): branches start at 700 + 5×760 + 250 = **4750ms**, and the last card lands ≈ 1720ms later (**≈ 6.5s**).
   - Scotch (our 7-ply trunk) would take ≈ 8s; the London and QG (3 plies) take ≈ 5s.
8. **Token cancel:** every `await` checks `tok !== this._token` and returns early.

### 4.8 Render loop and camera parallax

The loop is a continuous `requestAnimationFrame` that never idles; idle sway and card bob need it.

```js
pointermove on element: mx = (clientX-left)/width - .5 ; my = (clientY-top)/height - .5   // −.5..+.5
pointerleave: mx = my = 0
per frame: cmx += (mx - cmx) * .05 ; cmy += (my - cmy) * .05                               // per-frame lerp (frame-rate dependent)
az = .42 + sin(t*.14)*.16 + cmx*.35 ;  R = 21.5 ;  H = 12.2 - cmy*2.2                      // t in seconds
cam.position.set(sin(az)*R, H, cos(az)*R) ; cam.lookAt(.3, 2.3, -1.2)
```

- **Azimuth:** .42 rad ± .16 (idle sway, period ≈ 45s) ± .175 (mouse).
- **Height:** 12.2 ± 1.1. Mouse up raises the camera.
- **No reduced-motion handling at all.**
- **Lifecycle gaps:**
  - `disconnectedCallback` only cancels rAF. The renderer and GL context, `ResizeObserver` and pointer listeners are never disposed.
  - **The React port must dispose everything on unmount** and survive StrictMode double-mount.

### 4.9 Switching openings and bands

- **Openings:** ←/→, the arrow buttons and the dots set the gallery index, which sets the `opening` attribute and calls `play(idx)`. That's a **hard restart**: no exit animation, and the pieces drop in again.
- **Bands:** a band change does **not** touch the stage. Its data is hardcoded per opening (the `OPENINGS` constant in the file). Only the "MOST PLAYED REPLIES · {band}" label changes.
- **Port data:**
  - Trunk: `config.trunk`.
  - Branches: `stats[id][band].branches` (san, share, reply), which has 3–5 entries, so use the `nB`-relative `uu` spacing.
  - Each branch's UCI/destination square: replay the SAN on the trunk-end FEN with chess.js. Stats store only SAN.
  - The card's after-reply position: chess.js.
  - Card labels: `moveLabel(trunk.length, san)`, `formatPercent(share)`, `moveLabel(trunk.length+1, reply)`. `reply` can be `null`; the design has no string for that. Today it's `''`.
  - Remount or replay on `opening × band`, as today's `key={id:band}`.

### 4.10 Stage data in the file vs our real data

| Opening | Design (file) | Our real data |
|---|---|---|
| Italian | Matches our `1400-1800` branches and replies exactly | — |
| Ruy | a6 52 / Nf6 24 / Bc5 9 / d6 6 / Nge7 3 | 1400–1800: d6 26 / a6 22 / Nf6 17 / Bc5 12 / Nge7 6 |
| Scotch | Trunk ends at **3.d4** (exd4 78 …) | Trunk ends at **4.Nxd4** |
| London | Nf6 38 / c5 21 … | Nf6 25 / Nc6 25 / e6 18 / Bf5 15 / c5 5 |
| Queen's Gambit | e6 34 / c6 27 … | dxc4 27 / e6 25 / c6 18 / Nf6 16 |

**Use our stats.**

---

## 5. Study — Explore (03)

**Frame:** 64px header (§1.9), then `grid-template-columns: 380px minmax(0,1fr) 260px`, giving **380 | 800 | 260** at 1440, 836 tall. → today `.app-body` is `380px 1fr` with the moves panel inside `.study`; the design makes it a 3-column page grid.

### 5.1 Header (centre)

- "Italian Game" (serif 24) → `config.name` (the `h1`).
- Band chip "1200+ ▾" → a **dropdown** replacing the segmented `BandSwitcher` in the study header. The menu isn't designed.
- Today's header also shows the trunk line (`.app-trunk`); **the design drops it**.

### 5.2 Left — "Opening tree" panel

- **Panel:** `border-right`, `#f4f1ec` bg, flex column.
- **Header** (52px, padding `0 20px`, `border-bottom`, space-between):
  - "Opening tree" (600 13px)
  - the zoom group "− 100% +" (§1.4). → React Flow `zoomOut`/`zoomIn` plus a live `Math.round(zoom*100)%` readout. Today: `<Controls/>` (zoom, fit, lock) and the **Expand all / Collapse** buttons, which the design omits.
- **Canvas:** `background-image: radial-gradient(#ddd6cb 1px, transparent 1px); background-size: 16px 16px`, i.e. a dot grid. → React Flow `<Background variant="dots" gap={16} color=#ddd6cb>`.
- **Tree content** (absolute, `left:20 top:24`, 340×600). This is a **top-down vertical tree**.
  - **Node card** (§1.7):
    - width 80, padding 6, a 68px board (radius 3) showing that node's position with its last move highlighted
    - a label row: flex space-between, 600 11px. Move in `#1c1917`, or `#1d4ed8` when selected; % in 500 muted.
    - **Card height ≈ 100.**
  - **Selected node:** 2px `#1d4ed8` border and blue move text.
  - **Grid:**
    - columns at x = 14, 104, 194 (90px pitch); the "+N" chips at x=284
    - rows at y = 8, 168, 328, 488 (160px pitch)
    - the root centred at x=104
  - **Connectors** run from the parent's bottom-centre to the child's top-centre: `M px,py C px,py+30 cx,py+30 cx,py+60`. Two variants:
    - the parent's bottom at y = node y+100 and the child's top 60px lower
    - for "+N" chips: `C px py+30 306 py+42 306 py+92`
  - **Edge colours:** stroke `#8a8174` at 1.3; the **path to the selected node** is `#1d4ed8` at 2.2.
  - **"+N" chips** (§1.6) sit at the end of a row (x=284, about mid-card) and are connected by an edge. They summarise **siblings not shown**: the root shows 3 of 5 replies and "+2", the selected node 3 + "+3", and 4.c3 shows 2 + "+3".
  - Design labels: "3.Bc4" (root, no %), "3…Bc5 33%" (selected), "3…Nf6 29%", "3…h6 17%", "4.c3 41%", "4.O-O 27%", "4.b4 8%", "4…Nf6 56%", "4…d6 21%".
- → `TreeCanvas` + `PositionNode` + `layout.ts`. Today the layout is **left→right** with `NODE_WIDTH 168 × NODE_HEIGHT 216`, and each node shows:
  - "3…Bc5 · 33%" on top
  - a 136px board
  - "→ 4.c3" below
  - a material chip
  - a `node-toggle` "+N" or "−" (collapsed children)

  **The design is one card per ply** (Black-move and White-move cards alternate), with several White moves per Black node (4.c3 / 4.O-O / 4.b4). **Our data has exactly one White reply per node** (opponent move + learner move in one `TreeNode`). See §8 for the mapping decisions.

### 5.3 Centre — board and note

- **Column:** flex column `align-items:center`, `padding-top:28px`. Inner width **648**, gap 14.
- **Board row** (flex, gap 12, height 620):
  - **Eval bar:** 14 wide, radius 3, `#1c1917` bg, 1px `#e5dfd5` border, `position:relative`.
    - White fill from the bottom (`flex-direction:column; justify-content:flex-end`), 55% in the design.
    - Label `position:absolute; bottom:4px; left:0; right:0; text-align:center`, 700 7.5px `#1c1917`: "+0.3". **It clips to "+0."** (§10).
    - → `EvalBar`. Ours is 28px wide with an 11px label that flips to the top when Black is better. **Keep a label width that fits.**
  - **Board:** 620×620, radius 4, `overflow:hidden`, shadow `0 8px 24px rgba(28,25,23,.12)`, coordinates per §1.8, highlight f8/c5.
    - → `StudyBoard`. Today `--board-size` is 700px at 1440×900; **the design is 620**.
- **Note card** (§1.7, under the board, the full 648 width):
  - **Title row** (flex, `align-items:center`, gap 10):
    - "3…Bc5 — Giuoco Piano" (600 14px)
    - the "Main line" badge
  - **Text:** "Black mirrors White's bishop and eyes f2. White's main try is 4.c3, preparing d4 to seize the centre." (400 14/1.55 muted)
  - → `MoveNote` (`note-below`). Title format: **`${moveLabel(cursor, san)} — ${opening name}`**, plus the **"Main line" badge when the move is `children[0]`** (the most-played reply and the main line at that step).
    - Today the title is "Why {label}", with "Starting position" at cursor −1.
    - The opening name comes from the `TreeNode.opening.name` reached at that ply. For example the Bc5 node is "Italian Game: Classical Variation", **not** the design's "Giuoco Piano". See §8 for trunk plies and between-node plies.
    - The text comes from `notes.json`. The real note for 3…Bc5 is "Black develops the bishop to its most active square, aiming at White's weak f2 pawn just as White's bishop aims at f7."

### 5.4 Right — moves panel (260)

- **Panel:** `border-left`, `#fff`, flex column `min-height:0`.
- **Material row, top** (height 48, padding `0 18px`, `border-bottom`, space-between, 500 13px):
  - left: the black swatch + "Black"
  - right: "—" (muted) when Black has no lead
- **Opening block** (padding `18px 18px 14px`, gap 6, `border-bottom`):
  - "Italian Game: Classical Variation" (serif 22/1.15)
  - "33% of games · 36,960,726 games" (400 12.5px muted)
  - → `panel-opening` / `panel-stats`. Today they read "C50 Italian Game: …" (**the design drops the ECO**) and "33% of games at this level · 36,960,726 games" (**the design drops "at this level"**). These values are our real data (`pathShare` and `games` of the Bc5 node).
- **Step buttons** (grid of 5, gap 4, padding `10px 12px`, `border-bottom`). Inline SVG icons, 14×14 (`viewBox 0 0 14 14`) unless noted:
  1. first: `M2 2v10M12 2L5 7l7 5z`, stroke and fill `#1c1917` 1.5
  2. prev: `M10 2L4 7l6 5z`
  3. **next (primary blue):** `M4 2l6 5-6 5z`, fill and stroke `#fff`
  4. last: `M12 2v10M2 2l7 5-7 5z`
  5. replay (15×15, `viewBox 0 0 16 16`): `M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3`, stroke 1.5, round caps

  → `step-start`, `step-prev`, `step-next`, `step-end`, `replay-branch`. Today they're text glyphs ⏮ ◀ ▶ ⏭ ↻, and replay renders **only** for non-root nodes. **The design always has 5 columns. No disabled style is designed.**
- **Move list** (`flex:1; overflow:auto`, 500 14px):
  - Row: `grid-template-columns: 40px 1fr 1fr`, `border-bottom: 1px solid #f4f1ec`.
  - Number cell: `#f4f1ec`, muted, padding `8px 0`, centred, 13px, e.g. "1.".
  - Move cells: padding `8px 12px`.
  - **Current move:** `#1d4ed8` bg, `#fff` text, **600**.
  - → `MoveRows` + `move-cell` buttons with `aria-current="step"`.
- **Material row, bottom** (48px, `border-top`): the white swatch + "White"; right "+1" in `#166534`, 600.
  - → `MaterialRow`. Today it shows **captured-piece icons** + "+N" in muted. **The design shows only the label, the lead (green) or "—", and no icons.** The "+1" is fake; the position is level.

---

## 6. Study — Practice (03)

**Frame:** the same header; Practice is active in the segmented control. The body is `grid-template-columns: minmax(0,1fr) 340px`, i.e. **1100 | 340**. **There is no tree panel** ("The tree is hidden, so it's all from memory").

### 6.1 Board area (left)

- **Area:** `#f4f1ec` bg, flex centred both ways. The column is 680 wide with gap 12.
- **Top label row** (flex space-between, 500 13px):
  - left: the black swatch + "Opponent · typical {band} replies". It renders as "Opponent · typical␣␣1200+␣␣replies" with 8px flex gaps; see §10.
  - right: "Thinking…" (muted) while the opponent is replying, else empty.
- **Board:** 680×680, radius 4, shadow `.12`, coordinates per §1.8.
  - **No eval bar, no material rows, no why-note in Practice.** → Today Practice shows all three, plus the tree.
- **Square layers** (64 divs, clickable):
  - background last-move `rgba(155,199,0,.42)`, overridden by selected `rgba(29,78,216,.34)`, overridden by wrong `rgba(185,28,28,.5)`
  - ring `inset 0 0 0 4px rgba(29,78,216,.85)` on hint squares
  - `cursor:pointer` on own pieces, or anywhere once a piece is selected
  - `transition: background .15s`
- **Pieces:** `<img>`, `pointer-events:none`, `transition: left .24s ease, top .24s ease, opacity .2s`. Captured pieces fade to opacity 0.
- **Done overlay:** the success chip **"Line complete! Next line coming up…"** at `position:absolute; left:50%; top:18px; translateX(-50%)`, shadow `.14`, `pointer-events:none`.
- **Bottom label row:** the white swatch + "You · White"; right "Click a piece, then its square" (muted).

### 6.2 Right panel (340)

**Panel:** `border-left`, `#fff`, padding `28px 24px 24px`, flex column, gap 22, `min-height:0`.

1. **Status block** (gap 8):
   - "PRACTICE · ITALIAN GAME" (micro label). → `'Practice · ' + config.name`, uppercased by CSS.
   - Title, serif 36/1.05, coloured by status.
   - Sub, 400 14/1.5 muted. The copy uses typographic apostrophes (’):

     | State | Title (colour) | Sub |
     |---|---|---|
     | your move | **Your move** (`#1c1917`) | Play White’s move. The tree is hidden, so it’s all from memory. |
     | opponent | **Black replies…** (`#1c1917`) | A common reply at {band} is on its way. |
     | wrong | **Not quite** (`#b91c1c`) | That’s not the book move here. Try again, or take a hint. |
     | done | **Line complete!** (`#166534`) | `{line name} · {pct}% of games. ` + (`Clean, first try.` \| `{n} slip.` / `{n} slips; it will come back sooner.`) |

     The exact done string is `n + (n===1?' slip':' slips') + '; it will come back sooner.'`.
   - → `drill-status`. Today: "Your move" / "Opponent is thinking…" / "Not the line — try again" / "Illegal move" / "Line complete!". **The design merges illegal into "Not quite"**; any non-book target counts as wrong.
2. **Buttons** (3-col grid, gap 6): **Hint** · **Show move** · **Skip line** (§1.4).
   - **Hint:** rings the expected move's **from-square**. It counts one mistake the first time per move.
   - **Show move:** rings the from- and to-squares, then auto-plays the move after 700ms. It counts a mistake.
   - **Skip line:** starts a new line immediately, with no counter change except the line number.
   - → Today: `drill-restart` "↺ Restart" (primary) and `drill-next` "Next line" (enabled when complete), plus an **automatic** hint after ≥2 wrong attempts (an arrow + `drill-hint` "Hint: {SAN}"). **The design replaces all of that.**
3. **Move list card** (§1.7 practice list, `flex:1; min-height:0`):
   - **Header** (padding `10px 14px`, `#f4f1ec`, `border-bottom`, 600 12px, space-between):
     - left "Line {n}" (n counts lines started this session, including skipped ones)
     - right (500 muted) "Hidden until complete", which becomes the line's name when done
   - **Rows:** as in Explore, but the number cell bg is **`#faf8f5`** and the current cell is `#1d4ed8`/`#fff` at weight 500 (not 600). The **last played** half-move is highlighted.
   - Only played moves are listed. → `drill-line` / `MoveRows`.
   - The design's line name ("Giuoco Piano") → the leaf `TreeNode.opening.name`.
4. **Counters** (gap 12):
   - A 2-col grid (gap 8) of practice counter cards: value serif 30/1, caption 400 12.5px muted.
     - **"lines done"**: lines completed this session (skips excluded). Starts at 0.
     - **"first-try accuracy"**: `round(100 * cleanLines / linesDone) + '%'`, or "—" before the first completed line. A line is clean if it had zero mistakes (wrong attempts + hint + show move).
   - **"This round"** row (space-between, 400 12.5px muted): label left; one segment per line in the pool right. Green = completed this round, blue = current, grey = pending.
     - **Line selection:** weighted by line share, among the lines not yet done this round. The round resets when every line is done.
   - → **None of these exist today.** Our `DrillState` has no session counters. `wrongAttempts` resets every move, so a per-line mistake count must be added. Opponent moves are sampled **per node** (`playOpponentMove`), not by picking a whole line up front.

### 6.3 Practice flow (design logic)

1. **Enter Practice:** start a line.
   - The prop `practiceStart` (a design-tool enum) is either "Move 1" (the default: the learner plays from the initial position, trunk included, like ours) or "Branch point" (the trunk is pre-played and the opponent moves after 650ms).
2. **Your move:**
   - Clicking an own piece selects it; clicking it again deselects; clicking another own piece reselects.
   - Clicking any other square submits the move. Correct: the move plays, status becomes "opponent", "Thinking…" shows, and the reply comes after **550ms**.
   - Otherwise: the wrong square flashes red for 650ms, status becomes "Not quite", mistakes go up, and the **selection is kept**.
   - **No drag in the design.** → We support both drag and click; keep both.
3. **Last move:** status done, the chip appears, counters update, and the next line auto-starts after **2200ms**.
4. **Keyboard:** gallery arrow keys are ignored in Practice (irrelevant to us).

---

## 7. Pieces

**pieces/ vs pc/:** the same artwork, so the **design uses one set everywhere in 2D.** `pc/` is the v2 copy, referenced by every 2D board and by the 3D card textures. `pieces/` was v1's. They differ only in:
- **Gradient id:** `pc/` uses a per-piece id (`gwN`, `gbK`, …) instead of `"a"`. That avoids id clashes if the SVGs are inlined into one document, which matters for `MiniBoard`-style inline rendering. It doesn't matter for `<img>`.
- **Black-piece sheen:** `pc/` black pieces have their highlight stop softened to `stop-opacity=".45"`.

Each SVG is `viewBox="0 0 50 50"`, `width/height="50mm"`, `fill-rule:evenodd`. Each holds 1–2 paths:
- an outline/body in `#1f1a17`
- a white→transparent `linearGradient` sheen (`bP` has no gradient)
- a 7.7 KB C2PA `<metadata>` block ("Claude provided this file…"), which is most of each file (wP: 9.8 KB total, 2.1 KB stripped). **Strip it before shipping.**

**Not react-chessboard's defaults:**
- react-chessboard v5 `defaultPieces` are the cburnett set: `viewBox 0 0 45 45`, `stroke #000` 1.5, fill `#fff`/`#000`. For example its `wP` path starts `m 22.5,9 c -2.21,0 -4,1.79 -4,4…`.
- The design's `wP` starts `M25 44.808h12.175a11.79 11.79 0 0 0 .525-3.403…`. **Different artwork.**
- The style resembles Lichess's "maestro" set. **Provenance is unverified**; confirm the licence before shipping.

**Where each set is used:**
- **2D:** all boards in the design: hero, landing, tree nodes, opening cards, study and practice boards, and the 3D card textures.
- **3D:** procedural lathe meshes (§4.4), not SVG.
- → Adopting them means:
  - `pieces` in react-chessboard's options (`PieceRenderObject`)
  - `MiniBoard`, `MaterialRow` and `AnimatedBoard`, which all use `defaultPieces` today
  - SVG URLs for the 3D card textures (`import … from './pc/wK.svg?url'`)

---

## 8. Deviations: design vs current app

**Adopt** = take the design as-is. **Decide** = a product call is needed (flagged).

### 8.1 Global

- **Adopt:**
  - The light palette and fonts. The design-refresh tokens already match; add the new tokens from §1.1.
  - Header height **64** (spec and today: 56).
  - The 3-column header grid.
  - Serif brand at 26px. The spec says 22px; the design says 26.
- **Adopt:**
  - Last-move highlight colour `rgba(155,199,0,.42)` (today `rgba(255,255,0,.4)`).
  - The highlight also on **every mini board** (tree nodes, gallery and landing cards). Today mini boards have none.
- **Adopt:** board coordinates styled 600 11px with 3–4px insets (§1.8).
- **Decide:**
  - Switch the piece set to `pc/` everywhere (licence check), or keep cburnett.
  - It affects react-chessboard (`pieces`), `MiniBoard`, `MaterialRow`, `AnimatedBoard` and the 3D textures.

### 8.2 Landing (replaces `Landing.tsx` and the spec's §4.4 story)

- **Adopt:** the section order and copy exactly as in §2. They differ from the active design-refresh spec in these places:
  - h1 "*actually played*." (spec: "really played").
  - Eyebrows use "·" (spec: "—").
  - h2 copy: "Stockfish checks *every move*." (spec: "…every move you learn").
  - Footer: "· Game data from Lichess. Analysis by Stockfish." plus "Openings · About · © 2026" (spec: "Move data: Lichess opening explorer · Engine: Stockfish 19 · Built with Chess Tree").
  - The nav border is always on.
  - The nav "Start learning" target is the **study**; the spec says `#/openings`. **Decide.**
- **Decide:** static vs animated visuals.
  - The design's hero, §01, §02 and §03 are static snapshots. The spec animates them: `HeroBoard` loop, live `GalleryStage`, `LandingDemo`, `PracticeDemo`.
  - The hero tilt is `rotateX(52deg) rotateZ(-30deg)` with standing pieces and a 10px wood frame; the spec has −10° with flat pieces.
- **Decide:** opening cards link to the **gallery** in the design and `#/learn/<id>` in the spec.
- **Decide:** the "About" footer item has no page. Drop it or make it plain text, as in the design.
- **Decide:** the §02 c4→f7 arrow is design-only data. Hardcode it for the landing or drop it.
- **Decide:** §03 copy "then the line comes back until you get it" promises spaced repetition. Practice samples by share and has no repeat-missed-lines logic; the BACKLOG idea is "bias Practice toward missed lines". Change the copy or build it.

### 8.3 Gallery

- **Adopt:** the 2fr/1fr split (960 | 480). The stage background gradient and the two overlays ("MOST PLAYED REPLIES · {band}" + trunk; "Move your cursor to look around").
- **Adopt:** the **three.js stage** replaces the CSS-3D board → 2D tree.
  - The `GalleryStage` flatten/branch phases, `branchLayout` and the level-2 pills go away from the gallery.
  - **Decide** whether the 2D tree code survives for landing §01.
  - **CLAUDE.md and decisions must change:** they say "CSS-3D board (no three.js)".
- **Adopt:** clickable dots; an arrow at the end greys to `#b5ada2` (today: `disabled`; keep `disabled` for a11y).
- **Adopt:**
  - W/D/L labels as three spread spans.
  - The caption "engine eval" (today "engine eval after the opening").
  - The punish stat as a **count** (`stats.punishable`) under "opponent replies you can punish" (today `1 in N`).
  - **Decide** what London (0) shows: "0" or "—".
- **Decide:** the 3D stage has no reduced-motion path. The port must render the final state statically, without sway or bob, rendering on demand. Today's `g-reduced` test G6 expects `data-phase=done` at once.
- **Decide:** the touch hint "Move your cursor to look around" is wrong on touch devices; we only target ≥1200px.

### 8.4 Study — Explore

- **Adopt:**
  - The 380 | 1fr | 260 page grid.
  - Board 620 (today 700), eval bar beside it, the note card under it at 648 wide.
  - Tree panel bg `#f4f1ec` with the dot grid and the "Opening tree" header bar.
- **Adopt:** the header without the trunk, with the opening name centred.
- **Decide:** the band control as a **dropdown chip** "1400–1800 ▾" (menu undesigned) vs today's segmented `BandSwitcher`. e2e uses `band-<id>`.
- **Decide (tree):** the design's vertical, one-card-per-ply tree vs our horizontal one-node-per-(Black move + White reply).
  - Options:
    - **(a)** Keep one card per `TreeNode`, restyled to the 80px card: label "3…Bc5 33%". Where does "→ 4.c3" go? Not in the design.
    - **(b)** Split each node into a Black card and a White card. Each White card then has exactly one parent, since we keep one White reply per node; the design's 3 White moves are fake.
  - **Vertical layout:** the design shows ≤3 children per row plus a dashed "+N" chip for hidden **siblings**. Ours has the "+N"/"−" `node-toggle` for collapsed **children** and up to 5 children.
  - **Decide** the cap (3?), what "+N" does (expand the row?), and whether **Expand all / Collapse** and the material chip on nodes survive. The design shows neither; e2e uses `expand-all`, `collapse-all`, `node-toggle` and `node-material`.
- **Adopt:** the zoom control "− 100% +" instead of React Flow `<Controls/>`.
- **Adopt:** the note title `${moveLabel} — ${opening name}` + the "Main line" badge when the move is `children[0]`.
  - **Decide** which name to show on trunk plies and on White-reply plies. Use the name of the node reached at that cursor; for trunk plies use the root's name (e.g. "Italian Game").
  - **Decide** what happens at cursor −1. Today: "Starting position" / "Step forward to see why each move is played."
  - Note the landing still uses the "Why 3.Bc4" format.
- **Adopt:**
  - The moves panel: opening name without the ECO; the stats line "33% of games · N games".
  - SVG step icons with blue primary next; always 5 step buttons. Replay disabled at root — **decide** the disabled style.
  - Current move cell solid blue.
- **Decide:** material rows as "■ Black —" / "□ White +1" (label + lead, no icons) vs today's captured-piece icons. Recommendation: label left, icons + lead right, with "—" when level.

### 8.5 Study — Practice

- **Adopt:** **hide the tree panel** in Practice; the board is 680 centred on `#f4f1ec` with the 340 panel.
  - Today `TreeCanvas` stays visible and follows the drill. This changes `App.tsx`'s layout per mode.
- **Decide:** remove the eval bar, material rows and why-note from Practice, as the design does. Today all three show.
- **Adopt:** the status copy table (§6.2) and the colours. Merge "Illegal move" into "Not quite".
- **Adopt:** Hint / Show move / Skip line, replacing Restart / Next line / the auto-hint.
  - The hint is a square ring, not an arrow.
  - The wrong square flashes red for 650ms.
  - The selected square is blue `rgba(29,78,216,.34)`.
- **Adopt:** auto-advance to the next line 2200ms after completion; the reply delay is 550ms (today 400ms).
- **Adopt:** the session counters, "lines done" and "first-try accuracy". This is new state: per-line mistakes, done count, clean count and line number. It lives in `App` (session) and survives line changes, but presumably resets on band or opening change (**decide**).
- **Decide:** "This round" segments. The design has 5 fake lines and one segment each. Our band trees have 28–45 lines (leaves), and 45 segments of 22px don't fit 292px. Options:
  - one segment per **root reply** (≤5), done when any line through it is completed
  - a single progress bar
  - drop it
- **Decide:** line selection.
  - Design: pick a **whole line** weighted by share, excluding lines done this round.
  - Today: sample each opponent move by share (`playOpponentMove`). The round concept needs line-level picking or a "visited" bias.
- **Adopt:** the line name is hidden until complete, then shown (leaf `opening.name`). "Line n" header.
- **Decide:** the copy "it will come back sooner" (no such scheduling exists).

---

## 9. Placeholder or fake data in the design → real source

| Design shows | Real source / value |
|---|---|
| Bands **800+ / 1200+ / 1600+ / 2000+** (4) | Our 3 `BANDS`: "Under 1400", "1400–1800", "1800+". The design's 1200+ ≈ our default `1400-1800`. Copy that embeds the band reads oddly with ours: "typical Under 1400 replies", "A common reply at Under 1400…". **Rephrase**, e.g. "Opponent · typical replies at 1400–1800" |
| "Pick your rating band from 800 to 2000+." | e.g. "…from under 1400 to 1800+." |
| "Stockfish 17 · depth 32" | `evals.engine`/`evals.depth`: **Stockfish 19, depth 20** |
| Eval "+0.3" (landing after 3.Bc4; study after 3…Bc5) | `evals`: **+0.1** after 3.Bc4, **+0.2** after 3…Bc5 |
| Eval bar 55–56% | `whiteShare(eval)` |
| Material "White +1" in a level position | `materialDiff(fen)`: level, so "—" both sides |
| Explore tree with 3 White moves (4.c3 41%, 4.O-O 27%, 4.b4 8%) under one Black move | We keep **one White reply per node**: Bc5 → c3 only |
| Tree "+2 / +3" counts, 4…Nf6 56%, 4…d6 21% | Our node children: real shares Nf6 56, d6 26, h6 7 |
| Note "3…Bc5 — Giuoco Piano" + "Black mirrors White's bishop…" | `node.opening.name` ("Italian Game: Classical Variation") and `notes.json` |
| Practice lines "Giuoco Piano 33%", "Two Knights Defense 29%", "Italian: 3…h6 17%", "Italian: 3…d6 7%", "Blackburne Shilling Gambit 5%" (5 lines, 9 plies each) | The band tree's leaves (Italian 1400–1800: 45 lines, `opening.name` per leaf, `pathShare`) |
| Gallery Ruy/Scotch/London/QG numbers (share 6/3/5/4%, lines 58/32/38/51, punish 6/5/6/4, evals, W/D/L, London ECO **D02**) | `openings.stats.json`. 1400–1800 real: Ruy 3%/31/3; Scotch 1%/40/11; London 2%/39/0, ECO **D00**; QG 5%/42/4. Evals: Ruy +0.2, Scotch 0.0, London +0.1, QG +0.2. The Italian matches the design except punish (7 → **17**) |
| 3D stage replies for Ruy/Scotch/London/QG (§4.10) | `stats[id][band].branches` |
| Scotch trunk "1.e4 e5 2.Nf3 Nc6 3.d4" (gallery, landing card, 3D) | `SCOTCH.trunk` runs to **4.Nxd4** (7 plies) |
| Gallery blurbs: "Fast development and a bishop on f7 from move three. The classic first opening." / "The oldest test of 1…e5. White leans on the knight that guards e5 and plays for a slow squeeze." / "Open the centre at once and play for quick, active pieces. Little to memorise." / "The same solid setup against almost anything. Low theory, easy to start with." / "Offer a pawn to win the centre. Classical, positional and built to last." | `config.blurb` (ours differ). **Decide** whether to adopt the design's copy. It uses British spelling ("centre", "memorise"); ours uses "center" |
| Landing §01 pill values (4…d6 21%, 4…Qe7 9%, 4…d5 78%, 4…exd4 64%/91%, 4…Qg5 6% …) and ≤3 pills | `branch.children` (up to 5) |
| Landing opening-card shares 6/6/3/5/4% | `formatPercent(stats[id][DEFAULT_BAND].reach)` |
| "Line complete!" chip on landing §03 (static) | The `PracticeDemo` end state, if animated |
| Gallery "1 / 5" | `index+1 / LIST.length` (already real) |
| Hero chip "3.Bc4 · Italian Game" | `moveLabel(trunk.length-1, last trunk SAN)` + `config.name` |

---

## 10. Design bugs (don't copy)

1. **"Study theItalian Game→":**
   - **Cause:** the CTA is `display:flex`, and the runtime wraps `{{ }}` values in `<span>`s. The text "Study the " and " →" then become anonymous flex items whose edge whitespace collapses.
   - **Intended:** "Study the Italian Game →" (today's `gallery-cta` text is already right).
   - **The same cause** turns "Opponent · typical 1200+ replies" (a flex span with `gap:8px`) into 8px gaps around the band.
2. **The eval-bar label clips:** 7.5px "+0.3" in a 14px bar shows "+0.". Keep ≥20px or move the label outside.
3. **Typography inconsistency:** the practice copy uses ’; the landing uses '. Pick one (typographic ’ is recommended).
4. **The W/D/L labels wrap** in the 924px captures (`shots/01-*`, `d3`, `d4`), not at 1440. Intent: one line each.
5. **The hero board frame** is a `box-shadow` ring, so there's no 3D edge thickness. That's fine at this tilt; just know it's flat.
6. **The 3D stage:**
   - never disposes WebGL resources
   - never pauses offscreen or in hidden tabs
   - smooths the camera per frame (frame-rate dependent)
   - ignores reduced motion

   Fix all four in the port.
7. **`shadow.radius = 4`** has no effect with `PCFSoftShadowMap`.

---

## 11. Testability notes for the spec

**Gallery e2e** (`e2e/gallery.spec.ts`) asserts DOM nodes that the WebGL stage removes:
- `gallery-node` with `data-level` 0/1/2 and `data-key`
- `g-board3d`
- `animated-board` / `data-played` / `data-piece-id`
- `data-phase` `board3d → flatten → branch1 → branch2 → done`
- `data-scale`

The new stage needs a testable surface:
- **Wrapper data attributes:** `data-phase` (e.g. `drop → trunk → branches → done`), `data-played`, `data-opening-id`, `data-band`.
- **A visually-hidden list** of the replies (`moveLabel · %` → reply) for a11y and e2e.
- **A pure, Vitest-able timeline module** (`stageTimeline(trunkLength, nBranches)`) built from the §4.7 constants, like today's `galleryTimeline`.

**Study e2e** relies on testids the design drops or changes:
- `expand-all`, `collapse-all`, `node-toggle`, `node-material`
- `drill-restart`, `drill-next`, `drill-hint`
- the "Not the line" / "Illegal move" texts
- `band-<id>` in the study header (if it becomes a dropdown)
- `move-note-title` "Why …"
- "1 in N" punish

The spec must list which tests are rewritten.

**WebGL in headless Chromium:** the renders here worked with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`. Check the Playwright config if stage pixels are asserted, and prefer asserting DOM and data attributes.
