#!/usr/bin/env bash
# Accounts setup wizard (profiles spec, ticket 01). Walks you through the steps only a human can do: the
# Supabase project, its auth providers, the Google OAuth client, the schema, and this repo's env file.
# Re-runnable: every step checks what is already there. Run: bash scripts/setup-account.sh
set -euo pipefail

ENV_FILE=".env.local"
MIGRATIONS=(supabase/migrations/*.sql)
bold() { printf '\033[1m%s\033[0m\n' "$*"; }
ask() { local v; read -r -p "$1 " v; echo "$v"; }
have() { grep -q "^$1=" "$ENV_FILE" 2>/dev/null; }
getenv() { grep "^$1=" "$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2-; }
setenv() { if have "$1"; then sed -i '' "s|^$1=.*|$1=$2|" "$ENV_FILE"; else echo "$1=$2" >> "$ENV_FILE"; fi; }

touch "$ENV_FILE"
bold "e4pawn · accounts setup"
echo "This writes publishable values and secrets to $ENV_FILE (git-ignored). Secrets never get a VITE_ prefix."
echo

bold "1. Supabase project"
echo "Open https://supabase.com/dashboard → New project (any region near you). When it is ready, open Project Settings → API."
if have VITE_SUPABASE_URL; then echo "Already set: VITE_SUPABASE_URL=$(getenv VITE_SUPABASE_URL)"; else
  url=$(ask "Project URL (https://<ref>.supabase.co):"); setenv VITE_SUPABASE_URL "$url"; fi
if have VITE_SUPABASE_ANON_KEY; then echo "Already set: VITE_SUPABASE_ANON_KEY"; else
  anon=$(ask "anon public key (publishable; it is fine in the browser):"); setenv VITE_SUPABASE_ANON_KEY "$anon"; fi
if have SUPABASE_SERVICE_ROLE_KEY; then echo "Already set: SUPABASE_SERVICE_ROLE_KEY"; else
  svc=$(ask "service_role key (secret; server functions only):"); setenv SUPABASE_SERVICE_ROLE_KEY "$svc"; fi
URL=$(getenv VITE_SUPABASE_URL); ANON=$(getenv VITE_SUPABASE_ANON_KEY)
echo

bold "2. The schema"
echo "Open the SQL editor in the dashboard and run, in order:"
for f in "${MIGRATIONS[@]}"; do echo "   $f"; done
echo "(With the Supabase CLI: supabase link --project-ref <ref> && supabase db push)"
read -r -p "Press Enter once the migrations have run… " _
code=$(curl -s -o /dev/null -w '%{http_code}' -H "apikey: $ANON" -H "Authorization: Bearer $ANON" "$URL/rest/v1/progress?select=user_id&limit=1" || true)
if [ "$code" = "200" ]; then echo "✓ the progress table answers (RLS hides rows to the anon key, as it should)"; else echo "✗ got HTTP $code from $URL/rest/v1/progress — check the migration ran and the URL/key"; fi
echo

bold "3. Auth providers"
echo "Dashboard → Authentication → Providers:"
echo " • Email: keep enabled (magic links). For production, set custom SMTP under Authentication → SMTP."
echo " • Google: enable it. Create an OAuth client at https://console.cloud.google.com/apis/credentials"
echo "   (type Web application) with this authorised redirect URI:"
echo "     $URL/auth/v1/callback"
echo "   Paste the client ID and secret into the Google provider in Supabase."
echo "Dashboard → Authentication → URL configuration:"
echo " • Site URL: your production URL (https://<app>.vercel.app), and add http://localhost:5173 to Redirect URLs."
read -r -p "Press Enter once Google and the URLs are set… " _
echo

bold "4. Try it locally"
echo "npm run dev → #/profile → Continue with Google. The chip in the header shows your initial when it worked."
echo "The API functions run under 'vercel dev' (not 'npm run dev'): connecting a site and the sync need them."
echo

bold "5. Vercel"
if have CRON_SECRET; then echo "Already set: CRON_SECRET"; else setenv CRON_SECRET "$(openssl rand -hex 24)"; echo "Generated CRON_SECRET"; fi
echo "Link the project once (vercel link), then push the environment:"
echo "   vercel env add VITE_SUPABASE_URL production      ← $(getenv VITE_SUPABASE_URL)"
echo "   vercel env add VITE_SUPABASE_ANON_KEY production ← the anon key"
echo "   vercel env add SUPABASE_SERVICE_ROLE_KEY production (sensitive)"
echo "   vercel env add CRON_SECRET production (sensitive)  ← $(getenv CRON_SECRET)"
echo "Deploy with 'vercel --prod'. Then:"
echo " • add the production URL to Supabase's Redirect URLs (step 3), and as Site URL;"
echo " • if you scheduled the old hourly pg_cron job, remove it in the SQL editor: select cron.unschedule('e4pawn-sync'); (visits sync now, ADR 0004);"
echo " • npm run smoke-account -- https://<app>.vercel.app"
