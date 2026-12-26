# 10: Profile: card-less around the player card

Status: done (merged into master at 9773af5)

Blocked by: 04 (both touch `ProfileSignIn.tsx`: the offline notice and the short error text)

Size: M

E2E port: 5310 (`E2E_PORT=5310 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 17; Solution 2).
- Plan item 6.5, the per-screen row "Profile" (the player card stays; sites in two open columns under ink rules; ratings as text rows; perks and the inbox notice as single lines), card-less rule 6 (surfaces only for things that float or are objects: the Profile player card is one), "What to skip": removing surfaces from overlays or the player card.
- chrome-walk "Profile (signed out)": three pills ("Synced", "Games analysed", "Streak kept"), and a tilted board with a floating "Synced" pill and a **fake "Your games 87%" card**: decorative fake stats get real values or go.
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/shots/profile.png`, `.../cards/shots/profile-out.png`, `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/shots/profile-after.png`, `.../cardless/shots/profile-out.png`, `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/critic/shots/profile-390-full.png`, `.../critic/shots/profile-firstrun.png`. `research.json` cards 17, cardless 6.

Ticket 01 must have landed (tokens); it is in this ticket's history through 04.

## What to build

### Signed out (`src/components/ProfileSignIn.tsx`)

- **The perks** (`.pf-perks`, `:58-68`: three pills with icons): one single line of plain text ("Synced · Games analysed · Streak kept"), or drop it if the page reads well without (choose by the shots; record).
- **The decorative visual** (`SignInVisual`, `:194-230`): the tilted board stays (toned down, as today). The floating "Synced" pill (`.pf-float-sync`, `:205-208`) and the fake "Your games 87%" card with its made-up stage figures (`.pf-float-games`, `:209-226`) **go**: signed out there are no real values to show.
- **The inbox notice** ("Check your inbox", `.pf-sent`, `:114-127`) as a single line with its Resend link, no box.
- Google's button keeps Google's branding (light theme, `GoogleButton`); the email field keeps its input border.

### Signed in (`src/components/ProfilePage.tsx`)

- **The player card stays** (`PlayerCard`, `:141-215`: dark, the one object on the page). Inside it, the rating chips (`.pf-ratings` / `RatingChipView`, `:171-176`, `:221-230`) become text rows (site · speed · rating, the trend arrow in its colour), no chip boxes. Its stats are real (`profileStats`, the analysis queue); keep them.
- **The sites** (`.pf-sites`, `:449`; each `.pf-tile`, `:521-620`): two open columns, each under a 2px `--text` ink rule; no tile border, background, radius or shadow; the tile's figures (`.pf-tile-count`) in the inline number role; the ··· menu keeps its popover (the one overlay style).
- **Sign out and Delete account** (`.pf-foot`, `:700-…`): as today (a text button and a quiet danger link); the typed-"delete" confirm keeps its surface.
- **First run** ("Bring your games"): on the page under the card, no box: a heading, one line at most, the connect actions.
- **States** (accounts off, checking: `ProfilePage.tsx:76-90`): on the page, no box.
- Phones (≤ 760px): the two site columns stack; no sideways scroll at 390.

## Acceptance criteria

- [ ] Playwright (`e2e/profile.spec.ts`, `e2e/account.spec.ts` green): signed out, no element shows "87%" or the floating "Synced" pill; the perks are one line or gone; the inbox notice after sending is one line with Resend.
- [ ] Playwright: signed in with connections, the player card is the only element with a background other than the page's (dialogs and the menu popover excepted); the site columns have a 2px top rule and no border or shadow; the ratings inside the card are text rows (no bordered chips).
- [ ] Playwright at 390×844: signed in and signed out, no sideways scroll; the site columns stack.
- [ ] Existing profile tests (connect, sync now, disconnect with its count, delete with "delete", first run) green.
- [ ] `npm run shots` BEFORE/AFTER for `#/profile` (signed out, signed in, first run) at all four sizes; `npm run lint && npm test && npm run build && E2E_PORT=5310 npm run e2e` green.

## Files likely touched

`src/components/ProfilePage.tsx`, `src/components/ProfileSignIn.tsx`, `src/components/ProfileBits.tsx`, `src/App.css` (the Profile section, `App.css:5573-6804`), `e2e/profile.spec.ts`.

## As built

Branch `feat/ui-ux-10`.

### What exists now

**Signed out** (`src/components/ProfileSignIn.tsx`, CSS "Signed out" in the Profile section of `src/App.css`)
- The page is the title, Google's button, "or" and the email field, with the tilted board beside it (above it on phones), alone. The floating "Synced" pill and the "Your games 87%" card with its made-up stage figures are gone (`SignInVisual` is the board only; `.pf-float*`, `.pf-teaser*`, `.pf-seg-*` and the `pf-grow-x` keyframes removed).
- The three perk pills (`.pf-perks`) are gone, not turned into a line (see the doors below).
- "Check your inbox" (`.pf-sent`, `signin-sent`) is one line on the page, no box: a small mail icon in `--success`, **Check your inbox**, the address muted, then Resend and Change as accent links (`.pf-sent-head` and `.pf-sent-actions` wrap as two groups, so on a phone the links go together onto a second line). Change carries `aria-label="Change email"`. At 1440 the line is 397px of the 400px column.
- Send link is a text submit (`.pf-submit`: accent 14/600, tinted on hover, `--border-soft` while disabled) beside the bordered field. Google's button is unchanged (Google's branding).
- Phones: the board's shadow (wider than the screen) is clipped by the page (`.pf-page { overflow-x: clip }` at ≤ 760px), not by the board's own box, which had cut the shadow off flat under the board.

**Signed in** (`src/components/ProfilePage.tsx`, CSS "Signed in")
- The player card is unchanged as an object (dark, radius, shadow, the stats with their hairlines, the "Since" chip).
- Its ratings (`RatingRow`, was `RatingChipView`) are text rows in a subgrid: "Lichess · Blitz" muted 13, the rating Inter 600 20 (in the number role list), then the 30-day trend: `↑12` in `--rating-up`, `↓40` in `--rating-down` (the arrow `aria-hidden`, a visually hidden "up"/"down" before the number), `±0` muted. No site mark, no border, no fill. The column gaps are paddings, so a grid with no trend anywhere ends flush with the card's edge.
- The sites (`.pf-tiles`, each `.pf-tile`): two open columns 32px apart, each under a 2px `--text` ink rule, 16px below it to the content; no border, fill, radius or shadow (the dashed not-connected tile and the first run's pulsing ring are gone, with `data-invite`, the `invite` prop, `--invite-ring*`, `--shadow-pulse-invite*` and `@keyframes pf-invite`). Stacked under 760px. Inside: the mark, name and user, the ··· toggle; then "170 games" on one baseline (the count Inter 600 24, "games" muted 13) with the sync state on the same baseline at the right; the analysis bar; Your games →.
- The ··· toggle (`.pf-icon-btn`) is a bare icon, `--hover` tint on hover and while open; its menu keeps the overlay surface.
- Retry (a failed read, a failed sync) is an accent text link (`.pf-link`); Sign out is a text button (`.pf-text-btn`, text on the column's edge, tinted on hover); Delete account stays the quiet danger link; both dialogs keep their surface.
- Chess.com's Connect is the same text submit as Send link; Lichess's dark connect button is as wide as its words above 760px (full width on phones).
- A failed read of the connections says "Didn’t load", plus " · Accounts are offline right now" / " · Wait a minute, then try again" when `accountProblem('load', …)` has words for it, never the database's own message (ticket 04 deferred this to here).
- Spacing: the card, the sites and the foot are 48px apart (`.pf-hub` gap); the section heading sits 16px over the rules; the foot is its hairline with 16px under it.
- **First run**: the same page with "Bring your games" over the two columns (mark, "Not connected", the connect action), no box and no line under the heading. **States** (accounts off, checking) were already on the page with no box; unchanged.

**Tests**
- `e2e/profile.spec.ts`: a `boxes(page, root, skip)` helper (a fill, a background image, a shadow, a border on more than one side, or a border thicker than a hairline other than the 2px top rule). New tests: signed out shows no "87%", no stage figures, no floating "Synced", no perk list; the inbox notice is one line (under 28px) with Resend and no box; signed in with both sites, nothing under `main` draws a box except the card, dialogs, the menu popover, the site marks, the verified tick, the live dot, the analysis bar and inputs, each column has the 2px `--text` top rule, no shadow, no radius, and the menu keeps its popover. Changed: the player card test reads the rating rows ("Lichess · Blitz1847↑up 12", the arrow's colour, no boxes); the first-run test checks the heading, the connect actions, no box and no line instead of `data-invite`; the 390 test also checks the columns stack and nothing draws a box; the failed-read test expects "Didn’t load" without the raw words.
- `e2e/screens.ts`: a `profile-new` screen (first run), so `npm run shots` and the axe check cover it.

### Two-way doors decided

- **The perks went** rather than becoming one line. With them, "Synced · Games analysed · Streak kept" sat under the title as a description line; the owner's rule is short titles with no description lines, and the shots read calmer as title, Google, email. Putting the line back is one `<p>` (the test allows either).
- **The trend is an arrow and the magnitude** (`↑12`, `↓40`), as the ticket says, with `±0` for no change; the site is named in text (no mark) in the rating rows.
- **"Change email" reads "Change"** (named "Change email" for screen readers) so the inbox line fits one line in the 400px column.
- **Send link and Chess.com's Connect are text submits**, not bordered or filled buttons (card-less rules 7 and 10: one filled button per screen, borders only on inputs). On the first run the one filled button is Lichess's connect (its own sign-in, like Google's).
- **Lichess's connect button is as wide as its words** on desktop (a full-width dark bar was the heaviest thing on the first run); full width on phones.
- **"170 games" on one line** with the sync state on its baseline, instead of the number over a "games" label: the column reads as text, and the e2e text ("170games") is unchanged.
- **Retry is an accent link, Sign out a text button** (they were bordered `btn-secondary` boxes).
- **`.btn-secondary.pf-small` stays** in the CSS: My Games' analysis Retry (`AnalysisProgress.tsx`) uses it; ticket 09 owns that page.
- **The "Since" chip on the card stays** (ticket 01's one chip; the card is the object and keeps its insides apart from the rating chips the ticket names).
- **The failed-read text mapping** (ticket 04's deferral) is done here because it is the tile being restyled; the sync errors ("last sync failed: …", "The sync failed: …") still show the API's and sites' words (pinned by `synced.test.ts`; a later pass over sync errors).

### Checks

- After merging `feat/ui-ux` (tickets 07 and 08): `npm run lint` clean; `npm test` 85 files, 3034 passed; `npm run build` ok.
- `E2E_PORT=5310 CI=1 npx playwright test e2e/profile.spec.ts e2e/account.spec.ts` 37 passed; `e2e/a11y.spec.ts -g profile` 3 passed (profile-out, profile, profile-new).

### Shots

Before/after in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/10/{before,after}/` (script `profile.shots.ts`, config `shots.config.ts` there): `profile-out`, `profile` and `profile-new` at 1440×900, 1366×650, 1100×800 and 390×844; `profile-sent`, `profile-rich` (ratings with trends, one site failed) and `profile-failed` (a sync notice with Retry) at 1440 and 390; `profile-menu` (the ··· menu open) at 1440. `npm run shots -- -g profile` after: `.../built/10/after-npm-shots/`.

### After the review

- **The inbox line with a long address** (review pages-spec-2): one line held only up to about 17 characters. The address now gives way (`.pf-sent-to`: one line, cut with an ellipsis, the whole address in its `title`) and the heading's part keeps at least 15rem, so Resend and Change stay on the line at 1440 and 1100 with a 30-character address; on a phone the links still wrap together under it. `e2e/profile.spec.ts` (firstname.lastname@company.com at 1440, 1100 and 390), red before.
- **Delete account's failure** (review pages-standards-1, ticket 04's hand-off): `deleteAccount` sends the RPC's error through `accountProblem('delete', …)`: "Accounts are offline right now", "Wait a minute, then try again", or "Couldn’t delete the account. Try again.", never the service's words. `problems.test.ts`, and `e2e/profile.spec.ts` (a refused and an unanswered RPC), red before.
- `problemLine(title, message)` (`src/account/problems.ts`) builds the failed-read lines of Profile's tiles ("Didn’t load · …") and My Games ("Your games didn’t reload · …"). Sign out is a `.text-button` with a modifier (`pf-text-btn`), as Progress's Reset is; the dead `.btn-secondary.pf-small` rule is gone. Look unchanged (`e2e/visual.spec.ts` passes as it was).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
