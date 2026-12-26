# 04: Accounts offline

Status: done (merged into master at 9773af5)

Blocked by: 01 (tokens; the notice line's style)

Size: S

E2E port: 5304 (`E2E_PORT=5304 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 10).
- Plan item 1.5 with the verifier's correction: impact low (it happens only while the free Supabase project is paused, which David accepted until launch); probe when the Google button is pressed and on email submit, **not** on every Profile or My Games load; the raw email error is `ProfileSignIn.tsx:27-28`, not `:164`; the fake gets a per-test switch to answer the probe with 503.
- chrome-walk "Sign in with Google": the project host doesn't resolve (NXDOMAIN), so the button leads to a raw Chrome error page.
- Evidence: `research.json` critic 8; `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/critic/shots/profile-error.png`, `.../critic/shots/games-error.png`.

## What to build

- **A probe**, in `src/account/session.ts` (or a small `src/account/health.ts`): `authReachable(): Promise<boolean>`: a `fetch` of `${VITE_SUPABASE_URL}/auth/v1/health` with the anon key as the `apikey` header and a short timeout (`AbortSignal.timeout`, about 4 s); false on a network error, a timeout or any non-2xx. No probe when accounts are off.
- **Google** (`signInWithGoogle`, `session.ts:69-72`; the button `ProfileSignIn.tsx:157-171`): probe first; if unreachable, don't redirect and show "Accounts are offline right now" on the page (the page's `NoticeLine`, `ProfileSignIn.tsx:232-238`, `kind: 'error'`), and end the button's busy state.
- **Email** (`signInWithEmail`, `session.ts:75-79`; `send`, `ProfileSignIn.tsx:26-30`): probe on submit; unreachable → the same notice. Any other error from Supabase is shown as short text, never the raw `error.message` (`ProfileSignIn.tsx:28`). A pure mapping, e.g. `accountProblem(kind, raw)` in `src/account/problems.ts` (Vitest): network failure → "Accounts are offline right now"; a rate limit (429 / "only request this after") → "Wait a minute, then try again"; anything else → "Couldn't send the link. Try again."
- **My Games** (`src/components/GamesPage.tsx:129-135`, the `games-error` state): the detail line shows the mapped short text, not `connectionsLoad.message` / `gamesLoad.message` raw.
- **The fake** (`e2e/fakes/account.ts`): `FakeState.authDown: boolean` (default false); while on, `GET /auth/v1/health` answers 503 and so do `/auth/v1/authorize` and `/auth/v1/otp`. While off, `/auth/v1/health` answers 200 (add the route; it doesn't exist today, `e2e/fakes/account.ts:196-220`).
- Minimal text: one line, no description under it.

## Acceptance criteria

- [ ] Vitest: `accountProblem` (network, rate limit, other, null).
- [ ] Playwright (`e2e/profile.spec.ts`): with `authDown`, pressing "Continue with Google" stays on `#/profile`, shows "Accounts are offline right now", and the button is usable again; no request to `/auth/v1/authorize` was made.
- [ ] Playwright: with `authDown`, submitting a valid email shows the same line and sends no OTP (`state.otpSentTo` empty).
- [ ] Playwright: with the fake up, Google sign-in and the email link work as before (existing tests green).
- [ ] Playwright: loading `#/profile` and `#/games` makes no request to `/auth/v1/health` (the probe runs only on a press or a submit).
- [ ] Playwright (`e2e/games.spec.ts`): the games error state shows short text, not a raw error message.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5304 npm run e2e` green.

## Files likely touched

`src/account/session.ts`, `src/account/problems.ts` (new, + test), `src/components/ProfileSignIn.tsx`, `src/components/GamesPage.tsx`, `e2e/fakes/account.ts`, `e2e/profile.spec.ts`, `e2e/games.spec.ts`.

## As built

Branch `feat/ui-ux-04`.

### What exists now

- **The probe** (`authReachable` in `src/account/session.ts`, module-private): a `fetch` of `authHealth.url` (`${VITE_SUPABASE_URL}/auth/v1/health`, trailing slashes trimmed; exported from `src/account/supabase.ts` beside the client, null with accounts off) with the anon key as `apikey` and `AbortSignal.timeout(4000)`; false on a network error, the timeout or any non-2xx. It runs only inside `signInWithGoogle` and `signInWithEmail`, so only on a press of Continue with Google, a Send link or a Resend; never on a page load (pinned by e2e), never with accounts off (both return before it).
- **Google** (`signInWithGoogle(): Promise<string | null>`): unreachable → resolves to "Accounts are offline right now" and doesn't call `signInWithOAuth` (no redirect); else redirects as before and resolves to null. `GoogleButton` takes one `onProblem(text | null)` callback that sets the page's `NoticeLine` (`kind: 'error'`, `profile-notice`); its busy state ends in `finally` either way.
- **Email** (`signInWithEmail`): unreachable → the same line, no OTP asked for; otherwise Supabase's error goes through `accountProblem('link', error)`, so the page never shows `error.message`.
- **`accountProblem(kind, raw)`** (`src/account/problems.ts`, pure, `problems.test.ts`): `kind` is `'link'` (the email link) or `'load'` (a read of the account's connections or games); `raw` is `{ message, status? } | null`. Null → null. No answer (status 0, or the fetch's own words in Chrome / Safari / Firefox / Node: "Failed to fetch", "Load failed", "NetworkError", "fetch failed") or a gateway answering for a service that is down (502–504, Cloudflare's 520–530) → "Accounts are offline right now". A rate limit (429, "only request this after", "rate limit") → "Wait a minute, then try again". Anything else → "Couldn’t send the link. Try again." for `link`, **null for `load`**. `OFFLINE` is exported for the probe's callers.
- **My Games** (`GamesPage.tsx`): the `games-error` state's detail line (`games-error-detail`) is `accountProblem('load', …)` of the failed read and is left out when that is null, so a database error shows the title and Retry only; no answer shows "Accounts are offline right now". The reload notice beside Refresh is "Your games didn’t reload", plus " · {short text}" when the mapping has one, instead of the raw message. CSS: `.games-state .games-state-title + .btn-primary` gets `--space-2` on top so Retry keeps the gap the missing line would leave.
- **The fake** (`e2e/fakes/account.ts`): `FakeState.authDown` (default false); while on, `/auth/v1/health`, `/auth/v1/authorize` and `/auth/v1/otp` answer 503 (nothing recorded in `otpSentTo`); while off, `/auth/v1/health` answers 200.
- **Tests**: Vitest `src/account/problems.test.ts` (no answer in each browser's words, gateway statuses, rate limit by status and by words, other for both kinds, null). Playwright `e2e/profile.spec.ts`: Google with `authDown` (stays on `#/profile`, the line, the button enabled again, no `/auth/v1/authorize` request, one health check; back up, the same button signs in); email with `authDown` (the line, no OTP request, `otpSentTo` empty, the field kept; back up, the link is sent and the line goes); a 429 from the OTP endpoint shows "Wait a minute, then try again"; loading `#/profile` and `#/games` signed out and signed in makes no health request. `e2e/games.spec.ts`: a failed load shows no raw text (a 500 is the title alone; an aborted read says "Accounts are offline right now" after supabase-js's three retries, 1 + 2 + 4 s), the connections-read test no longer expects the raw message, and the reload notice is "Your games didn’t reload" with no raw text.

### Two-way doors decided

- **`load` errors other than offline / rate limit say nothing beyond the title** (no detail line), rather than a generic "Try again": the title already says the games didn't load and Retry sits under it (minimal text).
- **Gateway statuses count as offline** (502–504, 520–530), as well as no answer; a plain 500 doesn't (it is the service answering with an error).
- **The reload notice is mapped too** (not named in the ticket, same page and same raw-error problem): "Your games didn’t reload" alone, or " · Accounts are offline right now" / " · Wait a minute, then try again".
- **The line sits where the page's notice already was** (under the email form, for Google too), not beside the button: one notice place per page.
- **The probe lives in `session.ts`** (the ticket's first choice) and isn't exported; the health URL and key are exported from `supabase.ts` as `authHealth`, so the env is read in one place.
- **Resend also probes** (it goes through the same `signInWithEmail`).

### Not done here (deferred)

- Other raw texts on the account pages: "The sync failed: {message}" and "last sync failed: {last_error}" (My Games' status, the Profile tiles; the API's and the sites' words, pinned by `synced.test.ts`), the Profile tiles' failed connections read (`connectionRow`'s `message`) and Delete account's error. They belong with My Games (09) and Profile (10), or a later pass over sync errors.
- The error state is still a bordered `games-card`: ticket 09 owns My Games' card-less pass.

### Shots

Before/after at 1440×900 and 390×844 in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/04/{before,after}/` (script `accounts-offline.shots.ts`, config `shots.config.ts` there): Google pressed while down (before: the browser on the service's 503 page; after: the sign-in page with the line), the email link while down and rate-limited (before: the service's words; after: the short line), My Games' error from a database error (before: "the database is unavailable"; after: the title and Retry) and from no answer (before: "TypeError: Failed to fetch"; after: "Accounts are offline right now").

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
