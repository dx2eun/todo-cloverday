-- Run after crew-management.sql to normalize crew search across all clients.
begin;

create or replace function public.search_crews(p_query text)
returns table (id uuid, name text, is_member boolean)
language sql stable security definer set search_path = ''
as $$
  with search_term as (
    select lower(regexp_replace(normalize(btrim(p_query), NFKC), '[[:space:]]+', '', 'g')) as search_key
    where char_length(btrim(p_query)) between 1 and 40
  ),
  searchable_crews as (
    select c.id, c.name, (m.user_id is not null) as is_member,
      lower(regexp_replace(normalize(c.name, NFKC), '[[:space:]]+', '', 'g')) as name_key
    from public.crews c
    left join public.crew_members m on m.crew_id = c.id and m.user_id = (select auth.uid())
    where (select auth.uid()) is not null and (c.is_discoverable or m.user_id is not null)
  )
  select c.id, c.name, c.is_member
  from searchable_crews c cross join search_term q
  where q.search_key <> '' and strpos(c.name_key, q.search_key) > 0
  order by (c.name_key = q.search_key) desc, lower(c.name), c.id
  limit 20;
$$;

revoke execute on function public.search_crews(text) from public, anon;
grant execute on function public.search_crews(text) to authenticated;

commit;
