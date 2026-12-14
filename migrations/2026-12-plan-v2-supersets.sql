-- Migration: superset support + exercise cues + new workout plan (Dec 2026).
-- Run once in Supabase SQL Editor (Project → SQL Editor → New query).
--
-- History is keyed by exercise name, so exercises that stay the same are
-- reused (and only their targets/rest tweaked) — their history carries on.
-- Exercises that changed (different grip, equipment or movement) are added
-- as new pool entries. Old exercises are only taken off their days, never
-- deleted, so their history and Progress charts stay intact.

begin;

-- 1. Schema --------------------------------------------------------------
alter table workout_exercises add column if not exists superset_with_next boolean not null default false;
alter table exercises add column if not exists cue text;

-- 2. Update exercises that stay (same name → history kept) ----------------
update exercises set target_sets = 4, sets_label = '4', reps_label = '4-6', rest_seconds = 150, rest_label = '2.5 min'
  where name = 'Incline Press (Smith Machine)';
update exercises set target_sets = 4, sets_label = '4', reps_label = '4-6', rest_seconds = 150, rest_label = '2.5 min',
  cue = 'Wide overhand grip'
  where name = 'Weighted Pull-Ups';
update exercises set rest_seconds = 150, rest_label = '2.5 min' where name in ('Hack Squat', 'Deadlift');
update exercises set cue = 'Plank, dead bug, side plank' where name = '10 Min Ab Circuit';
update exercises set cue = 'Close neutral grip' where name = 'Lat Pulldown';

-- 3. New exercises (skipped if one with the same name already exists) -----
insert into exercises (name, target_sets, sets_label, reps_label, rest_seconds, rest_label, cue)
select v.* from (values
  ('Seated Cable Butterfly',            3, '3', '12-15',          150, '2.5 min',   'Skip on round 4'),
  ('Chest-Supported DB Row (narrow)',   3, '3', '6-8',            120, '2 min',     'Elbows tucked, pull to hips'),
  ('Bench-Supported Single-Arm Curl',   3, '3', '8-10 each arm',   90, '60-90 sec', 'Arm in front of body'),
  ('Lying Dumbbell Tricep Extension',   3, '3', '8-10',            90, '60-90 sec', null),
  ('Flat Dumbbell Press',               3, '3', '8-12',            90, '90 sec',    null),
  ('Wide-Grip Cable Row',               3, '3', '12-15',           60, '60 sec',    'Elbows flared, pull to chest'),
  ('Standing Cable Lateral Raise',      4, '4', '12-15',           60, '45-60 sec', null),
  ('Standing Cable Curl Behind Body',   3, '3', '10-12 each arm',  60, '60 sec',    null)
) as v(name, target_sets, sets_label, reps_label, rest_seconds, rest_label, cue)
where not exists (select 1 from exercises e where e.name = v.name);

-- 4. Rebuild the four days (assignments only — exercises and history untouched)
delete from workout_exercises where day in ('Upper A', 'Lower A', 'Upper B', 'Lower B');

insert into workout_exercises (day, exercise_id, order_index, superset_with_next)
select p.day, e.id, p.ord, p.ss
from (values
  ('Upper A', 1, 'Incline Press (Smith Machine)',    false),
  ('Upper A', 2, 'Weighted Pull-Ups',                true),
  ('Upper A', 3, 'Seated Cable Butterfly',           false),
  ('Upper A', 4, 'Overhead Press',                   false),
  ('Upper A', 5, 'Chest-Supported DB Row (narrow)',  false),
  ('Upper A', 6, 'Bench-Supported Single-Arm Curl',  true),
  ('Upper A', 7, 'Lying Dumbbell Tricep Extension',  false),

  ('Lower A', 1, 'Hack Squat',                       false),
  ('Lower A', 2, 'Deadlift',                         false),
  ('Lower A', 3, 'Seated Leg Curl',                  false),
  ('Lower A', 4, 'Calf Raises',                      false),
  ('Lower A', 5, '10 Min Ab Circuit',                false),

  ('Upper B', 1, 'Flat Dumbbell Press',              false),
  ('Upper B', 2, 'Lat Pulldown',                     false),
  ('Upper B', 3, 'Arnold Press',                     false),
  ('Upper B', 4, 'Wide-Grip Cable Row',              false),
  ('Upper B', 5, 'Standing Cable Lateral Raise',     false),
  ('Upper B', 6, 'Standing Cable Curl Behind Body',  false),
  ('Upper B', 7, 'Overhead Cable Extension',         false),

  ('Lower B', 1, 'Bulgarian Split Squat',            false),
  ('Lower B', 2, 'Leg Press',                        false),
  ('Lower B', 3, 'Romanian Deadlift',                false),
  ('Lower B', 4, 'Hip Thrust Machine',               false),
  ('Lower B', 5, 'Cable Crunch',                     false)
) as p(day, ord, name, ss)
join exercises e on e.name = p.name;

-- Safety net: every planned exercise must have matched exactly one pool row.
do $$
begin
  if (select count(*) from workout_exercises where day in ('Upper A', 'Lower A', 'Upper B', 'Lower B')) <> 24 then
    raise exception 'Expected 24 day assignments — an exercise name did not match. Rolled back.';
  end if;
end $$;

commit;

-- PostgREST caches the schema; make it see the new columns right away.
notify pgrst, 'reload schema';
