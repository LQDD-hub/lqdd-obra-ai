alter table public.lqdd_project_data add column if not exists draft_state jsonb;
alter table public.lqdd_project_data add constraint lqdd_draft_state_object check (draft_state is null or jsonb_typeof(draft_state)='object');

create table public.lqdd_project_files (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  project_id text not null references public.lqdd_projects(id) on delete cascade check (project_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 255),
  mime_type text not null check (mime_type in ('application/pdf','image/png','image/jpeg')),
  size_bytes integer not null check (size_bytes between 1 and 20971520),
  created_at timestamptz not null default now(),
  ready boolean not null default false,
  deleted_at timestamptz,
  object_key text generated always as (user_id::text || '/' || project_id || '/' || id) stored
);
alter table public.lqdd_project_files enable row level security;
create index lqdd_project_files_owner_project_idx on public.lqdd_project_files(user_id,project_id,id);
create index lqdd_project_files_project_idx on public.lqdd_project_files(project_id);
revoke all on public.lqdd_project_files from anon, public;
grant select,insert,update on public.lqdd_project_files to authenticated;
create policy lqdd_file_read_own on public.lqdd_project_files for select to authenticated using ((select auth.uid())=user_id and exists(select 1 from public.lqdd_projects p where p.id=project_id and p.user_id=(select auth.uid())));
create policy lqdd_file_insert_own on public.lqdd_project_files for insert to authenticated with check ((select auth.uid())=user_id and exists(select 1 from public.lqdd_projects p where p.id=project_id and p.user_id=(select auth.uid())) and not exists(select 1 from public.lqdd_project_tombstones t where t.user_id=(select auth.uid()) and t.project_id=lqdd_project_files.project_id));
create policy lqdd_file_update_own on public.lqdd_project_files for update to authenticated using ((select auth.uid())=user_id and exists(select 1 from public.lqdd_projects p where p.id=project_id and p.user_id=(select auth.uid()))) with check ((select auth.uid())=user_id and exists(select 1 from public.lqdd_projects p where p.id=project_id and p.user_id=(select auth.uid())));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lqdd-project-files','lqdd-project-files',false,20971520,array['application/pdf','image/png','image/jpeg'])
on conflict (id) do nothing;
create policy lqdd_originals_read_owner on storage.objects for select to authenticated using (bucket_id='lqdd-project-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy lqdd_originals_insert_owner on storage.objects for insert to authenticated with check (bucket_id='lqdd-project-files' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.lqdd_project_files f where f.object_key=name and f.user_id=(select auth.uid()) and f.deleted_at is null and not exists(select 1 from public.lqdd_project_tombstones t where t.user_id=f.user_id and t.project_id=f.project_id)));
create policy lqdd_originals_delete_owner on storage.objects for delete to authenticated using (bucket_id='lqdd-project-files' and (storage.foldername(name))[1]=(select auth.uid())::text);

create table public.lqdd_project_versions (
 id uuid primary key default gen_random_uuid(),
 project_id text not null references public.lqdd_projects(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 captured_at timestamptz not null default clock_timestamp(),
 snapshot jsonb not null check (jsonb_typeof(snapshot)='object' and pg_column_size(snapshot)<=4194304)
);
alter table public.lqdd_project_versions enable row level security;
create index lqdd_project_versions_owner_project_idx on public.lqdd_project_versions(user_id,project_id,captured_at desc);
create index lqdd_project_versions_project_idx on public.lqdd_project_versions(project_id);
revoke all on public.lqdd_project_versions from anon, public;
grant select,insert,delete on public.lqdd_project_versions to authenticated;
create policy lqdd_versions_read_own on public.lqdd_project_versions for select to authenticated using ((select auth.uid())=user_id and exists(select 1 from public.lqdd_projects p where p.id=project_id and p.user_id=(select auth.uid())));
create policy lqdd_versions_insert_own on public.lqdd_project_versions for insert to authenticated with check ((select auth.uid())=user_id and exists(select 1 from public.lqdd_projects p where p.id=project_id and p.user_id=(select auth.uid())));
create policy lqdd_versions_delete_own on public.lqdd_project_versions for delete to authenticated using ((select auth.uid())=user_id and exists(select 1 from public.lqdd_projects p where p.id=project_id and p.user_id=(select auth.uid())));
create function public.lqdd_capture_previous_version() returns trigger language plpgsql security invoker set search_path='' as $$
declare previous jsonb;
begin
 if (old.measurements,old.materials,old.budget,old.openings,old.workspace_data,old.saved_plans) is not distinct from (new.measurements,new.materials,new.budget,new.openings,new.workspace_data,new.saved_plans) then return new; end if;
 previous := jsonb_build_object('measurements',old.measurements,'materials',old.materials,'budget',old.budget,'openings',old.openings,'workspace_data',coalesce(old.workspace_data,'{}'::jsonb),'saved_plans',coalesce(old.saved_plans,'[]'::jsonb),'draft_state',coalesce(old.draft_state,'{}'::jsonb));
 if pg_column_size(previous)<=4194304 then
  insert into public.lqdd_project_versions(project_id,user_id,snapshot) values(old.project_id,old.user_id,previous);
  delete from public.lqdd_project_versions v where v.project_id=old.project_id and v.user_id=old.user_id and v.id in (select v2.id from public.lqdd_project_versions v2 where v2.project_id=old.project_id and v2.user_id=old.user_id order by v2.captured_at desc,v2.id desc offset 5);
 end if;
 return new;
end $$;
revoke all on function public.lqdd_capture_previous_version() from public, anon, authenticated;
create trigger lqdd_project_history_capture after update on public.lqdd_project_data for each row execute function public.lqdd_capture_previous_version();
