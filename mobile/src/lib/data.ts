import { supabase } from "./supabase";

export type PlanExercise = {
  id: string; position: number; sets: number | null; reps: string | null; duration_seconds: number | null; rest_seconds: number | null;
  superset_group: number | null; section: string | null; notes: string | null;
  exercise: { id: string; name: string; image_paths: string[]; primary_muscles: string[]; secondary_muscles: string[]; is_timed: boolean; equipment: string | null };
};
export type PlanDay = { id: string; position: number; title: string; plan_exercises: PlanExercise[] };
export type Plan = { id: string; name: string; goal: string | null; warmup: string | null; cooldown: string | null; notes: string | null; plan_days: PlanDay[] };
export type Assignment = { id: string; starts_on: string; ends_on: string | null; plan: Plan };

const PLAN_SELECT =
  "id, name, goal, warmup, cooldown, notes, plan_days(id, position, title, plan_exercises(id, position, sets, reps, duration_seconds, rest_seconds, superset_group, section, notes, exercise:exercises(id, name, image_paths, primary_muscles, secondary_muscles, is_timed, equipment)))";

export async function getAssignment(memberId: string): Promise<Assignment | null> {
  const { data } = await supabase
    .from("plan_assignments")
    .select(`id, starts_on, ends_on, plan:plans(${PLAN_SELECT})`)
    .eq("member_id", memberId).eq("active", true)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  const a = data as unknown as Assignment;
  if (!a.plan) return null;
  a.plan.plan_days.sort((x, y) => x.position - y.position);
  a.plan.plan_days.forEach((d) => d.plan_exercises.sort((x, y) => x.position - y.position));
  return a;
}

export async function getDay(dayId: string): Promise<PlanDay | null> {
  const { data } = await supabase.from("plan_days").select("id, position, title, plan_exercises(id, position, sets, reps, duration_seconds, rest_seconds, superset_group, section, notes, exercise:exercises(id, name, image_paths, primary_muscles, secondary_muscles, is_timed, equipment))").eq("id", dayId).maybeSingle();
  if (!data) return null;
  const d = data as unknown as PlanDay;
  d.plan_exercises.sort((x, y) => x.position - y.position);
  return d;
}

export type SessionRow = { id: string; title: string | null; started_at: string; ended_at: string | null; plan_day_id: string | null };
export async function recentSessions(memberId: string, limit = 60) {
  const { data } = await supabase.from("workout_sessions").select("id, title, started_at, ended_at, plan_day_id").eq("member_id", memberId).order("started_at", { ascending: false }).limit(limit);
  return (data ?? []) as SessionRow[];
}

/** Next day in the rotation: the day after the one trained most recently. */
export function nextDay(plan: Plan, sessions: SessionRow[]) {
  const days = plan.plan_days;
  if (!days.length) return null;
  const last = sessions.find((s) => s.plan_day_id && days.some((d) => d.id === s.plan_day_id));
  if (!last) return days[0];
  const i = days.findIndex((d) => d.id === last.plan_day_id);
  const trainedToday = last.started_at.slice(0, 10) === new Date().toISOString().slice(0, 10);
  return trainedToday ? days[i] : days[(i + 1) % days.length];
}

export type SetRow = { exercise_id: string; set_number: number; set_type: string; weight_kg: number | null; reps: number | null; duration_seconds: number | null; logged_at: string; session_id: string };

/** Last logged sets for each exercise (from the most recent session that had it). */
export async function previousSets(memberId: string, exerciseIds: string[]) {
  if (!exerciseIds.length) return new Map<string, SetRow[]>();
  const { data } = await supabase.from("session_sets").select("exercise_id, set_number, set_type, weight_kg, reps, duration_seconds, logged_at, session_id").eq("member_id", memberId).in("exercise_id", exerciseIds).order("logged_at", { ascending: false }).limit(600);
  const out = new Map<string, SetRow[]>();
  const sessionFor = new Map<string, string>();
  for (const s of (data ?? []) as SetRow[]) {
    if (!sessionFor.has(s.exercise_id)) sessionFor.set(s.exercise_id, s.session_id);
    if (sessionFor.get(s.exercise_id) !== s.session_id) continue;
    out.set(s.exercise_id, [...(out.get(s.exercise_id) ?? []), s]);
  }
  out.forEach((v) => v.sort((a, b) => a.set_number - b.set_number));
  return out;
}

export const e1rm = (w: number, r: number) => w * (1 + r / 30);

export async function bestLifts(memberId: string) {
  const { data } = await supabase.from("session_sets").select("exercise_id, weight_kg, reps, set_type, logged_at, exercise:exercises(name)").eq("member_id", memberId).not("weight_kg", "is", null).neq("set_type", "warmup").limit(5000);
  const best = new Map<string, { name: string; weight: number; reps: number; date: string; score: number }>();
  for (const s of (data ?? []) as unknown as { exercise_id: string; weight_kg: number; reps: number | null; logged_at: string; exercise: { name: string } }[]) {
    const score = e1rm(s.weight_kg, s.reps ?? 1);
    const cur = best.get(s.exercise_id);
    if (!cur || score > cur.score) best.set(s.exercise_id, { name: s.exercise.name, weight: s.weight_kg, reps: s.reps ?? 1, date: s.logged_at, score });
  }
  return [...best.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.score - a.score);
}

/** Weeks in a row (including this one) with at least `target` workouts. */
export function weekStreak(sessions: SessionRow[], target = 3) {
  const weekKey = (d: Date) => {
    const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = (x.getUTCDay() + 6) % 7;
    x.setUTCDate(x.getUTCDate() - day);
    return x.toISOString().slice(0, 10);
  };
  const counts = new Map<string, number>();
  sessions.forEach((s) => counts.set(weekKey(new Date(s.started_at)), (counts.get(weekKey(new Date(s.started_at))) ?? 0) + 1));
  const now = new Date();
  let streak = 0;
  const cursor = new Date(now);
  // This week counts if the target is already met; otherwise start from last week.
  if ((counts.get(weekKey(cursor)) ?? 0) >= target) streak++;
  cursor.setDate(cursor.getDate() - 7);
  while ((counts.get(weekKey(cursor)) ?? 0) >= target) { streak++; cursor.setDate(cursor.getDate() - 7); }
  return { streak, thisWeek: counts.get(weekKey(now)) ?? 0 };
}

export function fmtDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
export const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
