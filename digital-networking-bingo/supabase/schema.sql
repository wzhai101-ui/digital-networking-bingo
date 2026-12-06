create extension if not exists pgcrypto;

create table if not exists public.bingo_events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  status text not null default 'joining' check (status in ('joining', 'playing', 'paused', 'finished')),
  starts_at timestamptz,
  duration_seconds integer not null default 480 check (duration_seconds between 60 and 3600),
  admin_pin_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bingo_players (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.bingo_events(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  session_token_hash bytea not null,
  card jsonb not null,
  completed jsonb not null default '{}'::jsonb,
  is_bingo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bingo_players_event_id_idx on public.bingo_players(event_id);

create table if not exists public.bingo_event_stats (
  event_id uuid primary key references public.bingo_events(id) on delete cascade,
  player_count bigint not null default 0,
  completed_squares bigint not null default 0,
  bingo_count bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.bingo_events enable row level security;
alter table public.bingo_players enable row level security;
alter table public.bingo_event_stats enable row level security;

revoke all on public.bingo_events from anon, authenticated;
revoke all on public.bingo_players from anon, authenticated;
revoke all on public.bingo_event_stats from anon, authenticated;

create or replace function public.refresh_bingo_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid := coalesce(new.event_id, old.event_id);
begin
  insert into public.bingo_event_stats (event_id, player_count, completed_squares, bingo_count, updated_at)
  select
    v_event_id,
    count(*),
    coalesce(sum((select count(*) from jsonb_object_keys(p.completed))), 0),
    count(*) filter (where p.is_bingo),
    now()
  from public.bingo_players p
  where p.event_id = v_event_id
  on conflict (event_id) do update set
    player_count = excluded.player_count,
    completed_squares = excluded.completed_squares,
    bingo_count = excluded.bingo_count,
    updated_at = excluded.updated_at;
  return coalesce(new, old);
end;
$$;

drop trigger if exists bingo_players_refresh_stats on public.bingo_players;
create trigger bingo_players_refresh_stats
after insert or update of completed, is_bingo or delete on public.bingo_players
for each row execute function public.refresh_bingo_stats();

create or replace function public.get_bingo_event(p_slug text)
returns table (
  title text,
  status text,
  starts_at timestamptz,
  duration_seconds integer
)
language sql
stable
security definer
set search_path = public
as $$
  select e.title, e.status, e.starts_at, e.duration_seconds
  from public.bingo_events e
  where e.slug = p_slug
  limit 1;
$$;

create or replace function public.get_bingo_stats(p_slug text)
returns table (
  player_count bigint,
  completed_squares bigint,
  bingo_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(s.player_count, 0),
    coalesce(s.completed_squares, 0),
    coalesce(s.bingo_count, 0)
  from public.bingo_events e
  left join public.bingo_event_stats s on s.event_id = e.id
  where e.slug = p_slug
  limit 1;
$$;

create or replace function public.join_bingo(
  p_slug text,
  p_display_name text,
  p_card jsonb
)
returns table (
  player_id uuid,
  player_token text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.bingo_events%rowtype;
  v_player_id uuid;
  v_token text := gen_random_uuid()::text;
  v_display_name text := btrim(p_display_name);
begin
  select * into v_event
  from public.bingo_events
  where slug = p_slug;

  if not found then
    raise exception 'Event not found.';
  end if;
  if v_event.status not in ('joining', 'playing') then
    raise exception 'This event is not accepting players right now.';
  end if;
  if char_length(v_display_name) not between 2 and 40 then
    raise exception 'Display name must be between 2 and 40 characters.';
  end if;
  if jsonb_typeof(p_card) <> 'array' or jsonb_array_length(p_card) <> 9 then
    raise exception 'A valid card must contain exactly nine statements.';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_card) item
    where jsonb_typeof(item) <> 'object'
       or char_length(coalesce(item->>'text', '')) not between 4 and 180
       or coalesce(item->>'category', '') not in ('career', 'collaboration', 'fun', 'observable', 'leader')
  ) then
    raise exception 'The card contains an invalid statement.';
  end if;

  insert into public.bingo_players (
    event_id,
    display_name,
    session_token_hash,
    card
  )
  values (
    v_event.id,
    v_display_name,
    digest(v_token, 'sha256'),
    p_card
  )
  returning id into v_player_id;

  return query select v_player_id, v_token;
end;
$$;

create or replace function public.save_bingo_progress(
  p_player_id uuid,
  p_player_token text,
  p_completed jsonb
)
returns table (
  is_bingo boolean,
  completed_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_keys integer[];
  v_is_bingo boolean;
  v_completed_count integer;
begin
  if not exists (
    select 1
    from public.bingo_players p
    where p.id = p_player_id
      and p.session_token_hash = digest(p_player_token, 'sha256')
  ) then
    raise exception 'Your game session could not be verified.';
  end if;
  if jsonb_typeof(p_completed) <> 'object' then
    raise exception 'Progress must be a JSON object.';
  end if;

  select count(*)::integer into v_completed_count
  from jsonb_object_keys(p_completed);

  if v_completed_count > 9 then
    raise exception 'Progress contains too many completed squares.';
  end if;
  if exists (
    select 1
    from jsonb_each(p_completed) entry
    where entry.key !~ '^[0-8]$'
       or jsonb_typeof(entry.value) <> 'string'
       or char_length(btrim(entry.value #>> '{}')) not between 2 and 50
  ) then
    raise exception 'Progress contains an invalid square or name.';
  end if;
  if exists (
    select 1
    from jsonb_each_text(p_completed)
    group by lower(btrim(value))
    having count(*) > 2
  ) then
    raise exception 'The same person can appear no more than twice.';
  end if;

  select coalesce(array_agg(key::integer), array[]::integer[]) into v_keys
  from jsonb_object_keys(p_completed);

  v_is_bingo :=
       array[0,1,2] <@ v_keys
    or array[3,4,5] <@ v_keys
    or array[6,7,8] <@ v_keys
    or array[0,3,6] <@ v_keys
    or array[1,4,7] <@ v_keys
    or array[2,5,8] <@ v_keys
    or array[0,4,8] <@ v_keys
    or array[2,4,6] <@ v_keys;

  update public.bingo_players
  set completed = p_completed,
      is_bingo = v_is_bingo,
      updated_at = now()
  where id = p_player_id;

  return query select v_is_bingo, v_completed_count;
end;
$$;

create or replace function public.admin_bingo_action(
  p_slug text,
  p_pin text,
  p_action text,
  p_duration_seconds integer default 480
)
returns table (
  status text,
  starts_at timestamptz,
  duration_seconds integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.bingo_events%rowtype;
begin
  select * into v_event
  from public.bingo_events
  where slug = p_slug;

  if not found then
    raise exception 'Event not found.';
  end if;
  if crypt(p_pin, v_event.admin_pin_hash) <> v_event.admin_pin_hash then
    raise exception 'Incorrect facilitator PIN.';
  end if;
  if p_action not in ('open', 'start', 'finish', 'reset') then
    raise exception 'Unsupported event action.';
  end if;
  if p_duration_seconds not between 60 and 3600 then
    raise exception 'Duration must be between 60 and 3600 seconds.';
  end if;

  if p_action = 'reset' then
    delete from public.bingo_players where event_id = v_event.id;
    update public.bingo_events
    set status = 'joining', starts_at = null, duration_seconds = p_duration_seconds, updated_at = now()
    where id = v_event.id;
  elsif p_action = 'start' then
    update public.bingo_events
    set status = 'playing', starts_at = now(), duration_seconds = p_duration_seconds, updated_at = now()
    where id = v_event.id;
  elsif p_action = 'finish' then
    update public.bingo_events
    set status = 'finished', updated_at = now()
    where id = v_event.id;
  else
    update public.bingo_events
    set status = 'joining', starts_at = null, duration_seconds = p_duration_seconds, updated_at = now()
    where id = v_event.id;
  end if;

  return query
  select e.status, e.starts_at, e.duration_seconds
  from public.bingo_events e
  where e.id = v_event.id;
end;
$$;

revoke all on function public.get_bingo_event(text) from public;
revoke all on function public.get_bingo_stats(text) from public;
revoke all on function public.join_bingo(text, text, jsonb) from public;
revoke all on function public.save_bingo_progress(uuid, text, jsonb) from public;
revoke all on function public.admin_bingo_action(text, text, text, integer) from public;

grant execute on function public.get_bingo_event(text) to anon, authenticated;
grant execute on function public.get_bingo_stats(text) to anon, authenticated;
grant execute on function public.join_bingo(text, text, jsonb) to anon, authenticated;
grant execute on function public.save_bingo_progress(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.admin_bingo_action(text, text, text, integer) to anon, authenticated;

insert into public.bingo_events (slug, title, admin_pin_hash)
values (
  'talent-talk-2026',
  'Digital Networking Bingo',
  crypt('2026', gen_salt('bf'))
)
on conflict (slug) do nothing;

insert into public.bingo_event_stats (event_id)
select id from public.bingo_events
where slug = 'talent-talk-2026'
on conflict (event_id) do nothing;

-- Change the facilitator PIN before publishing:
-- update public.bingo_events
-- set admin_pin_hash = crypt('YOUR-NEW-PIN', gen_salt('bf'))
-- where slug = 'talent-talk-2026';
