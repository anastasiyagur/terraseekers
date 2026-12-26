-- Rounds now go continent (one try), country (three tries), town (one try), with an optional
-- 90-second timer. Points: 20, then 80/50/20, then 100.

-- Some countries lie on two continents. Either answer is right for them.
alter table public.countries add column also_continent text
  check (also_continent in ('AF', 'AS', 'EU', 'NA', 'OC', 'SA') and also_continent <> continent);
update public.countries set also_continent = 'AS' where code in ('RU', 'CY', 'EG');
update public.countries set also_continent = 'EU' where code in ('TR', 'KZ', 'AZ', 'GE', 'AM');
update public.countries set also_continent = 'OC' where code = 'ID';

-- Games started under the old rules cannot be continued.
update public.games set expires_at = now() where expires_at > now();

alter table public.games add column timed boolean not null default true;

alter table public.game_rounds
  add column continent_points smallint not null default 0 check (continent_points in (0, 20)),
  add column chosen_continent text check (chosen_continent in ('AF', 'AS', 'EU', 'NA', 'OC', 'SA')),
  -- Set once the photo has loaded, so a slow connection does not cost time.
  add column deadline timestamptz,
  add column timed_out boolean not null default false,
  alter column stage set default 'continent',
  drop constraint game_rounds_stage_check,
  add constraint game_rounds_stage_check check (stage in ('continent', 'country', 'town', 'done')),
  drop constraint game_rounds_country_points_check,
  -- Wider than today's 80/50/20, because finished games keep their old points.
  add constraint game_rounds_country_points_check check (country_points between 0 and 100);

create or replace function public.game_state(p_game_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'gameId', g.id,
    'difficulty', g.difficulty,
    'timed', g.timed,
    'status', g.status,
    'totalRounds', 5,
    'score', (select sum(x.continent_points + x.country_points + x.town_points)
              from public.game_rounds x where x.game_id = g.id),
    'round', jsonb_build_object(
      'id', r.id,
      'number', r.round_number,
      'stage', r.stage,
      'view', jsonb_build_object('latitude', r.latitude, 'longitude', r.longitude,
                                 'heading', r.heading, 'pitch', r.pitch),
      -- Null while the clock is not running.
      'msLeft', case when r.stage <> 'done' and r.deadline is not null then
        greatest(0, floor(extract(epoch from r.deadline - now()) * 1000))::integer end,
      'timedOut', r.timed_out,
      'chosenContinent', r.chosen_continent,
      'continentPoints', r.continent_points,
      -- The player's own answer when it was right, which matters for two-continent countries.
      'continent', case when r.stage <> 'continent' then
        case when r.continent_points > 0 then r.chosen_continent else c.continent end end,
      'guesses', guesses.list,
      'guessesLeft', case when r.stage in ('continent', 'country') then 3 - guesses.misses else 0 end,
      'hints', jsonb_build_object(
        -- Rounded to two digits, for example 517802 becomes 520000.
        'population', case when guesses.misses >= 1 and r.population > 0 then
          round(r.population::numeric, 1 - floor(log(r.population::numeric))::integer)::bigint end,
        'firstLetter', case when guesses.misses >= 2 then left(c.name, 1) end
      ),
      'countryPoints', r.country_points,
      'townPoints', r.town_points,
      'skipped', r.skipped,
      'chosenTown', r.chosen_town,
      'townOptions', case when r.country_points > 0 then to_jsonb(r.town_options) end,
      'country', case when r.stage in ('town', 'done') then
        jsonb_build_object('code', c.code, 'name', c.name) end,
      'town', case when r.stage = 'done' then r.town end
    ),
    'summary', case when g.status = 'completed' then (
      select jsonb_agg(jsonb_build_object(
        'number', x.round_number, 'country', y.name, 'town', x.town,
        'points', x.continent_points + x.country_points + x.town_points,
        'continentRight', x.continent_points > 0, 'countryRight', x.country_points > 0,
        'townRight', x.town_points > 0, 'skipped', x.skipped, 'timedOut', x.timed_out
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

-- Ends the round if its time ran out. The grace period covers a guess sent at the last moment.
create function public.apply_timeout(p_round public.game_rounds, p_grace interval)
returns public.game_rounds
language plpgsql set search_path = '' as $$
begin
  if p_round.stage <> 'done' and p_round.deadline + p_grace < now() then
    update public.game_rounds set timed_out = true where id = p_round.id;
    perform public.finish_round(p_round.id);
    select * into p_round from public.game_rounds where id = p_round.id;
  end if;
  return p_round;
end;
$$;

-- Loads the round for a move, starting its clock if needed and ending it if time is up.
create function public.round_for_move(p_game_id uuid, p_token_hash text, p_round_id uuid)
returns public.game_rounds
language plpgsql set search_path = '' as $$
declare
  game public.games;
  round public.game_rounds;
begin
  game := public.lock_game(p_game_id, p_token_hash);
  round := public.current_round(game, p_round_id);
  if game.timed and round.deadline is null and round.stage <> 'done' then
    update public.game_rounds set deadline = now() + interval '90 seconds' where id = round.id
      returning * into round;
  end if;
  return public.apply_timeout(round, interval '2 seconds');
end;
$$;

create or replace function public.get_game(p_game_id uuid, p_token_hash text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  game public.games;
  round public.game_rounds;
begin
  game := public.lock_game(p_game_id, p_token_hash);
  select * into round from public.game_rounds
    where game_id = game.id and round_number = game.current_round;
  perform public.apply_timeout(round, interval '2 seconds');
  return public.game_state(p_game_id);
end;
$$;

drop function public.start_game(text, text);
create function public.start_game(p_token_hash text, p_difficulty text, p_timed boolean)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  new_game_id uuid;
  added integer;
begin
  if p_difficulty is null or p_difficulty not in ('easy', 'medium', 'hard') then
    raise exception 'INVALID_DIFFICULTY';
  end if;

  insert into public.games (guest_token_hash, difficulty, timed)
    values (p_token_hash, p_difficulty, p_timed) returning id into new_game_id;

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

-- Called when the photo has loaded. Loading the round for a move is what starts the clock.
create function public.begin_round(p_game_id uuid, p_token_hash text, p_round_id uuid)
returns jsonb
language plpgsql set search_path = '' as $$
begin
  perform public.round_for_move(p_game_id, p_token_hash, p_round_id);
  return public.game_state(p_game_id);
end;
$$;

-- Called when the player's clock reaches zero. Too early changes nothing.
create function public.time_up(p_game_id uuid, p_token_hash text, p_round_id uuid)
returns jsonb
language plpgsql set search_path = '' as $$
begin
  perform public.apply_timeout(
    public.round_for_move(p_game_id, p_token_hash, p_round_id), interval '0 seconds');
  return public.game_state(p_game_id);
end;
$$;

create function public.guess_continent(
  p_game_id uuid, p_token_hash text, p_round_id uuid, p_continent text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  round public.game_rounds;
begin
  round := public.round_for_move(p_game_id, p_token_hash, p_round_id);
  if round.timed_out or round.chosen_continent = p_continent then
    return public.game_state(p_game_id);
  end if;
  if round.stage <> 'continent' then raise exception 'CONTINENT_ALREADY_DECIDED'; end if;
  if p_continent is null or p_continent not in ('AF', 'AS', 'EU', 'NA', 'OC', 'SA') then
    raise exception 'UNKNOWN_CONTINENT';
  end if;

  update public.game_rounds r
    set stage = 'country', chosen_continent = p_continent,
      continent_points =
        case when p_continent in (c.continent, coalesce(c.also_continent, c.continent)) then 20 else 0 end
    from public.countries c
    where r.id = round.id and c.code = r.country_code;
  return public.game_state(p_game_id);
end;
$$;

create or replace function public.guess_country(
  p_game_id uuid, p_token_hash text, p_round_id uuid, p_country_code text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  round public.game_rounds;
  guess_count integer;
begin
  round := public.round_for_move(p_game_id, p_token_hash, p_round_id);
  -- Sending the same guess again changes nothing, so retries and double clicks are safe.
  if round.timed_out or exists (select 1 from public.round_guesses
             where round_id = round.id and country_code = p_country_code) then
    return public.game_state(p_game_id);
  end if;
  if round.stage = 'continent' then raise exception 'COUNTRY_NOT_OPEN'; end if;
  if round.stage <> 'country' then raise exception 'COUNTRY_ALREADY_DECIDED'; end if;
  if not exists (select 1 from public.countries where code = p_country_code) then
    raise exception 'UNKNOWN_COUNTRY';
  end if;

  select count(*) + 1 into guess_count from public.round_guesses where round_id = round.id;
  insert into public.round_guesses (round_id, guess_number, country_code)
    values (round.id, guess_count, p_country_code);

  if p_country_code = round.country_code then
    update public.game_rounds set stage = 'town', country_points = 110 - 30 * guess_count
      where id = round.id;
  elsif guess_count = 3 then
    perform public.finish_round(round.id);
  end if;
  return public.game_state(p_game_id);
end;
$$;

create or replace function public.guess_town(
  p_game_id uuid, p_token_hash text, p_round_id uuid, p_town text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  round public.game_rounds;
begin
  round := public.round_for_move(p_game_id, p_token_hash, p_round_id);
  if round.timed_out or round.chosen_town = p_town then
    return public.game_state(p_game_id);
  end if;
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

revoke all on function
  public.apply_timeout(public.game_rounds, interval), public.round_for_move(uuid, text, uuid),
  public.start_game(text, text, boolean), public.begin_round(uuid, text, uuid),
  public.time_up(uuid, text, uuid), public.guess_continent(uuid, text, uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.apply_timeout(public.game_rounds, interval), public.round_for_move(uuid, text, uuid),
  public.start_game(text, text, boolean), public.begin_round(uuid, text, uuid),
  public.time_up(uuid, text, uuid), public.guess_continent(uuid, text, uuid, text)
  to service_role;
