"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ExercisePicker, type ExerciseLite } from "./ExercisePicker";
import { Modal } from "./Modal";
import { ArrowDown, ArrowUp, Link2, Plus, Trash2, AlertCircle } from "lucide-react";

export type EditorExercise = {
  key: string; exercise_id: string | null; name: string; image?: string | null; original?: string; confidence?: number;
  sets: number | null; reps: string; duration_seconds: number | null; rest_seconds: number | null; superset_group: number | null; section: string; notes: string;
};
export type EditorDay = { key: string; title: string; notes: string; exercises: EditorExercise[] };
export type EditorPlan = { id?: string; name: string; goal: string; warmup: string; cooldown: string; notes: string; is_template: boolean; days: EditorDay[] };

const k = () => Math.random().toString(36).slice(2);
export const blankExercise = (e: Partial<EditorExercise> = {}): EditorExercise => ({ key: k(), exercise_id: null, name: "", sets: 3, reps: "10", duration_seconds: null, rest_seconds: 90, superset_group: null, section: "main", notes: "", ...e });

export function PlanEditor({ gymId, initial, saveLabel = "Save plan", onSaved, assignTo }: { gymId: string; initial: EditorPlan; saveLabel?: string; onSaved?: (planId: string) => void; assignTo?: { memberId: string; starts_on?: string; ends_on?: string } | null }) {
  const router = useRouter();
  const [plan, setPlan] = useState<EditorPlan>(initial);
  const [picker, setPicker] = useState<{ day: number; ex?: number; query?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const upd = (fn: (p: EditorPlan) => void) => setPlan((p) => { const c = structuredClone(p); fn(c); return c; });
  const unmatched = plan.days.flatMap((d) => d.exercises).filter((e) => !e.exercise_id).length;

  function pick(e: ExerciseLite) {
    if (!picker) return;
    upd((p) => {
      const day = p.days[picker.day];
      if (picker.ex != null) Object.assign(day.exercises[picker.ex], { exercise_id: e.id, name: e.name, image: e.image, confidence: 1 });
      else day.exercises.push(blankExercise({ exercise_id: e.id, name: e.name, image: e.image, ...(e.is_timed ? { reps: "", duration_seconds: 60, sets: 1 } : {}) }));
    });
    setPicker(null);
  }

  async function save() {
    if (unmatched) return setError(`Pick a library exercise for the ${unmatched} highlighted line${unmatched > 1 ? "s" : ""} first.`);
    setBusy(true);
    setError("");
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    const fields = { name: plan.name.trim() || "Untitled plan", goal: plan.goal || null, warmup: plan.warmup || null, cooldown: plan.cooldown || null, notes: plan.notes || null, is_template: plan.is_template };
    let planId = plan.id;
    if (planId) {
      const { error } = await supabase.from("plans").update(fields).eq("id", planId);
      if (error) { setBusy(false); return setError(error.message); }
      await supabase.from("plan_days").delete().eq("plan_id", planId);
    } else {
      const { data, error } = await supabase.from("plans").insert({ ...fields, gym_id: gymId, created_by: auth.user?.id }).select("id").single();
      if (error || !data) { setBusy(false); return setError(error?.message ?? "Could not save"); }
      planId = data.id;
    }
    for (const [i, d] of plan.days.entries()) {
      const { data: day } = await supabase.from("plan_days").insert({ gym_id: gymId, plan_id: planId, position: i + 1, title: d.title || `Day ${i + 1}`, notes: d.notes || null }).select("id").single();
      if (!day) continue;
      if (d.exercises.length)
        await supabase.from("plan_exercises").insert(d.exercises.map((e, j) => ({
          gym_id: gymId, plan_day_id: day.id, exercise_id: e.exercise_id, position: j + 1, sets: e.sets, reps: e.reps || null,
          duration_seconds: e.duration_seconds, rest_seconds: e.rest_seconds, superset_group: e.superset_group, section: e.section, notes: e.notes || null,
        })));
    }
    if (assignTo?.memberId) {
      await supabase.from("plan_assignments").update({ active: false }).eq("member_id", assignTo.memberId).eq("gym_id", gymId).eq("active", true);
      await supabase.from("plan_assignments").insert({ gym_id: gymId, plan_id: planId, member_id: assignTo.memberId, assigned_by: auth.user?.id, starts_on: assignTo.starts_on || new Date().toISOString().slice(0, 10), ends_on: assignTo.ends_on || null });
    }
    setBusy(false);
    setSaved(true);
    setPlan((p) => ({ ...p, id: planId }));
    if (onSaved) onSaved(planId!);
    else router.refresh();
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <div className="card grid gap-4 p-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="label" htmlFor="pn">Plan name</label>
          <input id="pn" className="input text-lg font-semibold" value={plan.name} onChange={(e) => upd((p) => { p.name = e.target.value; })} />
        </div>
        <div><label className="label" htmlFor="pg">Goal</label><input id="pg" className="input" value={plan.goal} onChange={(e) => upd((p) => { p.goal = e.target.value; })} placeholder="Inch loss, general fitness" /></div>
        <div><label className="label" htmlFor="pw">Warm-up</label><input id="pw" className="input" value={plan.warmup} onChange={(e) => upd((p) => { p.warmup = e.target.value; })} placeholder="10 min cycling and stretching" /></div>
        <div><label className="label" htmlFor="pc">Cool-down</label><input id="pc" className="input" value={plan.cooldown} onChange={(e) => upd((p) => { p.cooldown = e.target.value; })} /></div>
        <div><label className="label" htmlFor="pno">Instructions for the member</label><input id="pno" className="input" value={plan.notes} onChange={(e) => upd((p) => { p.notes = e.target.value; })} placeholder="Protein-rich diet, be consistent" /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={plan.is_template} onChange={(e) => upd((p) => { p.is_template = e.target.checked; })} /> Reusable template</label>
      </div>

      {plan.days.map((d, di) => (
        <section key={d.key} className="card mt-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip bg-ink text-white">Day {di + 1}</span>
            <input className="input max-w-xs font-semibold" value={d.title} onChange={(e) => upd((p) => { p.days[di].title = e.target.value; })} aria-label={`Day ${di + 1} name`} />
            <div className="ml-auto flex gap-1">
              <button className="btn-ghost px-2" disabled={di === 0} onClick={() => upd((p) => { [p.days[di - 1], p.days[di]] = [p.days[di], p.days[di - 1]]; })} aria-label="Move day up"><ArrowUp className="h-4 w-4" /></button>
              <button className="btn-ghost px-2" disabled={di === plan.days.length - 1} onClick={() => upd((p) => { [p.days[di + 1], p.days[di]] = [p.days[di], p.days[di + 1]]; })} aria-label="Move day down"><ArrowDown className="h-4 w-4" /></button>
              <button className="btn-ghost px-2 text-bad" onClick={() => upd((p) => { p.days.splice(di, 1); })} aria-label={`Delete day ${di + 1}`}><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="p-2">Exercise</th><th className="w-16 p-2">Sets</th><th className="w-20 p-2">Reps</th><th className="w-20 p-2">Secs</th><th className="w-20 p-2">Rest</th><th className="w-24 p-2">Section</th><th className="w-28 p-2"></th></tr>
              </thead>
              <tbody>
                {d.exercises.map((e, ei) => {
                  const ss = e.superset_group != null;
                  return (
                    <tr key={e.key} className={`border-t border-line ${!e.exercise_id ? "bg-brand-soft" : ""}`}>
                      <td className={`p-2 ${ss ? "border-l-4 border-brand" : ""}`}>
                        <button className="flex items-center gap-2 text-left" onClick={() => setPicker({ day: di, ex: ei, query: e.original ?? e.name })}>
                          {e.image ? <img src={e.image} alt="" className="h-9 w-9 rounded object-cover" /> : <span className="h-9 w-9 rounded bg-paper" />}
                          <span>
                            <span className={`font-medium ${!e.exercise_id ? "text-brand" : ""}`}>{e.exercise_id ? e.name : `Pick exercise for "${e.original ?? e.name}"`}</span>
                            {e.original && e.exercise_id && e.original.toLowerCase() !== e.name.toLowerCase() && <span className="block text-xs text-muted">card says: {e.original}{e.confidence != null && e.confidence < 0.6 ? " · please check" : ""}</span>}
                          </span>
                          {e.confidence != null && e.confidence < 0.6 && e.exercise_id && <AlertCircle className="h-4 w-4 text-warn" aria-label="Low confidence match" />}
                        </button>
                      </td>
                      <td className="p-2"><input className="input px-2" inputMode="numeric" value={e.sets ?? ""} onChange={(v) => upd((p) => { p.days[di].exercises[ei].sets = v.target.value ? Number(v.target.value) : null; })} aria-label="Sets" /></td>
                      <td className="p-2"><input className="input px-2" value={e.reps} onChange={(v) => upd((p) => { p.days[di].exercises[ei].reps = v.target.value; })} aria-label="Reps" /></td>
                      <td className="p-2"><input className="input px-2" inputMode="numeric" value={e.duration_seconds ?? ""} onChange={(v) => upd((p) => { p.days[di].exercises[ei].duration_seconds = v.target.value ? Number(v.target.value) : null; })} aria-label="Seconds" /></td>
                      <td className="p-2"><input className="input px-2" inputMode="numeric" value={e.rest_seconds ?? ""} onChange={(v) => upd((p) => { p.days[di].exercises[ei].rest_seconds = v.target.value ? Number(v.target.value) : null; })} aria-label="Rest seconds" /></td>
                      <td className="p-2">
                        <select className="input px-2" value={e.section} onChange={(v) => upd((p) => { p.days[di].exercises[ei].section = v.target.value; })} aria-label="Section">
                          <option value="warmup">Warm-up</option><option value="main">Main</option><option value="abs">Abs</option><option value="cardio">Cardio</option><option value="cooldown">Cool-down</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <div className="flex justify-end gap-1">
                          <button className={`rounded p-1.5 ${ss ? "bg-brand text-white" : "hover:bg-paper"}`} title="Superset with the next exercise" aria-label="Toggle superset with next" onClick={() => upd((p) => {
                            const list = p.days[di].exercises;
                            const cur = list[ei];
                            if (cur.superset_group != null) { cur.superset_group = null; return; }
                            const g = Math.max(0, ...list.map((x) => x.superset_group ?? 0)) + 1;
                            cur.superset_group = list[ei - 1]?.superset_group ?? g;
                            if (list[ei + 1] && list[ei + 1].superset_group == null) list[ei + 1].superset_group = cur.superset_group;
                          })}><Link2 className="h-4 w-4" /></button>
                          <button className="rounded p-1.5 hover:bg-paper" disabled={ei === 0} aria-label="Move up" onClick={() => upd((p) => { const l = p.days[di].exercises; [l[ei - 1], l[ei]] = [l[ei], l[ei - 1]]; })}><ArrowUp className="h-4 w-4" /></button>
                          <button className="rounded p-1.5 hover:bg-paper" disabled={ei === d.exercises.length - 1} aria-label="Move down" onClick={() => upd((p) => { const l = p.days[di].exercises; [l[ei + 1], l[ei]] = [l[ei], l[ei + 1]]; })}><ArrowDown className="h-4 w-4" /></button>
                          <button className="rounded p-1.5 text-bad hover:bg-paper" aria-label="Remove exercise" onClick={() => upd((p) => { p.days[di].exercises.splice(ei, 1); })}><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button className="btn-ghost mt-3" onClick={() => setPicker({ day: di })}><Plus className="h-4 w-4" /> Add exercise</button>
        </section>
      ))}

      <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 border-t border-line bg-paper/95 py-4 backdrop-blur">
        <button className="btn-ghost" onClick={() => upd((p) => { p.days.push({ key: k(), title: `Day ${p.days.length + 1}`, notes: "", exercises: [] }); })}><Plus className="h-4 w-4" /> Add day</button>
        <button className="btn-brand px-6" disabled={busy} onClick={save}>{busy ? "Saving…" : saved ? "Saved ✓" : saveLabel}</button>
        {unmatched > 0 && <span className="text-sm text-brand">{unmatched} line{unmatched > 1 ? "s" : ""} need an exercise picked</span>}
        {error && <span className="text-sm text-bad" role="alert">{error}</span>}
      </div>

      <Modal open={!!picker} onClose={() => setPicker(null)} title={picker?.ex != null ? "Choose the matching exercise" : "Add exercise"}>
        {picker && <ExercisePicker gymId={gymId} initialQuery={picker.query ?? ""} onPick={pick} autoFocus />}
      </Modal>
    </div>
  );
}
