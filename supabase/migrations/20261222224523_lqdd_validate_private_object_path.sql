alter policy lqdd_originals_insert_owner on storage.objects with check (
 bucket_id='lqdd-project-files'
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists(select 1 from public.lqdd_project_files f
 where f.object_key=storage.objects.name and f.user_id=(select auth.uid()) and f.deleted_at is null
 and not exists(select 1 from public.lqdd_project_tombstones t where t.user_id=f.user_id and t.project_id=f.project_id))
);