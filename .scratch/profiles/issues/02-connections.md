# 02: Connected sites: Lichess by OAuth, Chess.com by username

**What to build:** On `#/profile`, Connect Lichess (PKCE, verified by the server) and Connect Chess.com (username checked); the `connections` table; Disconnect. See the spec: "connections", "Lichess connect".

**Blocked by:** 01

**Status:** ready-for-agent

- [x] **Schema:** `connections` in `0002_connections.sql`, RLS read-only for the owner.
- [x] **Functions:** `api/connect/lichess.ts`, `api/connect/chesscom.ts`, `api/connect/[platform].ts` (DELETE); a shared `api/_lib/` (Supabase service client, JWT check, errors).
- [x] **Client:** the PKCE flow (`src/account/lichessOauth.ts`, pure parts tested: verifier, challenge, state); the profile's connection cards with status; Disconnect.
- [x] **E2E:** connect Chess.com through the fake; the Lichess callback with a faked token exchange; disconnect.
- [x] **Gates:** as 01.
