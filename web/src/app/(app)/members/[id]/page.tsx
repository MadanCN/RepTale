import Link from "next/link";
import { notFound } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmtDate, fmtDateLong, todayISO } from "@/lib/dates";
import { displayPhone } from "@/lib/login";
import { LOWER_IS_BETTER, MEASURE_FIELDS, unitLabel } from "@/lib/measures";
import { LineSeries } from "@/components/Charts";
import { AddMeasurement, AssignPlan, CheckInButton, RenewMembership, ResetPin } from "./client";
import { ArrowDown, ArrowUp, Trophy } from "lucide-react";

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireGym();
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const today = todayISO();

  const { data: gm } = await supabase.from("gym_members").select("role, trainer_id, joined_at, profile:profiles!inner(full_name, phone, gender, date_of_birth)").eq("gym_id", gymId).eq("user_id", id).maybeSingle();
  if (!gm) notFound();
  const member = gm as unknown as { role: string; trainer_id: string | null; joined_at: string; profile: { full_name: string; phone: string | null; gender: string | null; date_of_birth: string | null } };

  const [{ data: measures }, { data: assignments }, { data: plans }, { data: ms }, { data: att }, { data: sessions }, { data: sets }, { data: trainer }] = await Promise.all([
    supabase.from("measurements").select("*").eq("gym_id", gymId).eq("member_id", id).order("measured_on"),
    supabase.from("plan_assignments").select("id, starts_on, ends_on, active, plan:plans(id, name, goal, plan_days(id, position, title))").eq("gym_id", gymId).eq("member_id", id).eq("active", true).order("created_at", { ascending: false }),
    supabase.from("plans").select("id, name, is_template").eq("gym_id", gymId).order("created_at", { ascending: false }),
    supabase.from("memberships").select("*").eq("gym_id", gymId).eq("member_id", id).order("ends_on", { ascending: false }),
    supabase.from("attendance").select("attended_on").eq("gym_id", gymId).eq("member_id", id).gte("attended_on", addDays(today, -55)),
    supabase.from("workout_sessions").select("id, title, started_at, ended_at").eq("gym_id", gymId).eq("member_id", id).order("started_at", { ascending: false }).limit(10),
    supabase.from("session_sets").select("exercise_id, weight_kg, reps, logged_at, set_type, exercise:exercises(name)").eq("gym_id", gymId).eq("member_id", id).not("weight_kg", "is", null).order("logged_at", { ascending: false }).limit(2000),
    member.trainer_id ? supabase.from("profiles").select("full_name").eq("id", member.trainer_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const m = (measures ?? []) as Record<string, number | string | null>[];
  const first = m[0];
  const latest = m[m.length - 1];
  const lengthUnit = (latest?.length_unit as string) ?? "in";
  const highlight = ["weight_kg", "waist", "body_fat_pct", "chest_normal", "hip", "bmi"];

  type S = { exercise_id: string; weight_kg: number; reps: number | null; logged_at: string; set_type: string; exercise: { name: string } | null };
  const prs = new Map<string, { name: string; weight: number; reps: number | null; date: string; e1rm: number }>();
  for (const s of (sets ?? []) as unknown as S[]) {
    if (s.set_type === "warmup") continue;
    const e1rm = s.weight_kg * (1 + (s.reps ?? 1) / 30);
    const cur = prs.get(s.exercise_id);
    if (!cur || e1rm > cur.e1rm) prs.set(s.exercise_id, { name: s.exercise?.name ?? "", weight: s.weight_kg, reps: s.reps, date: s.logged_at, e1rm });
  }
  const topPrs = [...prs.values()].sort((a, b) => b.e1rm - a.e1rm).slice(0, 8);

  const attended = new Set((att ?? []).map((a) => a.attended_on));
  const currentMs = (ms ?? [])[0];
  const assignment = (assignments ?? [])[0] as unknown as { id: string; starts_on: string; ends_on: string | null; plan: { id: string; name: string; goal: string | null; plan_days: { id: string; position: number; title: string }[] } | null } | undefined;

  return (
    <div>
      <Link href="/members" className="text-sm text-muted hover:text-ink">← Members</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="h1">{member.profile.full_name || "Member"}</h1>
          <p className="mt-1 text-sm text-muted">
            {displayPhone(member.profile.phone)}
            {member.profile.gender ? ` · ${member.profile.gender}` : ""}
            {member.profile.date_of_birth ? ` · ${age(member.profile.date_of_birth)} yrs` : ""}
            {trainer?.full_name ? ` · Trainer: ${trainer.full_name}` : ""}
            {` · Joined ${fmtDateLong(member.joined_at.slice(0, 10))}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CheckInButton gymId={gymId} memberId={id} checkedIn={attended.has(today)} />
          <ResetPin gymId={gymId} memberId={id} phone={member.profile.phone ?? ""} />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Workout plan</h2>
            <AssignPlan gymId={gymId} memberId={id} plans={plans ?? []} currentAssignmentId={assignment?.id} />
          </div>
          {assignment?.plan ? (
            <div className="mt-3">
              <Link href={`/plans/${assignment.plan.id}`} className="text-lg font-semibold hover:underline">{assignment.plan.name}</Link>
              <p className="text-sm text-muted">{assignment.plan.goal ? `${assignment.plan.goal} · ` : ""}{fmtDate(assignment.starts_on)} to {assignment.ends_on ? fmtDate(assignment.ends_on) : "ongoing"}</p>
              <ol className="mt-3 flex flex-wrap gap-2">
                {assignment.plan.plan_days.sort((a, b) => a.position - b.position).map((d) => (
                  <li key={d.id} className="chip border border-line bg-paper px-3 py-1">Day {d.position}: {d.title}</li>
                ))}
              </ol>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">No plan assigned. Pick one, or import their paper card.</p>
          )}
        </section>
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Membership</h2>
            <RenewMembership gymId={gymId} memberId={id} lastEnds={currentMs?.ends_on ?? null} today={today} />
          </div>
          {currentMs ? (
            <div className="mt-3 text-sm">
              <p className="text-lg font-semibold">{currentMs.package_name}</p>
              <p className={currentMs.ends_on < today ? "text-bad" : currentMs.ends_on <= addDays(today, 7) ? "text-warn" : "text-muted"}>
                {fmtDate(currentMs.starts_on)} to {fmtDateLong(currentMs.ends_on)}{currentMs.ends_on < today ? " · expired" : ""}
              </p>
              {currentMs.fee_amount != null && <p className="text-muted">₹{Number(currentMs.fee_amount).toLocaleString("en-IN")}</p>}
            </div>
          ) : <p className="mt-3 text-sm text-muted">No membership on record.</p>}
        </section>
      </div>

      <section className="card mt-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Body progress</h2>
          <AddMeasurement gymId={gymId} memberId={id} last={latest ?? null} />
        </div>
        {m.length ? (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-6">
              {highlight.map((k) => {
                const f = MEASURE_FIELDS.find((x) => x.key === k)!;
                const lastVal = [...m].reverse().find((r) => r[k] != null)?.[k] as number | undefined;
                const firstVal = m.find((r) => r[k] != null)?.[k] as number | undefined;
                const delta = lastVal != null && firstVal != null ? Math.round((Number(lastVal) - Number(firstVal)) * 10) / 10 : null;
                const good = delta != null && delta !== 0 && (LOWER_IS_BETTER.has(k) ? delta < 0 : delta > 0);
                return (
                  <div key={k} className="rounded-lg bg-paper p-3">
                    <p className="text-xs text-muted">{f.label}</p>
                    <p className="text-xl font-bold tabular-nums">{lastVal ?? "—"}<span className="text-xs font-normal text-muted"> {unitLabel(f, lengthUnit)}</span></p>
                    {delta != null && delta !== 0 && (
                      <p className={`flex items-center text-xs font-semibold ${good ? "text-ok" : "text-bad"}`}>
                        {delta < 0 ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />}{Math.abs(delta)} since {fmtDate(String(first.measured_on))}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              {[["weight_kg", "Weight", " kg"], ["waist", "Waist", ` ${lengthUnit}`], ["body_fat_pct", "Body fat", "%"]].map(([k, label, unit]) => (
                <div key={k}>
                  <p className="text-sm font-semibold">{label}</p>
                  <LineSeries data={m.filter((r) => r[k] != null).map((r) => ({ date: fmtDate(String(r.measured_on)), v: Number(r[k]) }))} x="date" y="v" unit={unit} label={`${label} over time`} />
                </div>
              ))}
            </div>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold">All measurements ({m.length})</summary>
              <div className="mt-3 overflow-x-auto">
                <table className="text-sm">
                  <thead><tr className="text-left text-xs text-muted"><th className="p-2">Measure</th>{m.map((r) => <th key={String(r.id)} className="p-2 tabular-nums">{fmtDate(String(r.measured_on))}</th>)}</tr></thead>
                  <tbody>
                    {MEASURE_FIELDS.filter((f) => m.some((r) => r[f.key] != null)).map((f) => (
                      <tr key={f.key} className="border-t border-line"><td className="p-2 text-muted">{f.label} <span className="text-xs">({unitLabel(f, lengthUnit)})</span></td>{m.map((r) => <td key={String(r.id)} className="p-2 tabular-nums">{r[f.key] ?? ""}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : <p className="mt-3 text-sm text-muted">No measurements yet. Add one, or photograph their measurement sheet in Photo import.</p>}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-bold"><Trophy className="h-4 w-4 text-brand" /> Best lifts</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {topPrs.map((p) => (
              <li key={p.name} className="flex justify-between py-2"><span>{p.name}</span><span className="tabular-nums font-semibold">{p.weight} kg × {p.reps ?? "?"} <span className="font-normal text-muted">· {fmtDate(p.date.slice(0, 10))}</span></span></li>
            ))}
            {!topPrs.length && <li className="py-2 text-muted">No weighted sets logged yet.</li>}
          </ul>
        </section>
        <section className="card p-5">
          <h2 className="font-bold">Attendance, last 8 weeks</h2>
          <div className="mt-3 grid grid-cols-7 gap-1.5" role="img" aria-label={`${attended.size} visits in the last 8 weeks`}>
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="text-center text-[10px] text-muted">{d}</span>)}
            {calendarDays(today).map((d) => (
              <span key={d} title={fmtDate(d)} className={`aspect-square rounded ${d > today ? "bg-transparent" : attended.has(d) ? "bg-brand" : "bg-paper"}`} />
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{attended.size} visits in 8 weeks</p>
        </section>
      </div>

      <section className="card mt-6 p-5">
        <h2 className="font-bold">Recent workouts</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {(sessions ?? []).map((s) => (
            <li key={s.id} className="flex justify-between py-2"><span className="font-medium">{s.title ?? "Workout"}</span><span className="text-muted">{fmtDateLong(s.started_at.slice(0, 10))}{s.ended_at ? ` · ${Math.round((+new Date(s.ended_at) - +new Date(s.started_at)) / 60000)} min` : ""}</span></li>
          ))}
          {!(sessions ?? []).length && <li className="py-2 text-muted">No workouts logged yet.</li>}
        </ul>
      </section>
    </div>
  );
}

function age(dob: string) {
  const d = new Date(dob);
  const n = new Date();
  return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
}

// 8 weeks of days, Monday-first, ending with the current week.
function calendarDays(today: string) {
  const t = new Date(today + "T00:00:00Z");
  const dow = (t.getUTCDay() + 6) % 7; // 0 = Monday
  const start = addDays(today, -dow - 7 * 7);
  return Array.from({ length: 56 }, (_, i) => addDays(start, i));
}
