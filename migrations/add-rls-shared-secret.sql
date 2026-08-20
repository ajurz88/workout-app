-- Migration: enable RLS + shared-secret policy on an EXISTING database.
-- Run once in Supabase SQL Editor (Project → SQL Editor → New query).
--
-- Confirmed working syntax (verified via a debug RPC call against this
-- project): PostgREST exposes all incoming headers as one JSON blob under
-- the request.headers GUC; request.header.x-app-secret (per-header GUC)
-- returned null on this project's PostgREST version, so don't use that form.

alter table exercises enable row level security;
alter table workout_exercises enable row level security;
alter table sessions enable row level security;
alter table session_sets enable row level security;
alter table session_notes enable row level security;
alter table body_measurements enable row level security;

drop policy if exists "app access" on exercises;
drop policy if exists "app access" on workout_exercises;
drop policy if exists "app access" on sessions;
drop policy if exists "app access" on session_sets;
drop policy if exists "app access" on session_notes;
drop policy if exists "app access" on body_measurements;

create policy "app access" on exercises for all
  using (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5')
  with check (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5');

create policy "app access" on workout_exercises for all
  using (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5')
  with check (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5');

create policy "app access" on sessions for all
  using (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5')
  with check (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5');

create policy "app access" on session_sets for all
  using (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5')
  with check (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5');

create policy "app access" on session_notes for all
  using (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5')
  with check (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5');

create policy "app access" on body_measurements for all
  using (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5')
  with check (current_setting('request.headers', true)::json->>'x-app-secret' = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5');
