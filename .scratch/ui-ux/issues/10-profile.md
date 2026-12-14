# 10: Profile: card-less around the player card

Status: ready-for-agent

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

(to fill in)
