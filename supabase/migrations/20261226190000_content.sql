-- Phase 1: countries, locations, questions and their answer options.
-- Only the server (service_role) can use these tables. Browsers get no access.

create table public.countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name text not null unique check (name <> ''),
  continent text not null check (continent in ('AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA'))
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  -- The GeoNames number, so importing the same town twice updates it instead of copying it.
  geoname_id bigint unique,
  country_code text not null references public.countries (code),
  town text not null check (town <> ''),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  population integer check (population >= 0),
  heading double precision not null default 0 check (heading >= 0 and heading < 360),
  pitch double precision not null default 0 check (pitch between -90 and 90),
  suggested_difficulty text check (suggested_difficulty in ('easy', 'medium', 'hard')),
  imagery_provider text not null default 'google-street-view',
  coverage_status text not null default 'pending'
    check (coverage_status in ('pending', 'available', 'unavailable', 'stale')),
  -- True only when a person has looked at the view and approved it.
  reviewed boolean not null default false,
  -- False takes a location out of the game without deleting its history.
  active boolean not null default false,
  source text not null,
  source_license text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  explanation text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  created_at timestamptz not null default now(),
  published_at timestamptz
);

create table public.question_options (
  question_id uuid not null references public.questions (id) on delete cascade,
  country_code text not null references public.countries (code),
  primary key (question_id, country_code) -- also stops the same country appearing twice
);

create index locations_country_code_idx on public.locations (country_code);
create index locations_active_idx on public.locations (active, coverage_status);
create index questions_selection_idx on public.questions (difficulty, status, location_id);
create index questions_location_id_idx on public.questions (location_id);
create index question_options_country_code_idx on public.question_options (country_code);

-- Rules that involve more than one table cannot be CHECK constraints, so they are triggers.
-- They apply to every change, including edits made by hand in the Supabase dashboard.

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger locations_set_updated_at before update on public.locations
for each row execute function public.set_updated_at();

-- A question starts as a draft, is checked when published, and can then only be retired.
create function public.guard_question() returns trigger
language plpgsql set search_path = '' as $$
declare
  place public.locations;
  option_count integer;
  has_correct_option boolean;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Only draft questions can be deleted. Retire this one instead.';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'New questions must start as drafts.';
    end if;
    new.published_at := null;
    return new;
  end if;

  if old.status <> 'draft' then
    if old.status = 'published' and new.status = 'retired'
      and (new.id, new.location_id, new.difficulty, new.explanation, new.created_at, new.published_at)
        is not distinct from
          (old.id, old.location_id, old.difficulty, old.explanation, old.created_at, old.published_at)
    then
      return new;
    end if;
    raise exception 'Published questions cannot be edited. Retire this one and create a new one.';
  end if;

  if new.status = 'retired' then
    raise exception 'A draft cannot be retired. Delete it instead.';
  end if;

  if new.status = 'published' then
    -- Locking the location stops it changing while the question is being published.
    select * into place from public.locations where id = new.location_id for share;
    if not place.active or place.coverage_status <> 'available' then
      raise exception 'The location must be active and have imagery available.';
    end if;
    if btrim(new.explanation) = '' then
      raise exception 'The question needs an explanation.';
    end if;
    select count(*), coalesce(bool_or(country_code = place.country_code), false)
      into option_count, has_correct_option
      from public.question_options where question_id = new.id;
    if option_count <> 4 then
      raise exception 'The question needs exactly four countries, but has %.', option_count;
    end if;
    if not has_correct_option then
      raise exception 'One of the four countries must be the correct one.';
    end if;
    new.published_at := now();
  else
    new.published_at := null;
  end if;
  return new;
end;
$$;

create trigger questions_guard before insert or update or delete on public.questions
for each row execute function public.guard_question();

-- Answer options can only change while their question is a draft.
create function public.guard_question_option() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Locking the question stops it being published while its options change.
  if tg_op <> 'INSERT' then
    perform 1 from public.questions where id = old.question_id and status <> 'draft' for share;
    if found then
      raise exception 'The countries of a published question cannot be changed.';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  perform 1 from public.questions where id = new.question_id for share;
  perform 1 from public.questions where id = new.question_id and status <> 'draft';
  if found then
    raise exception 'The countries of a published question cannot be changed.';
  end if;
  return new;
end;
$$;

create trigger question_options_guard before insert or update or delete on public.question_options
for each row execute function public.guard_question_option();

-- Moving a location to another place would change the answer of finished games.
create function public.guard_location() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.country_code, new.latitude, new.longitude)
      is distinct from (old.country_code, old.latitude, old.longitude)
    and exists (
      select 1 from public.questions where location_id = old.id and status <> 'draft'
    )
  then
    raise exception 'This location is used by a published question, so it cannot be moved.';
  end if;
  return new;
end;
$$;

create trigger locations_guard before update on public.locations
for each row execute function public.guard_location();

-- Access. RLS with no policies blocks everyone except service_role, which bypasses RLS.
alter table public.countries enable row level security;
alter table public.locations enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;

revoke all on public.countries, public.locations, public.questions, public.question_options
  from public, anon, authenticated, service_role;
grant select, insert, update on public.countries, public.locations to service_role;
grant select, insert, update, delete on public.questions, public.question_options to service_role;

revoke all on function public.set_updated_at(), public.guard_question(),
  public.guard_question_option(), public.guard_location()
  from public, anon, authenticated;
