-- Database setup for the IDE. Run once in Supabase → SQL Editor on a new project.
-- Tables used by the API server (service_role key) are closed to browsers by RLS with no policies.
-- user_files and code_submissions are written by the browser, so each student gets access to their own rows only.

create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  name text not null,
  email text not null unique,
  avatar_url text,
  status text not null default 'invited',
  created_at timestamptz not null default now()
);

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  duration_mins integer,
  created_at timestamptz not null default now()
);

create table if not exists public.assessment_sessions (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  status text not null,
  started_at timestamptz,
  submitted_at timestamptz,
  score integer,
  unique (candidate_id, assessment_id)
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.assessment_sessions(id) on delete set null,
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  problem_id text,
  problem_title text,
  language text not null,
  file_name text not null,
  source_code text not null,
  status text,
  score integer,
  test_cases_passed integer,
  test_cases_total integer,
  keystrokes_count integer,
  time_spent_secs integer,
  submitted_at timestamptz not null default now()
);

create table if not exists public.user_files (
  user_id uuid not null references auth.users(id) on delete cascade,
  file_path text not null,
  file_name text not null,
  language text not null,
  code text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, file_path)
);

create table if not exists public.code_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text,
  language text,
  code text,
  stdin text,
  status text,
  stdout text,
  stderr text,
  exit_code integer,
  execution_time_ms integer,
  created_at timestamptz not null default now()
);

-- Row Level Security
alter table public.candidates enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_sessions enable row level security;
alter table public.submissions enable row level security;
alter table public.user_files enable row level security;
alter table public.code_submissions enable row level security;

drop policy if exists "own files" on public.user_files;
create policy "own files" on public.user_files
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "own runs" on public.code_submissions;
create policy "own runs" on public.code_submissions
  for insert to authenticated
  with check (user_id = auth.uid());

-- Grants (needed when "Grant API access to new tables automatically" is off)
grant all on public.candidates, public.assessments, public.assessment_sessions, public.submissions,
  public.user_files, public.code_submissions to service_role;
grant select, insert, update, delete on public.user_files to authenticated;
grant insert on public.code_submissions to authenticated;
