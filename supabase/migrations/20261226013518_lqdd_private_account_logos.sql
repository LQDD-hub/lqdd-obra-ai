create table public.lqdd_user_logos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  photo_url text not null check (char_length(photo_url) <= 120000 and (photo_url = '' or photo_url ~ '^https://[^[:space:]]+$' or photo_url ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')),
  updated_at timestamptz not null default now()
);
alter table public.lqdd_user_logos enable row level security;
revoke all on public.lqdd_user_logos from public, anon, authenticated;
grant select,insert,update on public.lqdd_user_logos to authenticated;
create policy lqdd_logo_read_own on public.lqdd_user_logos for select to authenticated using ((select auth.uid())=user_id);
create policy lqdd_logo_insert_own on public.lqdd_user_logos for insert to authenticated with check ((select auth.uid())=user_id);
create policy lqdd_logo_update_own on public.lqdd_user_logos for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
