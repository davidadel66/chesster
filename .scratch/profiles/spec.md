# Spec: Profiles: accounts on Supabase, connected chess sites, synced games, and a Games page

Status: shipped 2026-10-09 (tickets 01–04); the human setup steps remain (`scripts/setup-account.sh`). Amended 2026-11-09 by `docs/adr/0004-sync-on-visit.md`: the hourly sync is replaced by a sync on visit, with the daily cron as the backstop; the backstop was removed on 2026-11-11 (same ADR), so nothing syncs on a schedule.

Agreed with David on 2026-10-09: sign-in through Lichess and Google, Supabase and Vercel, an hourly sync plus a refresh on open. This spec replaces the "accounts and sync can come later" note in `.scratch/progress/spec.md` and the "Your games" import flow of gamification 02/06/08; the harness (`.scratch/harness/spec.md`) will run on the same stack.

## Problem Statement

Progress lives in one browser. Clear the site data, change device, or open the app on a phone, and everything is gone: the moves you know, your streak, your imported games. Importing games is a button you press with a username, so the report is only as fresh as the last time you remembered to press it. And the progress page mixes two different things: what you still have to learn, and the history of what you played.

## Solution

- **An account.** Sign in with Google, or with an email magic link. Your progress record is saved under your account and follows you to any device; signed out, the app works as today in the browser alone, and signing in merges what the browser has.
- **Connected sites, not imports.** On your profile you connect Lichess (through Lichess's own sign-in, which proves the account is yours) and Chess.com (by username; Chess.com offers no sign-in for third parties). Connected accounts are synced by the server: every hour, and whenever you open the Games page if the last sync is older than ten minutes. There is no import button; there is a status line ("Lichess · synced 4 minutes ago") and a Refresh.
- **Two pages.** `#/progress` is about the openings you are learning: Today, due moves, each opening's levels and readiness, Reset. `#/games` is the report over your games (filters, KPIs, the two charts, the top opening, hotspots, the game list and the review popup), with the connection status at the top. `#/profile` holds the account and the connections.
- **Stack.** Supabase for Postgres and Auth; Vercel for the static app and the API as serverless functions; one schema in `supabase/migrations/`; row-level security so a browser can only ever read and write its own rows.

## User Stories

**Account**
1. As a learner, I want to sign in with Google or with an email link, so that my progress is saved under an account.
2. As a learner, I want signing in on a browser that already has progress to merge it with my account (the later review of each move wins, tallies and games are unioned), so that nothing I did is lost.
3. As a learner, I want my progress saved to the account after every change, with the browser keeping a copy, so that a dropped connection never loses a review.
4. As a learner on a second device, I want signing in to bring my progress down, so that I continue where I left off.
5. As a learner, I want to sign out, and to delete my account with everything under it, so that I stay in control.
6. As a visitor, I want the app to work without an account exactly as it does today, so that signing in is a choice.

**Connections**
7. As a learner, I want to connect Lichess by signing in to Lichess, so that the account is verified as mine and no one can attach my games to another profile.
8. As a learner, I want to connect Chess.com by typing my username, confirmed against Chess.com's public profile, so that my games there are read too.
9. As a learner, I want to disconnect a site, which forgets its games, so that I can undo a connection.
10. As a learner, I want each connection to show when it was last synced and whether the last sync worked, so that a stale report is explained.

**Sync**
11. As a learner, I want the server to pull my new rated blitz, rapid and classical games every hour, so that the report keeps up without me doing anything.
12. As a learner, I want opening the Games page to refresh if the last sync is older than ten minutes, and a Refresh button for right now (at most once a minute), so that a game I just played shows up.
13. As a learner, I want a sync to add only games I don't have yet, so that nothing is counted twice.
14. As a learner, I want the first sync of a connection to go back a year or 500 games, whichever comes first, so that the report starts with history.

**Pages**
15. As a learner, I want `#/games` to be the report I know, fed from my account, with the connection status at the top and "Connect a site" when there is none, so that history has its own place.
16. As a learner, I want `#/progress` to be only about the openings I am learning, so that it is short and I can see what to do today.
17. As a learner, I want the headers to link to Progress, Games and my profile, so that I can move between them.
18. As a visitor who is signed out, I want `#/games` to tell me that connecting Lichess or Chess.com needs an account, with a sign-in button, so that I know why it is empty.

**Maintainer**
19. As the maintainer, I want the matcher and the report to stay pure modules shared by the browser and the server, so that both agree on every number.
20. As the maintainer, I want every secret server-side only (service role key, cron secret), and the browser to hold only the publishable Supabase URL and anon key, so that nothing leaks into the bundle.
21. As the maintainer, I want Playwright to keep running without a Supabase instance (the API and Supabase endpoints faked with `page.route`), so that the suite stays fast and hermetic, with one smoke script against a real project before a deploy.

## Decisions David should know about

- **Lichess is a connection, not a sign-in.** Supabase Auth has Google and email magic links built in; it has no way to mint a session from Lichess's OAuth (Lichess is plain OAuth 2, not OpenID Connect). So sign-in is Google or an email link, and "Connect Lichess" runs Lichess's OAuth PKCE flow to prove ownership. The effect David wanted, a verified Lichess account on the profile, is kept; the sign-in button itself is Google or email.
- **Hourly cron on Vercel needs the Pro plan.** Vercel's Hobby plan runs crons at most once a day. Two ways to keep "hourly": Vercel Pro, or Supabase's `pg_cron` calling the sync endpoint hourly (free). The spec goes with `pg_cron` as the default, with the refresh-on-open as the thing most people actually experience; switching to a Vercel cron is a one-file change.
- **No anonymous import.** The manual username import goes away; games need an account. Signed-out visitors keep Practice, progress in the browser, and bot games.

## Implementation Decisions

**Supabase**
- Auth providers: Google, email (magic link). Production email through custom SMTP (Resend or similar); Supabase's built-in sender is enough for development.
- Schema (`supabase/migrations/0001_profiles.sql`):
  - `profiles` (`id` = `auth.users.id`, `display_name`, `created_at`).
  - `progress` (`user_id` PK, `record jsonb` (the version-1 record without `games`), `updated_at`). The client writes it through RLS (debounced 2 s after a change; the browser copy stays the cache). Merge on sign-in: per move key the later `last` wins; days are summed per date (reviews, punishes, games) with the goal from the account; celebration flags take the later date; the goal takes the account's.
  - `connections` (`user_id`, `platform` ∈ {lichess, chesscom}, `username`, `verified`, `cursor jsonb` (Lichess: `since`; Chess.com: the newest month read and the ids seen), `last_synced_at`, `last_error`, PK (`user_id`, `platform`)). Readable by the owner; written only by the service role.
  - `games` (`user_id`, `id` (the platform id, or `bot-<time>`), `platform`, `played_at`, `summary jsonb` (the `GameSummary`), PK (`user_id`, `id`)). Readable by the owner; imported rows written by the service role, bot games by the owner.
  - RLS on every table; a `delete_account()` function removes everything under a user.
- `pg_cron` schedule: every hour, `pg_net` POSTs `/api/cron/sync` with the cron secret.

**Vercel functions** (`api/`, Node, TypeScript, bundler resolution; `tsconfig.api.json`)
- `POST /api/sync` (bearer: the user's Supabase JWT): for each connection of that user, pull new games (Lichess export with `since`; Chess.com archives newest first until seen), match on the server with the shared matcher and the trees (imported from `src/data`), insert summaries, advance the cursor; at most once per 60 s per user (returns the last result otherwise).
- `POST /api/cron/sync` (header: the cron secret): every connection with `last_synced_at` older than 55 minutes, in batches, with the same code path.
- `POST /api/connect/lichess` (the user's JWT + the Lichess access token obtained client-side by PKCE): calls Lichess `/api/account`, stores the username as verified, discards the token (the public export needs none), queues a first sync.
- `POST /api/connect/chesscom` (JWT + username): checks `api.chess.com/pub/player/{username}` exists, stores it, queues a first sync.
- `DELETE /api/connect/:platform`: removes the connection and its games.
- Shared code lives in `src/games/` (matcher, report) and `src/progress/` (record, merge), imported by both the app and the functions; the functions never import React or the registry.

**Client**
- `src/account/`: the Supabase client (anon key), `useSession`, the progress sync layer (`remote.ts`: load, merge, debounced save), the API client with the JWT.
- Routes: `#/games`, `#/profile`; `#/progress` loses the Your games section; headers gain Games and a profile chip (avatar initial or "Sign in").
- `#/games`: connection status row (per site: name, username, last synced, error, Refresh), the report (`GamesDashboard`) over the account's games, the review popup; signed out: the sign-in prompt.
- `#/profile`: the account (email, display name, sign out, delete account), the connections (Connect Lichess, Connect Chess.com with a username field, Disconnect), the data note ("your games are read from the sites' public data; nothing is posted").
- Lichess connect: PKCE started in the browser (`https://lichess.org/oauth`, client id = the app's origin, no scopes), the callback at `#/profile?lichess=…` exchanges the code at `https://lichess.org/api/token` in the browser, then posts the token to `/api/connect/lichess`, which verifies and discards it.
- Bot games finished while signed in are written to `games` by the client (RLS); signed out, they stay in the browser record as today and are uploaded by the merge on sign-in.

**Environment and deploy**
- Browser: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable). Server only: `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`. Never a `VITE_` prefix on a secret.
- `vercel.json`: the static build, the functions, SPA rewrites for `#` routes (none needed: hash routing), a daily cron as the backstop.
- `npm run smoke-account` against a real project before a deploy: sign in with a test user, connect a known Lichess account, sync, read the report.

## Testing Decisions

- **Vitest:** the merge (every rule above, with explicit times); the server sync's pure parts (cursor advance for both platforms, dedupe, batch selection); the API handlers with a fake Supabase client and fake fetch.
- **Playwright:** the Supabase auth and REST endpoints and `/api/*` are faked with `page.route` from one fixture (`e2e/fakes/account.ts`) that holds an in-memory user, record, connections and games; covers sign-in and merge, the profile's connections, the Games page's status and refresh, the trimmed progress page, and the signed-out prompts. Existing Your games tests move to `#/games` through the fake.
- **Smoke:** the script above, run by hand before a deploy.

## Out of Scope

- Social features, sharing, leaderboards.
- Chess.com OAuth (none exists), Lichess tokens kept for private data.
- Real-time (websocket) updates; polling on open is enough.
- The coach (harness spec); it will reuse this account and run as functions on the same Vercel project, with the engine in a separate service or the WebAssembly build inside a function (decided in harness 01).

## Further Notes

- Supabase's free tier pauses projects after a week without traffic; the hourly cron keeps a production project awake, and a paused dev project just needs a click.
- The record stays version 1; `games` leave the record and live in their table, so the browser copy of the record shrinks.
