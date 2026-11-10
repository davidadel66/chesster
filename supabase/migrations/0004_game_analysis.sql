-- Game analysis (game-analysis spec, ticket 02; ADR 0005): one row per analysed game, computed in the
-- browser by the shipped Stockfish lite worker and written by the browser under RLS. Keyed and cascading with
-- `games`, so deleting a game (disconnecting its site, deleting the account) drops its analysis.

create table public.game_analysis (
  user_id uuid not null,
  id text not null, -- the game's id
  engine text not null, -- 'sf19-lite/n100000': a different engine re-analyses
  version smallint not null default 1, -- the derivation version: a newer one only recomputes
  analysed_at timestamptz not null default now(), -- an upsert over an existing row keeps it: the browser sends it
  evals jsonb not null, -- n+1 evaluations, White's view: {cp}, {mate} or {result}
  best jsonb not null, -- n+1 best moves, standard UCI, null at a finished position
  grades jsonb not null, -- n grades
  stages jsonb not null, -- book plies, middlegame start, endgame start, plies
  summary jsonb not null, -- per-stage totals, both sides' game accuracy, the turning point
  primary key (user_id, id),
  foreign key (user_id, id) references public.games (user_id, id) on delete cascade
);

alter table public.game_analysis enable row level security;

create policy "game_analysis: owner reads" on public.game_analysis
  for select using (auth.uid() = user_id);

-- Writes are the owner's, and only for a game row that is theirs.
create policy "game_analysis: owner inserts" on public.game_analysis
  for insert with check (
    auth.uid() = user_id
    and exists (select 1 from public.games g where g.user_id = auth.uid() and g.id = game_analysis.id)
  );

create policy "game_analysis: owner updates" on public.game_analysis
  for update using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.games g where g.user_id = auth.uid() and g.id = game_analysis.id)
  );

create policy "game_analysis: owner deletes" on public.game_analysis
  for delete using (auth.uid() = user_id);
