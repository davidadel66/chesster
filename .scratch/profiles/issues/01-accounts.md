# 01: Accounts: Supabase Auth, the profile page, the synced progress record

**What to build:** Sign in with Google or an email link; `#/profile` with sign out and delete account; the progress record saved under the account after every change and merged on sign-in. See the spec: "Supabase", "Client", the merge rules.

**Blocked by:** None (needs the Supabase project and the Google OAuth client: a wizard walks David through them)

**Status:** ready-for-agent

- [x] **Wizard** (`scripts/setup-account.sh`, from the wizard skill): create the Supabase project, enable Google and email providers, create the Google OAuth client, fill `.env.local` and the Vercel env, apply the migration.
- [x] **Schema:** `supabase/migrations/0001_profiles.sql` (profiles, progress, RLS, `delete_account()`); `supabase/config.toml` for the local CLI.
- [x] **Client:** `src/account/supabase.ts`, `useSession`, `remote.ts` (load, merge, debounced save); `Root` reads the record from the account when signed in; the merge as pure `src/progress/merge.ts` with tests.
- [x] **`#/profile`:** sign in (Google, email), signed-in state, sign out, delete account (confirmed); the header chip on every page.
- [x] **E2E:** the fake account fixture; sign in merges the browser record; a change is saved; a second "device" (fresh storage) gets it; delete account.
- [x] **Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run e2e`.
