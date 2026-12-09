-- Reptale MVP core schema
-- Multi-tenant: every gym-owned row carries gym_id; RLS restricts access to members of that gym.

create extension if not exists pgcrypto;

-- ---------- Enums ----------
create type public.gym_role as enum ('owner', 'trainer', 'member');
create type public.gym_status as enum ('active', 'suspended');
create type public.membership_status as enum ('active', 'expired', 'cancelled');
create type public.set_type as enum ('warmup', 'normal', 'failure', 'drop');
create type public.import_kind as enum ('plan', 'measurement');
create type public.import_status as enum ('processing', 'draft', 'confirmed', 'failed');

-- ---------- Platform ----------
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.gyms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text,
  timezone text not null default 'Asia/Kolkata',
  status public.gym_status not null default 'active',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  gender text check (gender in ('male', 'female', 'other')),
  date_of_birth date,
  avatar_path text,
  created_at timestamptz not null default now()
);

create table public.gym_members (
  gym_id uuid not null references public.gyms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.gym_role not null,
  trainer_id uuid references auth.users(id) on delete set null, -- assigned trainer for members
  active boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (gym_id, user_id)
);
create index on public.gym_members (user_id);

-- ---------- Helper functions (security definer to avoid RLS recursion) ----------
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

create or replace function public.has_gym_role(p_gym uuid, p_roles public.gym_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.gym_members
    where gym_id = p_gym and user_id = auth.uid() and active and role = any(p_roles)
  );
$$;

create or replace function public.is_gym_staff(p_gym uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_gym_role(p_gym, array['owner','trainer']::public.gym_role[]);
$$;

create or replace function public.is_gym_member(p_gym uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_gym_role(p_gym, array['owner','trainer','member']::public.gym_role[]);
$$;

-- ---------- Memberships (packages) ----------
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  package_name text not null,
  starts_on date not null,
  ends_on date not null,
  fee_amount numeric(10,2),
  currency text not null default 'INR',
  status public.membership_status not null default 'active',
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index on public.memberships (gym_id, ends_on);

-- ---------- Exercise library ----------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid references public.gyms(id) on delete cascade, -- null = global library
  source_id text unique,            -- id from free-exercise-db for global rows
  name text not null,
  aliases text[] not null default '{}', -- gym shorthand, e.g. 'D/B fly'
  category text,
  equipment text,
  level text,
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  instructions text[] not null default '{}',
  image_paths text[] not null default '{}',
  is_timed boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.exercises (gym_id);
create index on public.exercises using gin (to_tsvector('simple', name));

-- ---------- Plans & templates ----------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  name text not null,
  goal text,
  warmup text,
  cooldown text,
  notes text,
  is_template boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.plans (gym_id);

create table public.plan_days (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete cascade,
  position int not null,
  title text not null,          -- e.g. 'Chest', 'Back', 'Yoga (Saturday)'
  notes text,
  unique (plan_id, position)
);

create table public.plan_exercises (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  plan_day_id uuid not null references public.plan_days(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  position int not null,
  sets int,
  reps text,                    -- '10', '8-12', '50 reps total'
  duration_seconds int,         -- for timed items like plank
  rest_seconds int default 90,
  superset_group int,           -- same number = performed as superset/circuit
  section text,                 -- 'main', 'abs', 'cardio'
  notes text
);
create index on public.plan_exercises (plan_day_id);

create table public.plan_assignments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  assigned_by uuid references auth.users(id) on delete set null,
  starts_on date not null default current_date,
  ends_on date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.plan_assignments (member_id, active);

-- ---------- Workout logging ----------
create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  plan_day_id uuid references public.plan_days(id) on delete set null,
  title text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  notes text
);
create index on public.workout_sessions (member_id, started_at desc);

create table public.session_sets (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  exercise_position int not null,
  set_number int not null,
  set_type public.set_type not null default 'normal',
  weight_kg numeric(6,2),
  reps int,
  duration_seconds int,
  superset_group int,
  completed boolean not null default true,
  logged_at timestamptz not null default now()
);
create index on public.session_sets (member_id, exercise_id, logged_at desc);

-- ---------- Body measurements & composition ----------
create table public.measurements (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  measured_on date not null default current_date,
  recorded_by uuid references auth.users(id) on delete set null,
  -- body measurement sheet (cm unless noted; sheets often use inches, stored with unit)
  length_unit text not null default 'in' check (length_unit in ('in','cm')),
  height_cm numeric(5,1),
  weight_kg numeric(5,1),
  chest_expanded numeric(5,1),
  chest_normal numeric(5,1),
  shoulder numeric(5,1),
  neck numeric(5,1),
  arm_normal numeric(5,1),
  arm_flexed numeric(5,1),
  forearm numeric(5,1),
  wrist numeric(5,1),
  abdomen_upper numeric(5,1),
  abdomen_lower numeric(5,1),
  waist numeric(5,1),
  hip numeric(5,1),
  thigh numeric(5,1),
  calf numeric(5,1),
  ankle numeric(5,1),
  -- body composition sheet (percentages unless noted)
  body_fat_pct numeric(4,1),
  visceral_fat numeric(4,1),
  resting_metabolism_kcal int,
  bmi numeric(4,1),
  body_age int,
  subcutaneous_fat_whole numeric(4,1),
  subcutaneous_fat_trunk numeric(4,1),
  subcutaneous_fat_arms numeric(4,1),
  subcutaneous_fat_legs numeric(4,1),
  muscle_whole numeric(4,1),
  muscle_trunk numeric(4,1),
  muscle_arms numeric(4,1),
  muscle_legs numeric(4,1),
  notes text,
  created_at timestamptz not null default now()
);
create index on public.measurements (member_id, measured_on desc);

-- ---------- Attendance ----------
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  attended_on date not null default current_date,
  checked_in_at timestamptz not null default now(),
  unique (gym_id, member_id, attended_on)
);

-- ---------- AI photo imports ----------
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  for_member_id uuid references auth.users(id) on delete set null,
  kind public.import_kind not null,
  image_paths text[] not null,
  status public.import_status not null default 'processing',
  extracted jsonb,                 -- the model's structured reading
  result_id uuid,                  -- plan or measurement created on confirm
  error text,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

-- ---------- Row-level security ----------
alter table public.platform_admins enable row level security;
alter table public.gyms enable row level security;
alter table public.profiles enable row level security;
alter table public.gym_members enable row level security;
alter table public.memberships enable row level security;
alter table public.exercises enable row level security;
alter table public.plans enable row level security;
alter table public.plan_days enable row level security;
alter table public.plan_exercises enable row level security;
alter table public.plan_assignments enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.session_sets enable row level security;
alter table public.measurements enable row level security;
alter table public.attendance enable row level security;
alter table public.imports enable row level security;

-- platform admins
create policy "admins read admins" on public.platform_admins for select using (public.is_platform_admin());

-- gyms
create policy "members read their gym" on public.gyms for select
  using (public.is_gym_member(id) or public.is_platform_admin());
create policy "admins manage gyms" on public.gyms for all
  using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy "owners update their gym" on public.gyms for update
  using (public.has_gym_role(id, array['owner']::public.gym_role[]))
  with check (public.has_gym_role(id, array['owner']::public.gym_role[]));

-- profiles: self, staff of any shared gym, platform admins
create policy "read own or shared-gym profiles" on public.profiles for select using (
  id = auth.uid() or public.is_platform_admin() or exists (
    select 1 from public.gym_members gm where gm.user_id = profiles.id and public.is_gym_staff(gm.gym_id)
  )
);
create policy "insert own profile" on public.profiles for insert with check (id = auth.uid());
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "staff update member profiles" on public.profiles for update using (
  exists (select 1 from public.gym_members gm where gm.user_id = profiles.id and public.is_gym_staff(gm.gym_id))
);

-- gym_members: see yourself; staff see the roster; owners manage; trainers may add/edit members only
create policy "read own rows or roster as staff" on public.gym_members for select
  using (user_id = auth.uid() or public.is_gym_staff(gym_id) or public.is_platform_admin());
create policy "owners manage roster" on public.gym_members for all
  using (public.has_gym_role(gym_id, array['owner']::public.gym_role[]) or public.is_platform_admin())
  with check (public.has_gym_role(gym_id, array['owner']::public.gym_role[]) or public.is_platform_admin());
create policy "trainers add members" on public.gym_members for insert
  with check (role = 'member' and public.has_gym_role(gym_id, array['trainer']::public.gym_role[]));
create policy "trainers edit members" on public.gym_members for update
  using (role = 'member' and public.has_gym_role(gym_id, array['trainer']::public.gym_role[]))
  with check (role = 'member' and public.has_gym_role(gym_id, array['trainer']::public.gym_role[]));

-- memberships: member reads own; staff manage
create policy "read own or staff" on public.memberships for select
  using (member_id = auth.uid() or public.is_gym_staff(gym_id));
create policy "staff manage memberships" on public.memberships for all
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));

-- exercises: global readable by any signed-in user; gym customs by gym members; staff create customs
create policy "read global or gym exercises" on public.exercises for select
  using ((gym_id is null and auth.uid() is not null) or (gym_id is not null and public.is_gym_member(gym_id)));
create policy "staff manage custom exercises" on public.exercises for all
  using (gym_id is not null and public.is_gym_staff(gym_id))
  with check (gym_id is not null and public.is_gym_staff(gym_id));

-- plans / days / exercises: staff manage; members read plans assigned to them
create or replace function public.plan_assigned_to_me(p_plan uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.plan_assignments where plan_id = p_plan and member_id = auth.uid());
$$;

create policy "staff manage plans" on public.plans for all
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
create policy "members read assigned plans" on public.plans for select
  using (public.plan_assigned_to_me(id));

create policy "staff manage plan days" on public.plan_days for all
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
create policy "members read assigned plan days" on public.plan_days for select
  using (public.plan_assigned_to_me(plan_id));

create policy "staff manage plan exercises" on public.plan_exercises for all
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));
create policy "members read assigned plan exercises" on public.plan_exercises for select
  using (exists (select 1 from public.plan_days d where d.id = plan_day_id and public.plan_assigned_to_me(d.plan_id)));

create policy "read own or staff assignments" on public.plan_assignments for select
  using (member_id = auth.uid() or public.is_gym_staff(gym_id));
create policy "staff manage assignments" on public.plan_assignments for all
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));

-- workout logs: members own theirs; staff read
create policy "members manage own sessions" on public.workout_sessions for all
  using (member_id = auth.uid() and public.is_gym_member(gym_id))
  with check (member_id = auth.uid() and public.is_gym_member(gym_id));
create policy "staff read sessions" on public.workout_sessions for select using (public.is_gym_staff(gym_id));

create policy "members manage own sets" on public.session_sets for all
  using (member_id = auth.uid() and public.is_gym_member(gym_id))
  with check (member_id = auth.uid() and public.is_gym_member(gym_id));
create policy "staff read sets" on public.session_sets for select using (public.is_gym_staff(gym_id));

-- measurements: members read own and may add own; staff manage
create policy "read own or staff measurements" on public.measurements for select
  using (member_id = auth.uid() or public.is_gym_staff(gym_id));
create policy "members add own measurements" on public.measurements for insert
  with check (member_id = auth.uid() and public.is_gym_member(gym_id));
create policy "staff manage measurements" on public.measurements for all
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));

-- attendance: members check themselves in; staff manage
create policy "read own or staff attendance" on public.attendance for select
  using (member_id = auth.uid() or public.is_gym_staff(gym_id));
create policy "members check in" on public.attendance for insert
  with check (member_id = auth.uid() and public.is_gym_member(gym_id));
create policy "staff manage attendance" on public.attendance for all
  using (public.is_gym_staff(gym_id)) with check (public.is_gym_staff(gym_id));

-- imports: uploader and staff
create policy "uploader or staff read imports" on public.imports for select
  using (uploaded_by = auth.uid() or public.is_gym_staff(gym_id));
create policy "gym members create imports" on public.imports for insert
  with check (uploaded_by = auth.uid() and public.is_gym_member(gym_id));
create policy "uploader or staff update imports" on public.imports for update
  using (uploaded_by = auth.uid() or public.is_gym_staff(gym_id))
  with check (uploaded_by = auth.uid() or public.is_gym_staff(gym_id));

-- ---------- Profile auto-create on signup ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.phone)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
