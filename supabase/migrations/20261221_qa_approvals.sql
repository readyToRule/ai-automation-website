alter table public.qa_projects add column if not exists approval_receipt text;
grant update (approval_receipt) on public.qa_projects to authenticated;
drop policy if exists qa_projects_update_receipt on public.qa_projects;
create policy qa_projects_update_receipt on public.qa_projects for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
