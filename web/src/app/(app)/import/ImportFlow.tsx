"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PlanEditor, blankExercise, type EditorPlan } from "@/components/PlanEditor";
import { MEASURE_FIELDS, bmi } from "@/lib/measures";
import { Camera, Loader2, Sparkles, X } from "lucide-react";

type Match = { id: string; name: string; score: number };
type XExercise = { name: string; sets: number | null; reps: string | null; duration_seconds: number | null; section: string; notes: string | null; confidence: number; match: Match | null; matches: Match[] };
type Extracted = {
  kind: "plan" | "measurement" | "unknown"; member_name: string | null; unclear: string[];
  plan: { name: string | null; goal: string | null; period_from: string | null; period_to: string | null; warmup: string | null; cooldown: string | null; notes: string | null; days: { title: string; exercises: XExercise[] }[] } | null;
  measurement: { measured_on: string | null; length_unit: "in" | "cm"; values: Record<string, number | null> } | null;
};

export function ImportFlow({ gymId, members, defaultMember }: { gymId: string; members: { id: string; name: string; phone: string }[]; defaultMember: string }) {
  const router = useRouter();
  const [memberId, setMemberId] = useState(defaultMember);
  const [files, setFiles] = useState<File[]>([]);
  const [stage, setStage] = useState<"pick" | "reading" | "review" | "done">("pick");
  const [error, setError] = useState("");
  const [data, setData] = useState<Extracted | null>(null);
  const [importId, setImportId] = useState("");

  async function read() {
    setError("");
    setStage("reading");
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    const paths: string[] = [];
    for (const f of files) {
      const ext = (f.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${gymId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("imports").upload(path, f, { contentType: f.type || "image/jpeg" });
      if (error) { setStage("pick"); return setError(`Upload failed: ${error.message}`); }
      paths.push(path);
    }
    const { data: imp, error: e1 } = await supabase.from("imports").insert({ gym_id: gymId, uploaded_by: auth.user!.id, for_member_id: memberId || null, kind: "plan", image_paths: paths }).select("id").single();
    if (e1 || !imp) { setStage("pick"); return setError(e1?.message ?? "Could not start the import"); }
    setImportId(imp.id);
    const { data: res, error: e2 } = await supabase.functions.invoke("ai-import", { body: { import_id: imp.id } });
    if (e2 || res?.error) {
      let msg = res?.error as string | undefined;
      if (!msg && e2 && "context" in e2) { try { msg = (await (e2 as { context: Response }).context.json()).error; } catch { /* ignore */ } }
      setStage("pick");
      return setError(msg ?? "Reading failed. Try a sharper photo in good light.");
    }
    const x = res.extracted as Extracted;
    if (x.kind === "unknown") { setStage("pick"); return setError("This doesn't look like a workout card or measurement sheet. Try another photo."); }
    if (!memberId && x.member_name) {
      const guess = members.find((m) => m.name.toLowerCase().replace(/[^a-z]/g, "") === x.member_name!.toLowerCase().replace(/[^a-z]/g, ""));
      if (guess) setMemberId(guess.id);
    }
    setData(x);
    setStage("review");
  }

  async function markConfirmed(resultId: string) {
    await createClient().from("imports").update({ status: "confirmed", result_id: resultId, confirmed_at: new Date().toISOString(), for_member_id: memberId || null }).eq("id", importId);
  }

  if (stage === "done") {
    return (
      <div className="card mt-6 max-w-xl p-6">
        <h2 className="text-lg font-bold">Saved</h2>
        <p className="mt-1 text-muted">{memberId ? "It's on the member's profile and in their app now." : "The plan is saved under Plans."}</p>
        <div className="mt-4 flex gap-2">
          {memberId && <button className="btn-primary" onClick={() => router.push(`/members/${memberId}`)}>Open member</button>}
          <button className="btn-ghost" onClick={() => { setFiles([]); setData(null); setStage("pick"); }}>Import another</button>
        </div>
      </div>
    );
  }

  const memberSelect = (
    <div className="max-w-sm">
      <label className="label" htmlFor="im">Member</label>
      <select id="im" className="input" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
        <option value="">{stage === "review" && data?.kind === "plan" ? "No one, save as a plan only" : "Choose later"}</option>
        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </div>
  );

  if (stage === "review" && data?.kind === "plan" && data.plan) {
    const p = data.plan;
    const initial: EditorPlan = {
      name: p.name || (data.member_name ? `${data.member_name}'s plan` : "Imported plan"), goal: p.goal ?? "", warmup: p.warmup ?? "", cooldown: p.cooldown ?? "", notes: p.notes ?? "", is_template: false,
      days: p.days.map((d) => ({
        key: crypto.randomUUID(), title: d.title, notes: "",
        exercises: d.exercises.map((e) => blankExercise({
          exercise_id: e.match?.id ?? null, name: e.match?.name ?? e.name, original: e.name, confidence: Math.min(e.confidence, e.match ? Math.min(1, e.match.score) : 0),
          sets: e.sets, reps: e.reps ?? "", duration_seconds: e.duration_seconds, section: e.section, notes: e.notes ?? "", rest_seconds: e.section === "abs" ? 45 : 90,
        })),
      })),
    };
    const total = p.days.reduce((n, d) => n + d.exercises.length, 0);
    const matched = p.days.reduce((n, d) => n + d.exercises.filter((e) => e.match).length, 0);
    return (
      <div className="mt-6">
        <div className="card flex flex-wrap items-center gap-4 p-4">
          <Sparkles className="h-5 w-5 text-brand" />
          <p className="text-sm"><b>Read {p.days.length} days and {total} exercises.</b> {matched} matched automatically{total - matched ? `, ${total - matched} need you to pick` : ""}. Lines marked <span className="text-warn">!</span> are worth a quick look.{data.unclear.length ? ` Couldn't read: ${data.unclear.join(", ")}.` : ""}</p>
        </div>
        <div className="mt-4">{memberSelect}</div>
        <div className="mt-4">
          <PlanEditor gymId={gymId} initial={initial} saveLabel={memberId ? "Confirm and assign" : "Confirm and save"} assignTo={memberId ? { memberId, starts_on: p.period_from ?? undefined, ends_on: p.period_to ?? undefined } : null}
            onSaved={async (planId) => { await markConfirmed(planId); setStage("done"); router.refresh(); }} />
        </div>
      </div>
    );
  }

  if (stage === "review" && data?.kind === "measurement" && data.measurement) {
    return <MeasurementReview gymId={gymId} memberSelect={memberSelect} memberId={memberId} data={data} onSaved={async (id) => { await markConfirmed(id); setStage("done"); router.refresh(); }} />;
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="card p-6">
        <div>{memberSelect}<p className="mt-1 text-xs text-muted">Optional for plans. Needed for measurement sheets.</p></div>
        <label className="mt-6 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-paper p-10 text-center hover:border-ink">
          <Camera className="h-8 w-8 text-brand" aria-hidden />
          <span className="mt-2 font-semibold">Take or choose photos</span>
          <span className="text-sm text-muted">Front and back of the card. Flat, in good light.</span>
          <input type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => setFiles((f) => [...f, ...Array.from(e.target.files ?? [])].slice(0, 4))} />
        </label>
        {files.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-3">
            {files.map((f, i) => (
              <li key={i} className="relative">
                <img src={URL.createObjectURL(f)} alt={`Photo ${i + 1}`} className="h-28 w-20 rounded-lg object-cover" />
                <button className="absolute -right-2 -top-2 rounded-full bg-ink p-1 text-white" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`}><X className="h-3 w-3" /></button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-bad" role="alert">{error}</p>}
        <button className="btn-brand mt-6 px-6 py-3" disabled={!files.length || stage === "reading"} onClick={read}>
          {stage === "reading" ? <><Loader2 className="h-4 w-4 animate-spin" /> Reading the card… (about 20 seconds)</> : <><Sparkles className="h-4 w-4" /> Read with AI</>}
        </button>
      </div>
      <aside className="card h-fit p-5 text-sm">
        <h2 className="font-bold">Tips for a good read</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>Lay the card flat and fill the frame.</li>
          <li>Avoid shadows and glare from tube lights.</li>
          <li>Add both sides if the plan continues on the back.</li>
          <li>Gym shorthand like D/B, B/B and Pec Dec is understood.</li>
        </ul>
      </aside>
    </div>
  );
}

function MeasurementReview({ gymId, memberId, memberSelect, data, onSaved }: { gymId: string; memberId: string; memberSelect: React.ReactNode; data: Extracted; onSaved: (id: string) => void }) {
  const m = data.measurement!;
  const [date, setDate] = useState(m.measured_on ?? new Date().toISOString().slice(0, 10));
  const [unit, setUnit] = useState<string>(m.length_unit);
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(Object.entries(m.values).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const filled = Object.keys(vals).length;
  return (
    <div className="mt-6">
      <div className="card flex items-center gap-3 p-4 text-sm"><Sparkles className="h-5 w-5 text-brand" /><b>Read {filled} values.</b>{data.unclear.length ? ` Couldn't read: ${data.unclear.join(", ")}.` : " Check them against the sheet, then confirm."}</div>
      <div className="card mt-4 p-5">
        <div className="flex flex-wrap gap-4">{memberSelect}
          <div><label className="label" htmlFor="d">Date</label><input id="d" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label className="label" htmlFor="u">Tape unit</label><select id="u" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}><option value="in">inches</option><option value="cm">cm</option></select></div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
          {MEASURE_FIELDS.map((f) => (
            <div key={f.key} className={vals[f.key] ? "" : "opacity-60"}>
              <label className="text-xs text-muted" htmlFor={f.key}>{f.label}</label>
              <input id={f.key} className="input" inputMode="decimal" value={vals[f.key] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} />
            </div>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-bad">{error}</p>}
        <button className="btn-brand mt-6 px-6" disabled={busy} onClick={async () => {
          if (!memberId) return setError("Choose which member this sheet belongs to.");
          setBusy(true);
          const supabase = createClient();
          const { data: auth } = await supabase.auth.getUser();
          const row: Record<string, unknown> = { gym_id: gymId, member_id: memberId, measured_on: date, length_unit: unit, recorded_by: auth.user?.id };
          for (const f of MEASURE_FIELDS) if (vals[f.key]) row[f.key] = Number(vals[f.key]);
          if (!row.bmi) row.bmi = bmi(row.weight_kg as number, row.height_cm as number);
          const { data: saved, error } = await supabase.from("measurements").insert(row).select("id").single();
          setBusy(false);
          if (error || !saved) return setError(error?.message ?? "Could not save");
          onSaved(saved.id);
        }}>Confirm and save</button>
      </div>
    </div>
  );
}
