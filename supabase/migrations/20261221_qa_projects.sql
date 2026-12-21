create table if not exists public.qa_projects (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check (char_length(name) between 1 and 100),
 url text not null check (char_length(url) between 9 and 2048 and url like 'https://%'),
 environment text not null check (environment in ('QA','UAT','DEV')),
 created_at timestamptz not null default now(),
 unique(owner_id,url)
);
alter table public.qa_projects enable row level security;
revoke all on public.qa_projects from anon, authenticated;
grant select, insert, delete on public.qa_projects to authenticated;
create policy qa_projects_select on public.qa_projects for select to authenticated using (owner_id = auth.uid());
create policy qa_projects_insert on public.qa_projects for insert to authenticated with check (owner_id = auth.uid());
create policy qa_projects_delete on public.qa_projects for delete to authenticated using (owner_id = auth.uid());
