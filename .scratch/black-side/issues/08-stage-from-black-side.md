# 08: The 3D stage seen from Black's side

**What to build:** on a Black gallery screen, the three.js stage is seen from Black's side.
- **Board and branches:** they turn 180° about the vertical axis, with the camera and lighting unchanged, so the reply cards still sit behind the board as you see it.
- **Cards:** drawn from Black's side, most-played first, left to right as seen.
- **2D fallback:** without WebGL, the fallback board is flipped to Black's side and shows the position after your first move, with that move highlighted.

See the spec: "Gallery", "3D stage".

**Blocked by:** 04, 07

**Status:** ready-for-agent

- [ ] **Stage input:** the stage takes the side; White's stage is unchanged.
- [ ] **For Black:**
  - the board and the branch group rotate 180°;
  - the camera, its look-at target and the light stay as they are;
  - no card covers the board in the settled view.
- [ ] **Card textures:** drawn from Black's side, in most-played-first order left to right as seen.
- [ ] **Fallback:** the 2D fallback mini board is flipped for Black, shows the band-line end and highlights your first move.
- [ ] **Clean-up:** dispose still frees everything on remount when switching sides (no leaked contexts after several toggles).
- [ ] **E2E:**
  - with WebGL, a Black screen reaches `data-phase="done"` with the band line played;
  - a settled screenshot is taken and checked by eye;
  - with the WebGL fallback, the Black fallback board's h1 square is at the top-left.
- [ ] `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
