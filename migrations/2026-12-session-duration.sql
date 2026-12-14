-- Migration: store how long each workout took.
-- Run once in Supabase SQL Editor (Project → SQL Editor → New query).
-- Existing sessions keep a null duration (shown as nothing in History).

alter table sessions add column if not exists duration_seconds int;

-- PostgREST caches the schema; make it see the new column right away.
notify pgrst, 'reload schema';
