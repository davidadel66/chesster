-- Games under an account (profiles spec, ticket 03): imported by the server from the connected sites, or bot
-- games written by the browser. The summary is the app's GameSummary (the matcher's verdict plus the moves).

create table public.games (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  platform text not null check (platform in ('lichess', 'chesscom', 'bot')),
  played_at timestamptz not null,
  summary jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index games_user_played on public.games (user_id, played_at desc);

alter table public.games enable row level security;

create policy "games: owner reads" on public.games
  for select using (auth.uid() = user_id);

-- The browser may write its own bot games; imported games come from the server (service role).
create policy "games: owner writes bot games" on public.games
  for insert with check (auth.uid() = user_id and platform = 'bot');

create policy "games: owner deletes" on public.games
  for delete using (auth.uid() = user_id);
