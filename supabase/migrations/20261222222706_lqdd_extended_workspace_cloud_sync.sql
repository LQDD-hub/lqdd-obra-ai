alter table public.lqdd_project_data
  add column if not exists workspace_data jsonb,
  add column if not exists saved_plans jsonb;
alter table public.lqdd_project_data
  add constraint lqdd_workspace_data_object check(workspace_data is null or jsonb_typeof(workspace_data)='object'),
  add constraint lqdd_saved_plans_array check(saved_plans is null or jsonb_typeof(saved_plans)='array');
comment on column public.lqdd_project_data.workspace_data is 'Saved structured project state beyond measurements, materials, budget and openings; NULL denotes data from older clients.';
comment on column public.lqdd_project_data.saved_plans is 'Saved editable plan records; NULL denotes not migrated by a client yet.';
