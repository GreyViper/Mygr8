create table cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table people (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  profile jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table case_people (
  case_id uuid not null references cases(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  role text not null,
  primary key (case_id, person_id, role)
);

create table generated_forms (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cases(id) on delete cascade,
  form_type text not null,
  mapping_version text not null,
  generated_at timestamptz not null default now()
);

alter table cases enable row level security;
alter table people enable row level security;
alter table case_people enable row level security;
alter table generated_forms enable row level security;

create policy "Owners manage their cases" on cases
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Owners manage their people" on people
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Owners manage case_people via case ownership" on case_people
  for all
  using (exists (select 1 from cases c where c.id = case_people.case_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from cases c where c.id = case_people.case_id and c.owner_id = auth.uid()));

create policy "Owners manage generated_forms via case ownership" on generated_forms
  for all
  using (exists (select 1 from cases c where c.id = generated_forms.case_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from cases c where c.id = generated_forms.case_id and c.owner_id = auth.uid()));
