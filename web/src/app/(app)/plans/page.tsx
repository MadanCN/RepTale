import Link from "next/link";
import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/dates";
import { NewPlanButton, PlanRowActions } from "./client";
import { Camera } from "lucide-react";

export default async function Plans() {
  const ctx = await requireGym();
  const supabase = await createClient();
  const [{ data: plans }, { data: assigns }] = await Promise.all([
    supabase.from("plans").select("id, name, goal, is_template, created_at, plan_days(id)").eq("gym_id", ctx.gym.id).order("created_at", { ascending: false }),
    supabase.from("plan_assignments").select("plan_id").eq("gym_id", ctx.gym.id).eq("active", true),
  ]);
  const counts = new Map<string, number>();
  for (const a of assigns ?? []) counts.set(a.plan_id, (counts.get(a.plan_id) ?? 0) + 1);
  const templates = (plans ?? []).filter((p) => p.is_template);
  const assigned = (plans ?? []).filter((p) => !p.is_template);

  const Row = ({ p }: { p: (typeof assigned)[number] }) => (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3">
      <div>
        <Link href={`/plans/${p.id}`} className="font-semibold hover:underline">{p.name}</Link>
        <p className="text-xs text-muted">{p.plan_days.length} days{p.goal ? ` · ${p.goal}` : ""} · created {fmtDate(p.created_at.slice(0, 10))}{counts.get(p.id) ? ` · ${counts.get(p.id)} member${counts.get(p.id)! > 1 ? "s" : ""}` : ""}</p>
      </div>
      <PlanRowActions id={p.id} name={p.name} isTemplate={p.is_template} />
    </li>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Workout plans</h1>
        <div className="flex gap-2">
          <Link href="/import" className="btn-ghost"><Camera className="h-4 w-4" /> From a photo</Link>
          <NewPlanButton gymId={ctx.gym.id} />
        </div>
      </div>
      <section className="card mt-6 p-5">
        <h2 className="font-bold">Templates</h2>
        <p className="text-sm text-muted">Reusable plans. Assigning one gives the member their own copy to adjust.</p>
        <ul className="mt-2 divide-y divide-line">{templates.map((p) => <Row key={p.id} p={p} />)}{!templates.length && <li className="py-3 text-sm text-muted">No templates yet. Save any plan as a template from its menu.</li>}</ul>
      </section>
      <section className="card mt-6 p-5">
        <h2 className="font-bold">Member plans</h2>
        <ul className="mt-2 divide-y divide-line">{assigned.map((p) => <Row key={p.id} p={p} />)}{!assigned.length && <li className="py-3 text-sm text-muted">No plans yet.</li>}</ul>
      </section>
    </div>
  );
}
