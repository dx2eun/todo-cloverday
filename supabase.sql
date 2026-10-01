-- Run in the Supabase SQL Editor. This app shares task plans only; diaries remain private.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '친구',
  friend_code text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{"tasks":{},"goals":[],"routines":[]}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.friend_requests (
  id bigint generated always as identity primary key,
  requester_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  unique(requester_id, receiver_id),
  check (requester_id <> receiver_id)
);
create table if not exists public.friendships (
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, friend_id), check(user_id <> friend_id)
);
create or replace function public.create_friendship_on_accept()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status='accepted' and old.status is distinct from 'accepted' then
    insert into public.friendships(user_id,friend_id) values(new.requester_id,new.receiver_id),(new.receiver_id,new.requester_id) on conflict do nothing;
  end if;
  return new;
end; $$;
create or replace function public.guard_friend_request_update()
returns trigger language plpgsql as $$
begin
  if auth.uid() is distinct from old.receiver_id
     or new.requester_id is distinct from old.requester_id
     or new.receiver_id is distinct from old.receiver_id
     or old.status <> 'pending'
     or new.status not in ('accepted','declined') then
    raise exception 'Invalid friend request update';
  end if;
  return new;
end; $$;
drop trigger if exists friend_request_update_guard on public.friend_requests;
create trigger friend_request_update_guard before update on public.friend_requests for each row execute function public.guard_friend_request_update();
drop trigger if exists friend_request_accepted on public.friend_requests;
create trigger friend_request_accepted after update of status on public.friend_requests for each row execute function public.create_friendship_on_accept();

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
create policy "profiles readable by signed in users" on public.profiles for select to authenticated using (true);
create policy "users manage own profile" on public.profiles for insert to authenticated with check (auth.uid()=id);
create policy "users update own profile" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id);
create policy "users read own or friends plans" on public.plans for select to authenticated using (auth.uid()=user_id or exists(select 1 from public.friendships f where f.user_id=auth.uid() and f.friend_id=plans.user_id));
create policy "users insert own plan" on public.plans for insert to authenticated with check (auth.uid()=user_id);
create policy "users update own plan" on public.plans for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "participants read requests" on public.friend_requests for select to authenticated using (auth.uid()=requester_id or auth.uid()=receiver_id);
create policy "send friend request" on public.friend_requests for insert to authenticated with check (auth.uid()=requester_id and status='pending');
create policy "receiver responds to request" on public.friend_requests for update to authenticated using (auth.uid()=receiver_id and status='pending') with check (auth.uid()=receiver_id and status in ('accepted','declined'));
create policy "participants read friendship" on public.friendships for select to authenticated using (auth.uid()=user_id);
revoke all on public.profiles,public.plans,public.friend_requests,public.friendships from anon;
grant select,insert,update on public.profiles to authenticated;
grant select,insert,update on public.plans to authenticated;
grant select,insert,update on public.friend_requests to authenticated;
grant select on public.friendships to authenticated;
grant usage,select on sequence public.friend_requests_id_seq to authenticated;