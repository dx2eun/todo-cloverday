-- Run after crews.sql. Existing crews remain invite-only until their owner enables discovery.
begin;

alter table public.crews add column if not exists is_discoverable boolean not null default false;

create or replace function public.search_crews(p_query text)
returns table (id uuid, name text, is_member boolean)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, public.is_crew_member(c.id)
  from public.crews c
  where auth.uid() is not null
    and c.is_discoverable
    and char_length(btrim(p_query)) between 1 and 40
    and strpos(lower(c.name), lower(btrim(p_query))) > 0
  order by (lower(c.name) = lower(btrim(p_query))) desc, lower(c.name), c.id
  limit 20;
$$;

create or replace function public.join_public_crew(p_crew_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
begin
  if member_id is null or not exists (select 1 from public.profiles where id = member_id) then
    raise exception 'Profile required';
  end if;

  perform 1 from public.crews where id = p_crew_id and is_discoverable for share;
  if not found then
    raise exception 'Crew is not open for joining' using errcode = '22023';
  end if;

  insert into public.crew_members (crew_id, user_id)
  values (p_crew_id, member_id) on conflict do nothing;
  return p_crew_id;
end;
$$;

create or replace function public.set_crew_discoverable(p_crew_id uuid, p_enabled boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update public.crews set is_discoverable = p_enabled
  where id = p_crew_id and owner_id = auth.uid();
  if not found then
    raise exception 'Crew owner required' using errcode = '42501';
  end if;
  return p_enabled;
end;
$$;

create or replace function public.delete_crew(p_crew_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.crews where id = p_crew_id and owner_id = auth.uid();
  if not found then
    raise exception 'Crew owner required' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.search_crews(text), public.join_public_crew(uuid),
  public.set_crew_discoverable(uuid, boolean), public.delete_crew(uuid) from public, anon;
grant execute on function public.search_crews(text), public.join_public_crew(uuid),
  public.set_crew_discoverable(uuid, boolean), public.delete_crew(uuid) to authenticated;

commit;
