# 05: The final Black menu

**What to build:** the Black gallery lists exactly the seven openings you choose on move 1, in the agreed order.
- **Removed:** the five openings "as Black" (the Italian, Ruy Lopez, Scotch, London and Queen's Gambit as Black), and old links to them show not-found.
- **Tests:** the Black e2e tests use the Sicilian.
- **Landing:** it stops counting openings.
- **Docs:** they describe the new menu.

See the spec: "Opening catalogue", "Gallery and landing" and "Docs at close-out".

**Blocked by:** 03, 04

**Status:** ready-for-agent

- [x] **Removal:** the five `<id>-black` configs are gone, with their tree, evals and notes files, shims, registry cases and stats entries. The code that lets a root carry a first move stays, and its unit tests still pass.
- [x] **Gallery:** the Black list is King's Pawn Game, Sicilian, French, Caro-Kann, Scandinavian, Queen's Pawn Game, Dutch. No Black screen shows `gallery-first-move`.
- [x] **Old links:** `#/learn/italian-black` (and the other four) shows not-found.
- [x] **E2E migration:** Black e2e tests that used the Italian as Black now use the Sicilian, and their first-move assertions are rewritten. The allowed edits are listed in the commit message.
- [x] **Test updates:**
  - The openings test drops the twin check.
  - The tree data test's mainstream first-move table is removed; the first-move test is kept for trunks that end on your move.
- [x] **Landing:** the hero pill reads "Both sides · real games · engine-checked", and the section title reads "Your openings," with "both sides." in italics. Both e2e assertions are updated.
- [x] **Docs:**
  - `CLAUDE.md` describes the seven-opening Black menu, the per-opening rarity cutoff and Black's own trunks.
  - `docs/BACKLOG.md` is updated.
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
