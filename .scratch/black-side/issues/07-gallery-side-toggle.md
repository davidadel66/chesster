# 07: Pick a side in the gallery, and the landing copy

**What to build:** the openings gallery gets a White / Black toggle. `#/openings` is White and `#/openings/black` is Black, so Back from a Black opening returns to the Black list. Switching sides keeps your level and goes to the first opening.
- **Black screens:** "At this level you play 3…Bc5" under the name, and the CTA "Study the Italian Game as Black →".
- **The stage:** it plays the band line before the replies, still viewed from White's side until ticket 08.
- **Landing:** it says "Five openings, both sides".

See the spec: "Gallery" and "Landing".

**Blocked by:** 03

**Status:** ready-for-agent

- [x] **The toggle:**
  - Labels White / Black, with test ids `gallery-side-white` and `gallery-side-black`.
  - Same markup as the level switcher (a button group with `aria-pressed`), placed after the gallery label.
  - Defaults to White.
- [x] **Routes:**
  - `#/openings/black` selects Black, and `#/openings` selects White.
  - Switching sides keeps the level and resets to the first opening.
  - Each side lists its own available openings, and the empty state applies per side.
- [x] **Black screens:**
  - `gallery-first-move` reads "At this level you play {first move}" from that level's stats.
  - The CTA reads "Study the {name} as Black →" and links to `#/learn/<id>-black`.
  - White's CTA is unchanged.
- [x] **Band line:** the stage's moves, the stage timeline (`data-phase`/`data-played`), the overlay's and stats' trunk text, card ply labels and the reply text all use the band line (the trunk plus the stats' first-move UCI).
- [x] **Landing copy:**
  - The hero pill reads "Five openings, both sides · real games · engine-checked".
  - The openings section title reads "Five openings," with "both sides." in italics.
- [x] **E2E:**
  - The Black toggle goes to `#/openings/black`, and its list equals the available Black openings, first the Italian Game.
  - Back from the Black CTA returns to the Black list.
  - The replies equal that level's Black stats branches.
  - Switching sides resets to the first opening and keeps the level.
  - The CTA text and link match.
  - The two landing copy strings match.
- [x] Existing White gallery tests pass unchanged, apart from the landing copy assertions.
- [x] `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
