# 04: Accounts offline

Status: ready-for-agent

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

(to fill in)
