-- Run after crew-management.sql. This default applies only to newly created crews.
alter table public.crews alter column is_discoverable set default true;
