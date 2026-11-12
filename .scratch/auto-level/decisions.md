# Auto-level decisions

Spec: [spec.md](spec.md). ADRs: `docs/adr/0006-your-level-from-your-rating.md`, `docs/adr/0007-six-levels.md`.

## Approved by David (2026-11-11, the brief)

- **2026-11-11 — The app picks your level from your rating; you no longer pick it.** David, to simplify. A small control sets it yourself and Auto resets it. ADR 0006.
- **2026-11-11 — The rating comes from your stored games, blitz, rapid and classical only, the speed you play most over 90 days, the newest game's rating there, Lichess preferred over Chess.com.** David. No new API; bullet ignored.
- **2026-11-11 — Chess.com ratings are converted to Lichess's scale first, by ChessGoals' comparison (July 2026): rapid ≈ 0.74·cc + 690, blitz ≈ 0.66·cc + 765, daily and classical as rapid; one pure, versioned module.** David. Also fixes `bandForRating`'s unconverted Chess.com ratings in game matching.
- **2026-11-11 — The level changes only on steady evidence (hysteresis).** David; the rule below is the agent's.
- **2026-11-11 — No rating → the default level: Under 1400 in phase 1, 1000–1200 in phase 2.** David. Amends `DEFAULT_BAND` (1400–1800 until now).
- **2026-11-11 — The level you set sticks, is stored per player, and resets to Auto; the main screens show the level as a quiet label instead of a picker. Minimal text.** David, firm on minimal text.
- **2026-11-11 — Everywhere a level is chosen or defaulted uses your level, unless a URL carries one.** David.
- **2026-11-11 — Phase 2: six Lichess explorer groups (Under 1000, 1000–1200, 1200–1400, 1400–1600, 1600–1800, 1800+), default 1000–1200, data rebuilt with the existing scripts, progress carried over, old URLs mapped.** David. ADR 0007.

## Decided while writing the spec (two-way doors; agent, 2026-11-11)

- **Hysteresis: three clear games in a row, each more than 40 Lichess points outside the current level's range on the same side, move the level to the closest band among those three; a game not clear resets the run.** Rejected: a plain margin on the newest rating (one lucky game crosses it); a rolling average (lags a real climb and still flips at a boundary); stored state (devices would disagree). The rule is replayed over the games, so it is stateless.
- **No game in the last 90 days → the speed choice uses all stored games.** Rejected: falling back to the default (a player back from a break would drop to Under 1400). The stored games reach back a year or 500 games.
- **Lichess is preferred when you have eligible Lichess games, not merely a connection.** Rejected: connection status (it isn't in the games, and a connection with no blitz/rapid/classical games says nothing).
- **A pure `levelFor(games, set, now)` in `src/level/level`, the conversion in `src/level/convert`; `bandForRating` moves there and reads `BANDS`.** Rejected: computing in `Root` or a hook (untestable without the browser).
- **The level lives in the progress record as one defaulted field `level: { set, setAt, auto }`; `auto` is a cache so a reload opens at your level before the games load.** Rejected: a Supabase column or table (another schema and sync path); localStorage only (doesn't follow you across devices); no cache (the study app takes its level at mount, so it would open at the default and stay there). Persisted-format change, recorded in ADR 0006.
- **Merging: the set level with the later `setAt` wins; `auto` stays local.** Rejected: account always wins (as for the goal), which would undo a choice made offline on this device.
- **`Root` loads the account's games for the level with the existing `loadAccountGames`, once per sign-in and after a visit sync that changed something.** Rejected: a narrow JSON-path select (the fake Supabase doesn't support it; saves bytes only); sharing the analysis queue's load (couples two features; a later refactor if the double read matters).
- **A change of your level never resets an open page; it applies on the next navigation.** Picking from the label does switch the page (explicit).
- **One label component everywhere (`LevelMenu`, from today's `BandMenu`): "{level} · Auto" or "{level}", and a menu with "Auto · {picked level}" and the levels.** On the study header, the gallery header and the profile card; not on the progress page (its levels are per opening) or the landing. `BandSwitcher` is deleted. Rejected: a settings page (one more screen for one choice); a segmented control (it reads as a picker again).
- **Each game is matched at its own (converted) rating's level, not your current level.** Rejected: matching every game at your current level — the server would need your set level, every level change would re-match the whole history, and a game played at 1100 a year ago would be judged against your 1600 tree. Where the analysis picks a level for a link (Practise this line), it already uses the game's.
- **Stored games are re-matched by bumping `SUMMARY_VERSION` (3 in phase 1, 4 in phase 2).** The existing re-import mechanism (game-analysis ticket 02); the analysis queue already recomputes rows whose book plies changed. Rejected: re-matching in the browser (two code paths for one job).
- **The reader drops unknown level entries instead of rejecting the record, from phase 1.** So a phase-2 record can never wipe itself through an older reader once phase 1 has shipped (ADR 0007).
- **Bot strength and rating come from a `botRating` on each level, not from id checks.** So phase 2 only swaps the list.
- **Phase 2 ids: `u1000`, `1000-1200`, `1200-1400`, `1400-1600`, `1600-1800`, and `1800plus` unchanged.** Keeping `1800plus` means 1800+ progress needs no mapping at all.
- **Old ids map to your level when it lies in the old range, else 1000–1200 (`u1400`) or 1400–1600 (`1400-1800`); the old index is rebuilt from the tree at that one level only.** Rejected: rebuilding at every new level inside the old one (three "started" levels per opening for one practised); mapping by a fixed level regardless of your rating. Mastery at the new level counts the carried-over Known moves at once, because move keys carry no level.
- **The three lowest phase-2 levels play the bot at skill level 0 ("about 1300"), as Under 1400 does today.** The lite engine's UCI_Elo floor is about 1320; a weaker bot is out of scope.
- **New notes are written by an agent from `notes-todo`, the coverage test stays strict, and notes for moves no longer in any tree are pruned.** "No note yet." remains the UI's fallback. Rejected: relaxing the coverage test for the new levels.
- **Accuracy nudging a borderline level (the brief's optional item 10) is left out.** Not simple: accuracy isn't calibrated to rating, the analysis rows load separately, and it would fight the hysteresis. Out of Scope in the spec.

## Decided while building ticket 02 (two-way doors; agent, 2026-11-11)

- **The landing keeps 1400–1800 (`LANDING_BAND` in `src/openings`), not `DEFAULT_BAND`.** The spec says the landing is unchanged; its §01 branch layout overflows with the Under 1400 Italian's four branches (the layout tests fail). Rejected: reworking the landing layout in this ticket.
- **With nothing cached, a signed-in study page waits for the games (or the session) before it mounts.** Otherwise a first visit on a device opens at the default and stays there. A failed read opens it at the fallback.
- **The Auto cache is written when the games read lands, saved in this browser only** (merging keeps the local cache anyway), not through `change`: a debounced account save of a pre-merge record could overwrite the merged one.
- **`PlayerLevel` carries `auto`** (the level Auto would pick, even when you set one), for the menu's "Auto · {level}"; and `source` has a fourth value, `practised`.

## Decided while building ticket 03 (two-way doors; agent, 2026-11-11)

- **The gallery shows your level directly (no local level state).** Its chip sets your level, so the shown level and yours are one; a level that changes when the games load updates the gallery too (it has no position in a tree to lose). Rejected: `useState` seeded at mount (a signed-in first visit would stay at the default).
- **The progress page lists only the levels started at an opening, your level first, then the rest lowest first.** The spec's "lists its started levels"; with six levels in phase 2 a row per level would be mostly "Not started". Rejected: every level with "Not started" rows (ticket progress-04's layout).
- **`strengthFor` takes a rating (the level's `botRating`), not a level id.** Skill 0 ("about 1300") below the lite engine's UCI_Elo floor of 1320, else that Elo ("about {rating}"), so phase 2's 1000/1100/1300 play at Skill 0 and 1500/1700 at their Elo with no code change.
- **On the dark profile card the chip sits under the rating chips, right-aligned, and its menu opens leftward inside the card.**
- **Signed in with nothing cached, the gallery waits for the games (or the session) as the study app's first mount does**, so its stage isn't built at the default and rebuilt. Review finding.
- **Review findings rejected:** the gallery chip saving your level (the spec: "the chip sets it"); the progress order and the profile chip updating when the games land (the data arriving, no stage to rebuild); "about 1300" for Skill 0 at `botRating` 1200 (today's label, kept; phase 2's lowest levels share Skill 0 by decision).

## Decided while building ticket 04 (two-way doors; agent, 2026-11-12)

- **The landing moves to 1400–1600 (`LANDING_BAND`).** 1400–1800 is gone; 1400–1600 is where the old id maps (ADR 0007), and its Italian keeps the five root branches the landing layout test pins. Rejected: the default 1000–1200 (four branches, the layout problem ticket 02 hit).
- **The engine pool retries a timed-out search on a fresh engine (twice).** Stockfish's wasm build hung on two long runs during the build; a fresh process finishes the same position in seconds.
- **2…Nc6 joins the Scandinavian's drift-guard answers.** The taught reply to 2.e5 at Under 1000 and 1000–1200: the most played there, +0.49 at depth 20 (2…d4 +0.02), inside the veto's 100 cp.

## Decided while building ticket 06 (two-way doors; agent, 2026-11-12)

- **Every game at a retired level reads at that level's fallback, not only bot games.** The record's and the account's site games at `u1400` / `1400-1800` too (they are re-matched by summary version 4 on the next sync anyway). Rejected: dropping them (the tolerant reader's default for unknown ids), which would empty My Games until the sync; mapping them by your level (a game's level is its own rating's, not yours).
- **The one-time pass waits, signed in, for the account's record to be merged and its games read; a failed games read leaves the entries held until a later read.** A pass before the merge would send a half-merged record to the account; a pass on the fallback level would map wrongly for good.
- **An old link's `band=` maps against your level (the one shown, a set level included); the record's held entries against your Auto level, as the spec says.** A link is about what you see now; the record's mapping is about where your rating puts you.
- **The held set level keeps its `setAt`; in a merge it goes with the level that wins (the later `setAt`).** So the later choice still wins across devices.
- **A level you choose before the pass supersedes a held set level** (Auto included): `setLevel` clears it. Review finding.
- **A level the pass maps to keeps any index it had; the tree's keys replace it** (`setLevelIndex`, as Practice writes it).

## Owner's calls (open)

1. **Players without a rating who practised at the old default.** The default moves from 1400–1800 to Under 1400 (phase 1), then 1000–1200 (phase 2). A signed-out player who practised at 1400–1800 will open at Under 1400, "Not started" there; nothing is lost, but it looks like it. Recommendation: before the default, use the level you have practised most (most Known moves in the index), so the order is set → rating → most practised → default. The tickets build the brief's rule; ticket 02 adds this one-line step if David agrees. **Built in ticket 02 as recommended, pending David's confirmation:** `mostPractisedLevel` (most reviewed moves in the index; a tie to the lower level), passed to `levelFor` as `practised`; removing it is one edit in `yourLevel`.
2. **Game matching per game, not at your current level** (above). The brief lists "analysis/game matching" among the places that use your level; the agent read that as "matching uses the right level for the game's rating" and decided per game. David may overrule; it would mean the server reading the set level and re-matching on every level change.
3. **Under 1000 bot games are filed at 1000–1200** (ticket 04 review). The spec's `botRating` 1000 for Under 1000 sits on 1000–1200's `min`, and a bot game is matched at `bandForRating(botRating)`, so its summary lands one level up. Recommendation: Under 1000's `botRating` 900 (still Skill 0, "about 1300", so the bot plays the same), plus a test that every level's `botRating` maps back to it. Not changed in 04 (the spec names 1000). **Decided 2026-11-12: David agreed; `botRating` 900, with the test in `src/level/level.test.ts`.**
