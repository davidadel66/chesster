-- When the server last started a sync of the connection, worked or not (fast-sync 05, ADR 0010). The per-connection
-- throttle and the browser's staleness rule read it, so a site that keeps failing waits between attempts instead
-- of being tried on every page load. Additive and nullable: rows from before it read as never attempted.

alter table public.connections add column if not exists last_attempt_at timestamptz;
