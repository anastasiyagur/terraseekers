-- Phase 2: games. Guess the country (up to five tries), then pick the town from four.
-- Every rule lives in these functions, so each guess is checked, scored and saved in one
-- transaction. The functions return only what the player is allowed to see.

-- GeoNames still lists two countries that no longer exist.
delete from public.countries where code in ('CS', 'AN');

-- Three other towns in the same country, used as wrong choices. Empty means not playable yet.
alter table public.locations
  add column wrong_towns text[] not null default '{}'
  check (cardinality(wrong_towns) in (0, 3) and town <> all (wrong_towns));

create table public.games (
  id uuid primary key default gen_random_uuid(),
  -- Hash of the player's secret cookie. The cookie itself is never stored.
  guest_token_hash text not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  status text not null default 'active' check (status in ('active', 'completed')),
  current_round smallint not null default 1 check (current_round between 1 and 5),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz not null default now() + interval '24 hours'
);

create table public.game_rounds (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  round_number smallint not null check (round_number between 1 and 5),
  location_id uuid not null references public.locations (id),
  -- Copied when the game starts, so later edits cannot change a game's answers.
  country_code text not null references public.countries (code),
  town text not null,
  population integer,
  latitude double precision not null,
  longitude double precision not null,
  heading double precision not null,
  pitch double precision not null,
  town_options text[] not null check (cardinality(town_options) = 4 and town = any (town_options)),
  stage text not null default 'country' check (stage in ('country', 'town', 'done')),
  country_points smallint not null default 0 check (country_points in (0, 20, 40, 60, 80, 100)),
  town_points smallint not null default 0 check (town_points in (0, 100)),
  chosen_town text check (chosen_town = any (town_options)),
  skipped boolean not null default false,
  presented_at timestamptz,
  finished_at timestamptz,
  unique (game_id, round_number),
  unique (game_id, location_id),
  check (town_points = 0 or (country_points > 0 and chosen_town = town)),
  check ((stage = 'done') = (finished_at is not null))
);

create table public.round_guesses (
  round_id uuid not null references public.game_rounds (id) on delete cascade,
  guess_number smallint not null check (guess_number between 1 and 5),
  country_code text not null references public.countries (code),
  guessed_at timestamptz not null default now(),
  primary key (round_id, guess_number),
  unique (round_id, country_code)
);

create index games_expires_at_idx on public.games (expires_at);
create index game_rounds_location_id_idx on public.game_rounds (location_id);

-- What the player may see right now. Answers appear only once they have been earned or missed.
create function public.game_state(p_game_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'gameId', g.id,
    'difficulty', g.difficulty,
    'status', g.status,
    'totalRounds', 5,
    'score', (select sum(x.country_points + x.town_points)
              from public.game_rounds x where x.game_id = g.id),
    'round', jsonb_build_object(
      'id', r.id,
      'number', r.round_number,
      'stage', r.stage,
      'view', jsonb_build_object('latitude', r.latitude, 'longitude', r.longitude,
                                 'heading', r.heading, 'pitch', r.pitch),
      'guesses', guesses.list,
      'guessesLeft', case when r.stage = 'country' then 5 - guesses.misses else 0 end,
      'hints', jsonb_build_object(
        'continent', case when guesses.misses >= 1 then c.continent end,
        -- Rounded to two digits, for example 517802 becomes 520000.
        'population', case when guesses.misses >= 2 and r.population > 0 then
          round(r.population::numeric, 1 - floor(log(r.population::numeric))::integer)::bigint end,
        'firstLetter', case when guesses.misses >= 3 then left(c.name, 1) end
      ),
      'countryPoints', r.country_points,
      'townPoints', r.town_points,
      'skipped', r.skipped,
      'chosenTown', r.chosen_town,
      'townOptions', case when r.country_points > 0 then to_jsonb(r.town_options) end,
      'country', case when r.stage <> 'country' then
        jsonb_build_object('code', c.code, 'name', c.name) end,
      'town', case when r.stage = 'done' then r.town end
    ),
    'summary', case when g.status = 'completed' then (
      select jsonb_agg(jsonb_build_object(
        'number', x.round_number, 'country', y.name, 'town', x.town,
        'points', x.country_points + x.town_points, 'skipped', x.skipped
      ) order by x.round_number)
      from public.game_rounds x join public.countries y on y.code = x.country_code
      where x.game_id = g.id
    ) end
  )
  from public.games g
  join public.game_rounds r on r.game_id = g.id and r.round_number = g.current_round
  join public.countries c on c.code = r.country_code
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object(
             'code', gc.code, 'name', gc.name, 'correct', gc.code = r.country_code
           ) order by rg.guess_number), '[]'::jsonb) as list,
           count(*) filter (where gc.code <> r.country_code) as misses
    from public.round_guesses rg join public.countries gc on gc.code = rg.country_code
    where rg.round_id = r.id
  ) guesses
  where g.id = p_game_id;
$$;

-- Finds the player's own game and locks it, so two requests cannot change it at once.
create function public.lock_game(p_game_id uuid, p_token_hash text) returns public.games
language plpgsql set search_path = '' as $$
declare
  game public.games;
begin
  select * into game from public.games
    where id = p_game_id and guest_token_hash = p_token_hash and expires_at > now()
    for update;
  -- The same error for "not yours" and "does not exist", so game IDs cannot be probed.
  if not found then raise exception 'GAME_NOT_FOUND'; end if;
  return game;
end;
$$;

create function public.get_game(p_game_id uuid, p_token_hash text) returns jsonb
language plpgsql set search_path = '' as $$
begin
  perform public.lock_game(p_game_id, p_token_hash);
  return public.game_state(p_game_id);
end;
$$;

create function public.start_game(p_token_hash text, p_difficulty text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  new_game_id uuid;
  added integer;
begin
  if p_difficulty is null or p_difficulty not in ('easy', 'medium', 'hard') then
    raise exception 'INVALID_DIFFICULTY';
  end if;

  insert into public.games (guest_token_hash, difficulty)
    values (p_token_hash, p_difficulty) returning id into new_game_id;

  -- One random town from each country, then five of those countries.
  insert into public.game_rounds (game_id, round_number, location_id, country_code, town,
      population, latitude, longitude, heading, pitch, town_options, presented_at)
    select new_game_id, row_number() over (), p.id, p.country_code, p.town, p.population,
        p.latitude, p.longitude, p.heading, p.pitch,
        array(select t from unnest(p.wrong_towns || p.town) t order by random()),
        case when row_number() over () = 1 then now() end
      from (
        select * from (
          select distinct on (l.country_code) l.* from public.locations l
            where l.active and l.coverage_status = 'available'
              and l.suggested_difficulty = p_difficulty and cardinality(l.wrong_towns) = 3
            order by l.country_code, random()
        ) one_per_country
        order by random() limit 5
      ) p;
  get diagnostics added = row_count;
  if added < 5 then raise exception 'NOT_ENOUGH_LOCATIONS'; end if;

  return public.game_state(new_game_id);
end;
$$;

-- Ends a round, and the game too if it was the last one.
create function public.finish_round(p_round_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  update public.game_rounds set stage = 'done', finished_at = now() where id = p_round_id;
  update public.games g set status = 'completed', completed_at = now()
    from public.game_rounds r
    where r.id = p_round_id and g.id = r.game_id and r.round_number = 5;
end;
$$;

-- Loads the round being played. Requests about any other round are refused.
create function public.current_round(p_game public.games, p_round_id uuid)
returns public.game_rounds
language plpgsql set search_path = '' as $$
declare
  round public.game_rounds;
begin
  select * into round from public.game_rounds
    where id = p_round_id and game_id = p_game.id and round_number = p_game.current_round;
  if not found then raise exception 'WRONG_ROUND'; end if;
  return round;
end;
$$;

create function public.guess_country(
  p_game_id uuid, p_token_hash text, p_round_id uuid, p_country_code text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  round public.game_rounds;
  guess_count integer;
begin
  round := public.current_round(public.lock_game(p_game_id, p_token_hash), p_round_id);

  -- Sending the same guess again changes nothing, so retries and double clicks are safe.
  if exists (select 1 from public.round_guesses
             where round_id = round.id and country_code = p_country_code) then
    return public.game_state(p_game_id);
  end if;
  if round.stage <> 'country' then raise exception 'COUNTRY_ALREADY_DECIDED'; end if;
  if not exists (select 1 from public.countries where code = p_country_code) then
    raise exception 'UNKNOWN_COUNTRY';
  end if;

  select count(*) + 1 into guess_count from public.round_guesses where round_id = round.id;
  insert into public.round_guesses (round_id, guess_number, country_code)
    values (round.id, guess_count, p_country_code);

  if p_country_code = round.country_code then
    update public.game_rounds set stage = 'town', country_points = 120 - 20 * guess_count
      where id = round.id;
  elsif guess_count = 5 then
    perform public.finish_round(round.id);
  end if;
  return public.game_state(p_game_id);
end;
$$;

create function public.guess_town(
  p_game_id uuid, p_token_hash text, p_round_id uuid, p_town text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  round public.game_rounds;
begin
  round := public.current_round(public.lock_game(p_game_id, p_token_hash), p_round_id);
  if round.chosen_town = p_town then return public.game_state(p_game_id); end if;
  if round.stage <> 'town' then raise exception 'TOWN_NOT_OPEN'; end if;
  if p_town is null or p_town <> all (round.town_options) then
    raise exception 'UNKNOWN_TOWN';
  end if;

  update public.game_rounds
    set chosen_town = p_town, town_points = case when p_town = town then 100 else 0 end
    where id = round.id;
  perform public.finish_round(round.id);
  return public.game_state(p_game_id);
end;
$$;

-- For broken photos. Points already earned in the round are kept.
create function public.skip_round(p_game_id uuid, p_token_hash text, p_round_id uuid)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  round public.game_rounds;
begin
  round := public.current_round(public.lock_game(p_game_id, p_token_hash), p_round_id);
  if round.skipped then return public.game_state(p_game_id); end if;
  if round.stage = 'done' then raise exception 'ROUND_FINISHED'; end if;
  update public.game_rounds set skipped = true where id = round.id;
  perform public.finish_round(round.id);
  return public.game_state(p_game_id);
end;
$$;

create function public.next_round(p_game_id uuid, p_token_hash text, p_round_id uuid)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  game public.games;
  round public.game_rounds;
begin
  game := public.lock_game(p_game_id, p_token_hash);
  -- A repeated request names the round we already left, so it must not advance again.
  if exists (select 1 from public.game_rounds where id = p_round_id and game_id = game.id
             and round_number = game.current_round - 1) then
    return public.game_state(p_game_id);
  end if;
  round := public.current_round(game, p_round_id);
  if round.stage <> 'done' then raise exception 'ROUND_NOT_FINISHED'; end if;
  if game.status = 'active' then
    update public.games set current_round = current_round + 1 where id = game.id;
    update public.game_rounds set presented_at = now()
      where game_id = game.id and round_number = game.current_round + 1;
  end if;
  return public.game_state(p_game_id);
end;
$$;

-- Access: the same rules as the content tables.
alter table public.games enable row level security;
alter table public.game_rounds enable row level security;
alter table public.round_guesses enable row level security;

revoke all on public.games, public.game_rounds, public.round_guesses
  from public, anon, authenticated, service_role;
grant select, insert, update on public.games, public.game_rounds, public.round_guesses
  to service_role;

revoke all on function
  public.game_state(uuid), public.lock_game(uuid, text), public.get_game(uuid, text),
  public.start_game(text, text), public.finish_round(uuid),
  public.current_round(public.games, uuid), public.guess_country(uuid, text, uuid, text),
  public.guess_town(uuid, text, uuid, text), public.skip_round(uuid, text, uuid),
  public.next_round(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function
  public.game_state(uuid), public.lock_game(uuid, text), public.get_game(uuid, text),
  public.start_game(text, text), public.finish_round(uuid),
  public.current_round(public.games, uuid), public.guess_country(uuid, text, uuid, text),
  public.guess_town(uuid, text, uuid, text), public.skip_round(uuid, text, uuid),
  public.next_round(uuid, text, uuid)
  to service_role;
