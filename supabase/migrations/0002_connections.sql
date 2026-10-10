-- Connected chess sites (profiles spec, ticket 02): one row per account and platform. Readable by the owner;
-- written only by the server functions (service role), which verify the account first.

create table public.connections (
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('lichess', 'chesscom')),
  username text not null,
  verified boolean not null default false,
  cursor jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  primary key (user_id, platform)
);

alter table public.connections enable row level security;

create policy "connections: owner reads" on public.connections
  for select using (auth.uid() = user_id);
