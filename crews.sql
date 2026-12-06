-- Run after supabase.sql in the Supabase SQL Editor.
begin;

create table if not exists public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.crew_invites (
  crew_id uuid primary key references public.crews(id) on delete cascade,
  code text not null unique default upper(replace(gen_random_uuid()::text, '-', ''))
);

create table if not exists public.crew_members (
  crew_id uuid not null references public.crews(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (crew_id, user_id)
);
create index if not exists crew_members_user_idx on public.crew_members (user_id);

create table if not exists public.crew_shared_days (
  crew_id uuid not null,
  user_id uuid not null,
  day date not null,
  primary key (crew_id, user_id, day),
  foreign key (crew_id, user_id) references public.crew_members on delete cascade
);
create index if not exists crew_shared_days_day_idx on public.crew_shared_days (crew_id, day);

create table if not exists public.crew_messages (
  id bigint generated always as identity primary key,
  crew_id uuid not null references public.crews(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body, E' \t\n\r')) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists crew_messages_recent_idx on public.crew_messages (crew_id, id desc);

alter table public.crews enable row level security;
alter table public.crew_invites enable row level security;
alter table public.crew_members enable row level security;
alter table public.crew_shared_days enable row level security;
alter table public.crew_messages enable row level security;

create or replace function public.is_crew_member(p_crew_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.crew_members m
    where m.crew_id = p_crew_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.create_crew(p_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  new_crew_id uuid;
begin
  if member_id is null or not exists (select 1 from public.profiles where id = member_id) then
    raise exception 'Profile required';
  end if;

  insert into public.crews (name, owner_id)
  values (btrim(p_name), member_id) returning id into new_crew_id;
  insert into public.crew_members (crew_id, user_id) values (new_crew_id, member_id);
  insert into public.crew_invites (crew_id) values (new_crew_id);
  return new_crew_id;
end;
$$;

create or replace function public.join_crew(p_code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  target_crew_id uuid;
begin
  if member_id is null or not exists (select 1 from public.profiles where id = member_id) then
    raise exception 'Profile required';
  end if;

  select crew_id into target_crew_id
  from public.crew_invites
  where code = upper(btrim(p_code));

  if target_crew_id is null then
    raise exception 'Invalid crew invite' using errcode = '22023';
  end if;

  insert into public.crew_members (crew_id, user_id)
  values (target_crew_id, member_id) on conflict do nothing;
  return target_crew_id;
end;
$$;

create or replace function public.read_crew_tasks(p_crew_id uuid, p_day date)
returns table (user_id uuid, display_name text, tasks jsonb)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, profile.display_name, coalesce((
    select jsonb_agg(
      jsonb_build_object('text', task.item ->> 'text', 'done', coalesce(task.item -> 'done' = 'true'::jsonb, false))
      order by task.position
    )
    from jsonb_array_elements(
      case when jsonb_typeof(plan.data -> 'tasks' -> to_char(p_day, 'YYYY-MM-DD')) = 'array'
        then plan.data -> 'tasks' -> to_char(p_day, 'YYYY-MM-DD') else '[]'::jsonb end
    ) with ordinality as task(item, position)
    where jsonb_typeof(task.item -> 'text') = 'string'
      and task.item -> 'skipped' is distinct from 'true'::jsonb
  ), '[]'::jsonb)
  from public.crew_shared_days m
  join public.profiles profile on profile.id = m.user_id
  left join public.plans plan on plan.user_id = m.user_id
  where m.crew_id = p_crew_id and m.day = p_day and public.is_crew_member(p_crew_id)
  order by profile.display_name, m.user_id;
$$;

drop policy if exists crew_read_members on public.crews;
create policy crew_read_members on public.crews for select to authenticated
  using (public.is_crew_member(id));
drop policy if exists crew_invite_read_owner on public.crew_invites;
create policy crew_invite_read_owner on public.crew_invites for select to authenticated
  using (exists (select 1 from public.crews c where c.id = crew_id and c.owner_id = (select auth.uid())));
drop policy if exists crew_member_read_members on public.crew_members;
create policy crew_member_read_members on public.crew_members for select to authenticated
  using (public.is_crew_member(crew_id));
drop policy if exists crew_member_leave on public.crew_members;
create policy crew_member_leave on public.crew_members for delete to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.crews c where c.id = crew_id and c.owner_id <> (select auth.uid())
  ));
drop policy if exists crew_share_read_own on public.crew_shared_days;
create policy crew_share_read_own on public.crew_shared_days for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists crew_share_add_own on public.crew_shared_days;
create policy crew_share_add_own on public.crew_shared_days for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_crew_member(crew_id));
drop policy if exists crew_share_remove_own on public.crew_shared_days;
create policy crew_share_remove_own on public.crew_shared_days for delete to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists crew_chat_read_members on public.crew_messages;
create policy crew_chat_read_members on public.crew_messages for select to authenticated
  using (public.is_crew_member(crew_id));
drop policy if exists crew_chat_send_members on public.crew_messages;
create policy crew_chat_send_members on public.crew_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.is_crew_member(crew_id));

revoke all on public.crews, public.crew_invites, public.crew_members, public.crew_shared_days,
  public.crew_messages from public, anon, authenticated;
revoke all on sequence public.crew_messages_id_seq from public, anon, authenticated;
grant select on public.crews, public.crew_invites to authenticated;
grant select, delete on public.crew_members to authenticated;
grant select, insert, delete on public.crew_shared_days to authenticated;
grant select on public.crew_messages to authenticated;
grant insert (crew_id, sender_id, body) on public.crew_messages to authenticated;
grant usage on sequence public.crew_messages_id_seq to authenticated;

revoke execute on function public.is_crew_member(uuid), public.create_crew(text),
  public.join_crew(text), public.read_crew_tasks(uuid, date) from public, anon;
grant execute on function public.is_crew_member(uuid), public.create_crew(text),
  public.join_crew(text), public.read_crew_tasks(uuid, date) to authenticated;

commit;
