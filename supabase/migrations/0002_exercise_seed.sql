-- Seed global exercise library from free-exercise-db (Unlicense) via the http extension.
create extension if not exists http with schema extensions;
with src as (
  select (extensions.http_get('https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json')).content::jsonb as j
), rows as (select jsonb_array_elements(j) e from src)
insert into public.exercises (source_id, name, category, equipment, level, primary_muscles, secondary_muscles, instructions, image_paths, is_timed)
select e->>'id', e->>'name', e->>'category', e->>'equipment', e->>'level',
  coalesce(array(select jsonb_array_elements_text(e->'primaryMuscles')),'{}'),
  coalesce(array(select jsonb_array_elements_text(e->'secondaryMuscles')),'{}'),
  coalesce(array(select jsonb_array_elements_text(e->'instructions')),'{}'),
  coalesce(array(select 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/' || x from jsonb_array_elements_text(e->'images') x),'{}'),
  false
from rows
on conflict (source_id) do nothing;
-- Gym shorthand aliases (D/B, B/B, pec dec...) were applied as a data update; see 0003.
