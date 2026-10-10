-- The hourly sync (profiles spec): Supabase's pg_cron calls the app's cron endpoint with the secret.
-- Run once in the SQL editor after deploying, with your values filled in. (Vercel's Hobby plan runs its own
-- crons daily at most; this keeps the hourly cadence for free.)
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'chess-tree-sync',
  '7 * * * *',
  $$
  select net.http_post(
    url := 'https://<your-app>.vercel.app/api/cron/sync',
    headers := '{"authorization": "Bearer <CRON_SECRET>", "content-type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
