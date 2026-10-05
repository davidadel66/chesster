# 03: Tracer bullet: the Italian Game as Black, in Explore

**What to build:** opening `#/learn/italian-black` shows the Italian Game as Black end to end.
- **The tree:** it branches on White's common replies at each level and teaches one Black move per turn, starting with a first move after the trunk picked per level by the same rule (expected: 3…Nf6 under 1400, 3…Bc5 above), with notes and engine evals.
- **Not yet:** the board isn't flipped (ticket 04).
- **Nothing White-facing changes:** the gallery and the landing's openings strip still show only White openings.

See the spec: "Opening catalogue", "Tree shape", "Data scripts and data".

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [x] **Configs:** the five Black configs exist (`<id>-black`), with the same name and trunk as White, side Black and a Black blurb. The catalogue lists White then Black. Only `italian-black` is available.
- [x] **Builder:** when you're to move after the trunk, the level's root gets your first move.
  - Picked by the 5% / 45% rule from your side, with the veto from your side.
  - Its position and ply are after that move, and its children are White's replies to it.
  - Its `games` is the game count after your move.
  - A thin or empty trunk position gives a root leaf with no first move.
  - Covered by builder unit tests with a fake explorer and a fake engine.
- [x] **Openings test:** the unique-name and distinct-trunk checks are per side, and the trunk-rule check follows the new rule (legal, branches).
- [x] **Notes-todo:** its output carries `role` and lists each level's first move with its opening name and share.
- [x] **Stats:** each level gains `rootLearnerUci` and `rootLearnerSan` for Black, omitted for White.
- [x] **Data tests iterate both sides:**
  - The tree test checks each Black root's first move: present, legal and mainstream (…Bc5 or …Nf6). It also checks for ≥ 2 White replies per level.
  - The notes test checks give-aways by role.
  - The evals and stats tests use the root's position.
- [x] **Data:** the `italian-black` tree is built from Lichess (in the background).
  - The first move per level, the main lines and any veto lines are reported.
  - If a level's first move isn't mainstream or has fewer than 2 replies, stop and report.
- [x] **Evals and notes:**
  - The evals are built.
  - The notes are written by a content agent: White-reply notes explain White's idea without naming your answer or an opening, and your-move notes explain why to play it.
  - Notes-todo reports 0 missing.
- [x] **Availability:** `italian-black` is available (three shims, a registry case) with its stats built. The tree and evals were committed together.
- [x] **White-only filters:** the gallery's list and the landing's openings strip filter to White, and their e2e helpers filter the same way.
- [x] **Docs:** `CLAUDE.md`'s trunk gotcha and the registry entry in `docs/decisions.md` describe the new trunk rule.
- [x] **E2E smoke test:** `#/learn/italian-black` shows the opening name and a tree whose root card carries that level's first move, and clicking a reply plays the line.
- [x] `npm test`, `npm run lint`, `npm run build` and `npm run e2e` all pass.
