create extension if not exists pgcrypto;
create table if not exists public.greeting_sites (
 id text primary key check (id ~ '^[a-f0-9]{12}$'),
 from_name text not null,
 to_name text not null,
 title text not null,
 message text not null,
 closing text not null default '',
 photos jsonb not null default '[]'::jsonb,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null
);
alter table public.greeting_sites enable row level security;
-- No public table policies: browser clients must use the Worker API only.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('greeting-photos','greeting-photos',true,1048576,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=1048576;