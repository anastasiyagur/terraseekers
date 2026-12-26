-- Daily limits on new games. Each game opens one billed Google viewer, so games are what we count.
-- Days follow UTC.

-- To change a limit, edit the number in the Supabase table editor. "site" at 0 stops new games.
create table public.usage_limits (
  name text primary key check (name in ('site', 'network')),
  games_per_day integer not null check (games_per_day >= 0)
);
insert into public.usage_limits values
  ('site', 120),    -- everyone together: about 3,700 a month, under Google's 5,000 free
  ('network', 20);  -- one internet connection

create table public.usage_counts (
  day date not null,
  -- 'site', or a keyed hash of the player's internet address. The address itself is never stored.
  counter text not null,
  games integer not null,
  primary key (day, counter)
);

-- Counts one game, or refuses it. A refusal undoes the count, because the whole transaction fails.
create function public.count_game(p_counter text, p_limit_name text, p_error text) returns void
language plpgsql set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  used integer;
begin
  -- One statement, so games started at the same moment cannot slip past the limit.
  insert into public.usage_counts as c (day, counter, games) values (today, p_counter, 1)
    on conflict (day, counter) do update set games = c.games + 1
    returning c.games into used;
  if used > coalesce((select games_per_day from public.usage_limits where name = p_limit_name), 0) then
    raise exception '%', p_error;
  end if;
end;
$$;

-- What the website calls. p_network_hash is null only while developing on your own computer.
create function public.start_limited_game(
  p_token_hash text, p_difficulty text, p_timed boolean, p_network_hash text
) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if p_network_hash is not null then
    perform public.count_game(p_network_hash, 'network', 'TOO_MANY_GAMES');
  end if;
  perform public.count_game('site', 'site', 'SITE_LIMIT_REACHED');
  -- Old addresses have no further use. The site totals stay, as a record of usage.
  delete from public.usage_counts
    where counter <> 'site' and day < (now() at time zone 'utc')::date;
  return public.start_game(p_token_hash, p_difficulty, p_timed);
end;
$$;

-- Access: the same rules as the other tables.
alter table public.usage_limits enable row level security;
alter table public.usage_counts enable row level security;
revoke all on public.usage_limits, public.usage_counts from public, anon, authenticated, service_role;
grant select on public.usage_limits to service_role;
grant select, insert, update, delete on public.usage_counts to service_role;
revoke all on function
  public.count_game(text, text, text), public.start_limited_game(text, text, boolean, text)
  from public, anon, authenticated;
grant execute on function
  public.count_game(text, text, text), public.start_limited_game(text, text, boolean, text)
  to service_role;
