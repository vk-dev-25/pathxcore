-- Staff self-reported hours against a quote or a LIMS project.

create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  staff_email text not null,
  work_date date not null,
  hours numeric(4, 2) not null
    check (hours > 0 and hours <= 24),
  description text not null
    check (char_length(trim(description)) > 0),
  quote_id uuid references public.quotes (id) on delete restrict,
  lims_project_id uuid references public.lims_projects (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint time_entries_exactly_one_target check (
    (quote_id is not null and lims_project_id is null)
    or (quote_id is null and lims_project_id is not null)
  )
);

create index if not exists time_entries_user_work_date_idx
  on public.time_entries (user_id, work_date desc);

create index if not exists time_entries_work_date_idx
  on public.time_entries (work_date desc);

create index if not exists time_entries_quote_id_idx
  on public.time_entries (quote_id)
  where quote_id is not null;

create index if not exists time_entries_lims_project_id_idx
  on public.time_entries (lims_project_id)
  where lims_project_id is not null;

create index if not exists time_entries_staff_email_idx
  on public.time_entries (lower(staff_email));

alter table public.time_entries enable row level security;

-- Staff can read all entries (team visibility).
drop policy if exists time_entries_select_staff on public.time_entries;
create policy time_entries_select_staff on public.time_entries for select
  to authenticated
  using (public.is_tracker_staff());

-- Staff insert own rows only.
drop policy if exists time_entries_insert_own on public.time_entries;
create policy time_entries_insert_own on public.time_entries for insert
  to authenticated
  with check (
    public.is_tracker_staff()
    and user_id = auth.uid()
    and lower(staff_email) = public.tracker_current_email()
  );

-- Staff update own rows only.
drop policy if exists time_entries_update_own on public.time_entries;
create policy time_entries_update_own on public.time_entries for update
  to authenticated
  using (public.is_tracker_staff() and user_id = auth.uid())
  with check (
    public.is_tracker_staff()
    and user_id = auth.uid()
    and lower(staff_email) = public.tracker_current_email()
  );

-- Staff delete own rows only.
drop policy if exists time_entries_delete_own on public.time_entries;
create policy time_entries_delete_own on public.time_entries for delete
  to authenticated
  using (public.is_tracker_staff() and user_id = auth.uid());
