"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Copy, Check } from "lucide-react";

const randomPin = () => String(Math.floor(100000 + Math.random() * 900000));
const addMonths = (iso: string, m: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + m);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

export function NewPersonForm({
  gymId, role, trainers = [], defaultTrainer = "", plans = [], today,
}: {
  gymId: string; role: "member" | "trainer"; trainers?: { id: string; name: string }[]; defaultTrainer?: string;
  plans?: { id: string; name: string; is_template: boolean }[]; today: string;
}) {
  const router = useRouter();
  const [f, setF] = useState({
    full_name: "", phone: "", pin: randomPin(), gender: "", date_of_birth: "", trainer_id: defaultTrainer,
    package_name: "1 month", months: 1, starts_on: today, fee: "", plan_id: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ id: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const set = (k: keyof typeof f, v: string | number) => setF((s) => ({ ...s, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const supabase = createClient();
    const phone = f.phone.replace(/\D/g, "");
    if (phone.length < 10) { setBusy(false); return setError("Enter a 10-digit phone number."); }
    const { data, error } = await supabase.functions.invoke("manage-users", {
      body: {
        action: "create_person", gym_id: gymId, role, login: phone, password: f.pin, full_name: f.full_name, phone,
        trainer_id: role === "member" ? f.trainer_id || null : null,
        profile: { gender: f.gender || null, date_of_birth: f.date_of_birth || null },
      },
    });
    if (error || data?.error) { setBusy(false); return setError(data?.error ?? "Could not add this person. Try again."); }
    const userId = data.user_id as string;
    if (role === "member") {
      const ends = addMonths(f.starts_on, Number(f.months));
      await supabase.from("memberships").insert({ gym_id: gymId, member_id: userId, package_name: f.package_name, starts_on: f.starts_on, ends_on: ends, fee_amount: f.fee ? Number(f.fee) : null });
      if (f.plan_id) {
        const { data: auth } = await supabase.auth.getUser();
        await supabase.from("plan_assignments").insert({ gym_id: gymId, plan_id: f.plan_id, member_id: userId, assigned_by: auth.user?.id, starts_on: f.starts_on, ends_on: ends });
      }
    }
    setBusy(false);
    setDone({ id: userId });
  }

  if (done) {
    const msg = `Welcome to Reptale! Sign in with your phone number ${f.phone} and PIN ${f.pin}.`;
    return (
      <div className="card mt-6 p-6">
        <h2 className="text-lg font-bold">{f.full_name} is added</h2>
        <p className="mt-2 text-sm text-muted">Share these sign-in details with them (for example on WhatsApp):</p>
        <div className="mt-4 rounded-lg bg-paper p-4 font-mono text-sm">{msg}</div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => { navigator.clipboard.writeText(msg); setCopied(true); }}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy message"}
          </button>
          <a className="btn-ghost" href={`https://wa.me/91${f.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
          <button className="btn-primary" onClick={() => router.push(role === "member" ? `/members/${done.id}` : "/team")}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card mt-6 grid gap-4 p-6 md:grid-cols-2">
      <div className="md:col-span-2">
        <label className="label" htmlFor="n">Full name</label>
        <input id="n" className="input" required value={f.full_name} onChange={(e) => set("full_name", e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="p">Phone number</label>
        <input id="p" className="input" required inputMode="tel" placeholder="98765 43210" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="pin">6-digit PIN</label>
        <input id="pin" className="input font-mono" required pattern="\d{6}" value={f.pin} onChange={(e) => set("pin", e.target.value)} />
      </div>
      {role === "member" && (
        <>
          <div>
            <label className="label" htmlFor="g">Gender</label>
            <select id="g" className="input" value={f.gender} onChange={(e) => set("gender", e.target.value)}>
              <option value="">Prefer not to say</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="dob">Date of birth</label>
            <input id="dob" type="date" className="input" value={f.date_of_birth} onChange={(e) => set("date_of_birth", e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="t">Trainer</label>
            <select id="t" className="input" value={f.trainer_id} onChange={(e) => set("trainer_id", e.target.value)}>
              <option value="">No trainer yet</option>
              {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <fieldset className="grid gap-4 border-t border-line pt-4 md:col-span-2 md:grid-cols-3">
            <legend className="sr-only">Membership</legend>
            <div>
              <label className="label" htmlFor="pk">Package</label>
              <select id="pk" className="input" value={f.months} onChange={(e) => { const m = Number(e.target.value); setF((s) => ({ ...s, months: m, package_name: m === 12 ? "1 year" : `${m} month${m > 1 ? "s" : ""}` })); }}>
                {[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m === 12 ? "1 year" : `${m} month${m > 1 ? "s" : ""}`}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="sd">Starts on</label>
              <input id="sd" type="date" className="input" value={f.starts_on} onChange={(e) => set("starts_on", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="fee">Fee (₹)</label>
              <input id="fee" className="input" inputMode="numeric" value={f.fee} onChange={(e) => set("fee", e.target.value)} />
            </div>
          </fieldset>
          <div className="md:col-span-2">
            <label className="label" htmlFor="plan">Workout plan (optional)</label>
            <select id="plan" className="input" value={f.plan_id} onChange={(e) => set("plan_id", e.target.value)}>
              <option value="">Assign later</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_template ? " (template)" : ""}</option>)}
            </select>
          </div>
        </>
      )}
      {error && <p className="text-sm text-bad md:col-span-2" role="alert">{error}</p>}
      <div className="md:col-span-2">
        <button className="btn-brand" disabled={busy}>{busy ? "Adding…" : role === "member" ? "Add member" : "Add trainer"}</button>
      </div>
    </form>
  );
}
