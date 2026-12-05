-- ============================================================================
-- Examind · tables for tests, attempts and typing recordings
-- ============================================================================
--
-- Run once: Supabase dashboard → SQL Editor → paste this file → Run.
-- Safe to run again (it only creates what is missing).
-- Then set STORAGE=supabase in server/.env and restart the server.
--
-- Each row keeps the whole object as JSON in `data`, exactly as the server uses
-- it, plus a few plain columns for looking things up in the dashboard.
--
-- SECURITY: row level security is ON and there are NO policies. That means the
-- browser (anon key, signed-in students) can read or write NOTHING here. Only the
-- server, with the service role key, can. Students must never see correct
-- answers, solutions or hidden test cases, which are stored in exam_tests.

-- Tests written by companies and admins (questions, answers, solutions, test cases).
create table if not exists public.exam_tests (
  id          text primary key,
  owner_email text,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

-- One row per student per test: their answers, marks and activity log.
create table if not exists public.exam_attempts (
  id            text primary key,
  test_id       text not null,
  owner_email   text,
  student_email text,
  data          jsonb not null,
  updated_at    timestamptz not null default now()
);
create index if not exists exam_attempts_test_id on public.exam_attempts (test_id);

-- Typing recordings behind the admin's heatmaps (editor submissions and test answers).
create table if not exists public.coding_activity (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.exam_tests      enable row level security;
alter table public.exam_attempts   enable row level security;
alter table public.coding_activity enable row level security;
