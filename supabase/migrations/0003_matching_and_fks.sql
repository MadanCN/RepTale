-- Fuzzy exercise matching (aliases for gym shorthand were set as data; see BUILD_LOG)
create extension if not exists pg_trgm with schema extensions;
create index if not exists exercises_name_trgm on public.exercises using gin (lower(name) extensions.gin_trgm_ops);
create or replace function public.match_exercises(q text, p_gym uuid default null, max_results int default 5)
returns table (id uuid, name text, score real)
language sql stable security invoker set search_path = public, extensions as $$
  with cand as (
    select e.id, e.name,
      greatest(similarity(lower(e.name), lower(q)),
        coalesce((select max(similarity(a, lower(q))) from unnest(e.aliases) a), 0) + 0.05)::real as score
    from public.exercises e where (e.gym_id is null or e.gym_id = p_gym)
  )
  select id, name, score from cand where score > 0.2 order by score desc limit max_results;
$$;
grant execute on function public.match_exercises(text, uuid, int) to authenticated;

alter table public.gym_members add constraint gym_members_profile_fkey foreign key (user_id) references public.profiles(id) on delete cascade;
