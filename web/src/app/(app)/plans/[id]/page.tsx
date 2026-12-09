import Link from "next/link";
import { notFound } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { PlanEditor, type EditorPlan } from "@/components/PlanEditor";

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireGym();
  const supabase = await createClient();
  const { data: plan } = await supabase
    .from("plans")
    .select("id, name, goal, warmup, cooldown, notes, is_template, plan_days(id, position, title, notes, plan_exercises(id, position, sets, reps, duration_seconds, rest_seconds, superset_group, section, notes, exercise:exercises(id, name, image_paths)))")
    .eq("id", id).eq("gym_id", ctx.gym.id).maybeSingle();
  if (!plan) notFound();
  type PE = { id: string; position: number; sets: number | null; reps: string | null; duration_seconds: number | null; rest_seconds: number | null; superset_group: number | null; section: string | null; notes: string | null; exercise: { id: string; name: string; image_paths: string[] } | null };
  type PD = { id: string; position: number; title: string; notes: string | null; plan_exercises: PE[] };
  const initial: EditorPlan = {
    id: plan.id, name: plan.name, goal: plan.goal ?? "", warmup: plan.warmup ?? "", cooldown: plan.cooldown ?? "", notes: plan.notes ?? "", is_template: plan.is_template,
    days: ((plan.plan_days ?? []) as unknown as PD[]).sort((a, b) => a.position - b.position).map((d) => ({
      key: d.id, title: d.title, notes: d.notes ?? "",
      exercises: d.plan_exercises.sort((a, b) => a.position - b.position).map((e) => ({
        key: e.id, exercise_id: e.exercise?.id ?? null, name: e.exercise?.name ?? "", image: e.exercise?.image_paths?.[0] ?? null,
        sets: e.sets, reps: e.reps ?? "", duration_seconds: e.duration_seconds, rest_seconds: e.rest_seconds, superset_group: e.superset_group, section: e.section ?? "main", notes: e.notes ?? "",
      })),
    })),
  };
  const { data: assigned } = await supabase.from("plan_assignments").select("member_id, profile:profiles!plan_assignments_member_profile_fkey(full_name)").eq("plan_id", id).eq("active", true);
  const names = ((assigned ?? []) as unknown as { member_id: string; profile: { full_name: string } | null }[]);
  return (
    <div>
      <Link href="/plans" className="text-sm text-muted hover:text-ink">← Plans</Link>
      {names.length > 0 && (
        <p className="mt-2 text-sm text-muted">Followed by {names.map((n, i) => <span key={n.member_id}>{i ? ", " : ""}<Link className="font-semibold text-ink hover:underline" href={`/members/${n.member_id}`}>{n.profile?.full_name ?? "member"}</Link></span>)}. Changes show in their app right away.</p>
      )}
      <div className="mt-3"><PlanEditor gymId={ctx.gym.id} initial={initial} /></div>
    </div>
  );
}
