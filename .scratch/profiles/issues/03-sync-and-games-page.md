# 03: Server sync and the Games page; Progress trimmed to the openings

**What to build:** `api/sync` and `api/cron/sync` pulling new games for connected accounts with the shared matcher; the `games` table; `#/games` with the connection status, Refresh and the report; `#/progress` without Your games; bot games written to the account. See the spec: "Sync", "Pages".

**Blocked by:** 02

**Status:** ready-for-agent

- [x] **Schema:** `games` in `0003_games.sql`; `pg_cron` + `pg_net` schedule (documented, applied by the wizard).
- [x] **Sync module** (`src/games/sync.ts`, pure parts): cursor advance per platform, dedupe against seen ids, the first-sync window (a year or 500 games); tests.
- [x] **Functions:** `api/sync.ts` (per-user, 60 s throttle), `api/cron/sync.ts` (stale connections, batches, the cron secret).
- [x] **Client:** `#/games` (status row, Refresh, the report over the account's games, the review popup; the signed-out prompt); refresh on open when older than 10 minutes; `#/progress` trimmed; headers; bot games to `games` when signed in.
- [x] **E2E:** the Games page through the fake (status, refresh, report); the moved Your games tests; the trimmed progress page; signed-out prompts.
- [x] **Gates:** as 01.
