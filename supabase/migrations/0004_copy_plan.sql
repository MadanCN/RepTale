create or replace function public.copy_plan(p_plan uuid, p_name text default null, p_template boolean default false)
returns uuid language plpgsql security invoker set search_path = public as $$
declare new_plan uuid; d record; new_day uuid;
begin
  insert into plans (gym_id, name, goal, warmup, cooldown, notes, is_template, created_by)
  select gym_id, coalesce(p_name, name), goal, warmup, cooldown, notes, p_template, auth.uid() from plans where id = p_plan
  returning id into new_plan;
  if new_plan is null then raise exception 'Plan not found'; end if;
  for d in select * from plan_days where plan_id = p_plan order by position loop
    insert into plan_days (gym_id, plan_id, position, title, notes) values (d.gym_id, new_plan, d.position, d.title, d.notes) returning id into new_day;
    insert into plan_exercises (gym_id, plan_day_id, exercise_id, position, sets, reps, duration_seconds, rest_seconds, superset_group, section, notes)
    select gym_id, new_day, exercise_id, position, sets, reps, duration_seconds, rest_seconds, superset_group, section, notes from plan_exercises where plan_day_id = d.id;
  end loop;
  return new_plan;
end $$;
grant execute on function public.copy_plan(uuid, text, boolean) to authenticated;
