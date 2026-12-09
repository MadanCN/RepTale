alter table public.plan_assignments add constraint plan_assignments_member_profile_fkey foreign key (member_id) references public.profiles(id) on delete cascade;
alter table public.memberships add constraint memberships_member_profile_fkey foreign key (member_id) references public.profiles(id) on delete cascade;
alter table public.attendance add constraint attendance_member_profile_fkey foreign key (member_id) references public.profiles(id) on delete cascade;
alter table public.workout_sessions add constraint workout_sessions_member_profile_fkey foreign key (member_id) references public.profiles(id) on delete cascade;
alter table public.measurements add constraint measurements_member_profile_fkey foreign key (member_id) references public.profiles(id) on delete cascade;
