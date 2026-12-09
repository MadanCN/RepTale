"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Modal } from "@/components/Modal";
import { MEASURE_FIELDS, bmi, unitLabel } from "@/lib/measures";
import { CalendarCheck, KeyRound, Plus, RefreshCw } from "lucide-react";

export function CheckInButton({ gymId, memberId, checkedIn }: { gymId: string; memberId: string; checkedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (checkedIn) return <span className="btn-ghost cursor-default text-ok"><CalendarCheck className="h-4 w-4" /> Checked in today</span>;
  return (
    <button className="btn-ghost" disabled={busy} onClick={async () => {
      setBusy(true);
      await createClient().from("attendance").insert({ gym_id: gymId, member_id: memberId });
      router.refresh();
    }}><CalendarCheck className="h-4 w-4" /> Check in</button>
  );
}

export function ResetPin({ gymId, memberId, phone }: { gymId: string; memberId: string; phone: string }) {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <>
      <button className="btn-ghost" onClick={() => { setPin(String(Math.floor(100000 + Math.random() * 900000))); setMsg(""); setOpen(true); }}><KeyRound className="h-4 w-4" /> Reset PIN</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Reset PIN">
        <label className="label" htmlFor="newpin">New 6-digit PIN</label>
        <input id="newpin" className="input font-mono" value={pin} onChange={(e) => setPin(e.target.value)} pattern="\d{6}" />
        {msg && <p className="mt-3 text-sm">{msg}</p>}
        <div className="mt-4 flex gap-2">
          <button className="btn-primary" onClick={async () => {
            const { data, error } = await createClient().functions.invoke("manage-users", { body: { action: "reset_pin", gym_id: gymId, user_id: memberId, password: pin } });
            setMsg(error || data?.error ? (data?.error ?? "Could not reset the PIN.") : `Done. New PIN for ${phone}: ${pin}`);
          }}>Save PIN</button>
          <button className="btn-ghost" onClick={() => setOpen(false)}>Close</button>
        </div>
      </Modal>
    </>
  );
}

export function AssignPlan({ gymId, memberId, plans, currentAssignmentId }: { gymId: string; memberId: string; plans: { id: string; name: string; is_template: boolean }[]; currentAssignmentId?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState("");
  const [weeks, setWeeks] = useState(8);
  return (
    <>
      <button className="btn-ghost" onClick={() => setOpen(true)}>{currentAssignmentId ? "Change plan" : "Assign plan"}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Assign a plan">
        <label className="label" htmlFor="ap">Plan</label>
        <select id="ap" className="input" value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">Choose…</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_template ? " (template, a copy is made)" : ""}</option>)}
        </select>
        <label className="label mt-4" htmlFor="wk">Length</label>
        <select id="wk" className="input" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
          {[4, 6, 8, 12].map((w) => <option key={w} value={w}>{w} weeks</option>)}
        </select>
        <button className="btn-brand mt-5" disabled={!planId} onClick={async () => {
          const supabase = createClient();
          const { data: auth } = await supabase.auth.getUser();
          let target = planId;
          const chosen = plans.find((p) => p.id === planId);
          if (chosen?.is_template) {
            const { data: copied } = await supabase.rpc("copy_plan", { p_plan: planId, p_name: chosen.name.replace(/\s*\(template\)\s*/i, ""), p_template: false });
            if (copied) target = copied as string;
          }
          if (currentAssignmentId) await supabase.from("plan_assignments").update({ active: false }).eq("id", currentAssignmentId);
          const start = new Date().toISOString().slice(0, 10);
          const end = new Date(Date.now() + weeks * 7 * 86400000).toISOString().slice(0, 10);
          await supabase.from("plan_assignments").insert({ gym_id: gymId, plan_id: target, member_id: memberId, assigned_by: auth.user?.id, starts_on: start, ends_on: end });
          setOpen(false);
          router.refresh();
        }}>Assign</button>
      </Modal>
    </>
  );
}

export function RenewMembership({ gymId, memberId, lastEnds, today }: { gymId: string; memberId: string; lastEnds: string | null; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [months, setMonths] = useState(1);
  const [fee, setFee] = useState("");
  const start = lastEnds && lastEnds >= today ? addDay(lastEnds) : today;
  return (
    <>
      <button className="btn-ghost" onClick={() => setOpen(true)}><RefreshCw className="h-4 w-4" /> Renew</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Renew membership">
        <p className="text-sm text-muted">Starts {start}.</p>
        <label className="label mt-4" htmlFor="rm">Package</label>
        <select id="rm" className="input" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
          {[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m === 12 ? "1 year" : `${m} month${m > 1 ? "s" : ""}`}</option>)}
        </select>
        <label className="label mt-4" htmlFor="rf">Fee (₹)</label>
        <input id="rf" className="input" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} />
        <button className="btn-brand mt-5" onClick={async () => {
          const d = new Date(start + "T00:00:00Z");
          d.setUTCMonth(d.getUTCMonth() + months);
          d.setUTCDate(d.getUTCDate() - 1);
          await createClient().from("memberships").insert({ gym_id: gymId, member_id: memberId, package_name: months === 12 ? "1 year" : `${months} month${months > 1 ? "s" : ""}`, starts_on: start, ends_on: d.toISOString().slice(0, 10), fee_amount: fee ? Number(fee) : null });
          setOpen(false);
          router.refresh();
        }}>Save renewal</button>
      </Modal>
    </>
  );
}

const addDay = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

export function AddMeasurement({ gymId, memberId, last, initial, onSaved }: { gymId: string; memberId: string; last: Record<string, unknown> | null; initial?: Record<string, string>; onSaved?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState(String(last?.length_unit ?? "in"));
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [vals, setVals] = useState<Record<string, string>>(initial ?? (last?.height_cm ? { height_cm: String(last.height_cm) } : {}));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    const row: Record<string, unknown> = { gym_id: gymId, member_id: memberId, measured_on: date, length_unit: unit, recorded_by: auth.user?.id };
    for (const f of MEASURE_FIELDS) if (vals[f.key]) row[f.key] = Number(vals[f.key]);
    if (!row.bmi) row.bmi = bmi(row.weight_kg as number, (row.height_cm as number) ?? (last?.height_cm as number));
    await supabase.from("measurements").insert(row);
    setBusy(false);
    setOpen(false);
    setVals({});
    onSaved?.();
    router.refresh();
  };
  return (
    <>
      <button className="btn-brand" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add measurement</button>
      <Modal open={open} onClose={() => setOpen(false)} title="New measurement" wide>
        <div className="flex flex-wrap gap-4">
          <div><label className="label" htmlFor="md">Date</label><input id="md" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label className="label" htmlFor="mu">Tape unit</label>
            <select id="mu" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}><option value="in">inches</option><option value="cm">cm</option></select>
          </div>
        </div>
        {(["body", "comp"] as const).map((g) => (
          <fieldset key={g} className="mt-5">
            <legend className="text-sm font-bold">{g === "body" ? "Body measurement" : "Body composition (from the scale)"}</legend>
            <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
              {MEASURE_FIELDS.filter((f) => f.group === g).map((f) => (
                <div key={f.key}>
                  <label className="text-xs text-muted" htmlFor={f.key}>{f.label} {unitLabel(f, unit) && `(${unitLabel(f, unit)})`}</label>
                  <input id={f.key} className="input" inputMode="decimal" value={vals[f.key] ?? ""} placeholder={last?.[f.key] != null ? String(last[f.key]) : ""} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} />
                </div>
              ))}
            </div>
          </fieldset>
        ))}
        <p className="mt-3 text-xs text-muted">Grey numbers show the last entry. BMI is worked out from height and weight if left empty.</p>
        <button className="btn-brand mt-5" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
      </Modal>
    </>
  );
}
