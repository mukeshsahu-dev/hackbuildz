create table if not exists public.greeting_sites (
  id text primary key check (id ~ '^[a-f0-9]{12}$'),
  from_name text not null check (char_length(from_name) between 1 and 40),
  to_name text not null check (char_length(to_name) between 1 and 40),
  title text not null default 'A little surprise' check (char_length(title) <= 70),
  message text not null check (char_length(message) between 1 and 1200),
  closing text not null default '' check (char_length(closing) <= 100),
  photos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists greeting_sites_expires_at_idx on public.greeting_sites (expires_at);
alter table public.greeting_sites enable row level security;
revoke all on table public.greeting_sites from anon, authenticated;
grant all on table public.greeting_sites to service_role;

create table if not exists public.greeting_site_rate_limits (
  fingerprint text primary key,
  window_started_at timestamptz not null default now(),
  created_count integer not null default 0
);
alter table public.greeting_site_rate_limits enable row level security;
revoke all on table public.greeting_site_rate_limits from anon, authenticated;
grant all on table public.greeting_site_rate_limits to service_role;

create or replace function public.check_greeting_site_limit(p_fingerprint text)
returns boolean language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare n integer;
begin
  insert into public.greeting_site_rate_limits (fingerprint, window_started_at, created_count)
  values (p_fingerprint, now(), 1)
  on conflict (fingerprint) do update
    set created_count = case
      when public.greeting_site_rate_limits.window_started_at < now() - interval '24 hours' then 1
      else public.greeting_site_rate_limits.created_count + 1 end,
    window_started_at = case
      when public.greeting_site_rate_limits.window_started_at < now() - interval '24 hours' then now()
      else public.greeting_site_rate_limits.window_started_at end
  returning created_count into n;
  return n <= 3;
end;
$$;
revoke all on function public.check_greeting_site_limit(text) from public, anon, authenticated;
grant execute on function public.check_greeting_site_limit(text) to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('greeting-photos','greeting-photos',true,1048576,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=1048576,allowed_mime_types=excluded.allowed_mime_types;