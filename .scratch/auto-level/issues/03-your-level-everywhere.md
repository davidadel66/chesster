# 03: Your level everywhere: gallery, profile, progress, bot games

Status: ready-for-agent

Blocked by: 02

Size: M

## Spec

`.scratch/auto-level/spec.md` ("The label and its menu", "Everywhere else", "Phase-2 seam").

## What to build

The gallery opens at your level, shows the `LevelMenu` chip in place of the three-button switcher (deleted), and its stats, stage and "Ready N" follow the level shown. The profile card shows the chip beside the rating chips. The progress page lists each practised opening's started levels with your level first; its Practise links open at your level. Bot games take their strength and rating from a `botRating` on each level instead of id checks. No level id literal remains in `src/` outside `src/openings.ts` (tests and fixtures aside), so phase 2 only swaps the list and the data. Demoable: set 1800+ on the profile, open the gallery: 1800+ stats and the chip reads "1800+".

## Acceptance criteria

- [ ] Gallery: opens at your level; the chip sets your level; `BandSwitcher` is gone; readiness and stats read the shown level.
- [ ] Profile: the chip beside the ratings; setting it there changes the study app and gallery.
- [ ] Progress page: your level first among an opening's started levels; Practise opens at your level.
- [ ] `BandConfig.botRating` (1200, 1600, 2000); `strengthFor` and `ratingFor` read it; behaviour unchanged (tests).
- [ ] `grep -rnE "'(u1400|1400-1800|1800plus)'" src --include='*.ts' --include='*.tsx'` finds only `src/openings.ts`, tests and fixtures.
- [ ] E2E: gallery and profile show and set the level; the progress page order; a set level survives a sign-out/in merge with the fake account.
- [ ] Full check green; CLAUDE.md's description of the band dropdown and gallery switcher updated to the level label.

## Files likely touched

`src/gallery/Gallery.tsx`, `src/gallery/stage/GalleryStage3D.tsx`, `src/components/BandSwitcher.tsx` (deleted), `src/components/ProfilePage.tsx`, `src/components/ProgressPage.tsx`, `src/game/engine.ts`, `src/game/score.ts`, `src/components/GamePanel.tsx`, `src/openings.ts`, `src/Root.tsx`, `e2e/gallery.spec.ts`, `e2e/account.spec.ts`, `CLAUDE.md`.

## Tests

Vitest for bot strength by `botRating`; Playwright for the screens.
