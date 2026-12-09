"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function CreateGym() {
  const router = useRouter();
  const [f, setF] = useState({ gym_name: "", city: "", owner_name: "", owner_login: "", owner_password: String(Math.floor(10000000 + Math.random() * 90000000)) });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  return (
    <form className="mt-3 space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const { data, error } = await createClient().functions.invoke("manage-users", { body: { action: "create_gym", ...f, owner_phone: f.owner_login.includes("@") ? null : f.owner_login } });
      setBusy(false);
      if (error || data?.error) return setMsg(data?.error ?? "Could not create the gym.");
      setMsg(`Created. Owner signs in with ${f.owner_login} and password ${f.owner_password}.`);
      router.refresh();
    }}>
      <div><label className="label" htmlFor="gn">Gym name</label><input id="gn" className="input" required value={f.gym_name} onChange={set("gym_name")} /></div>
      <div><label className="label" htmlFor="gc">City</label><input id="gc" className="input" value={f.city} onChange={set("city")} /></div>
      <div><label className="label" htmlFor="on">Owner name</label><input id="on" className="input" required value={f.owner_name} onChange={set("owner_name")} /></div>
      <div><label className="label" htmlFor="ol">Owner phone or email</label><input id="ol" className="input" required value={f.owner_login} onChange={set("owner_login")} /></div>
      <div><label className="label" htmlFor="op">Starting password</label><input id="op" className="input font-mono" required minLength={6} value={f.owner_password} onChange={set("owner_password")} /></div>
      {msg && <p className="rounded-lg bg-paper p-3 text-sm">{msg}</p>}
      <button className="btn-brand w-full" disabled={busy}>{busy ? "Creating…" : "Create gym"}</button>
    </form>
  );
}

export function GymStatusToggle({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const active = status === "active";
  return (
    <button className={`chip ${active ? "bg-green-100 text-ok" : "bg-red-100 text-bad"}`} title="Click to change" onClick={async () => {
      if (!confirm(active ? "Suspend this gym? Its staff can still sign in but you'll see it as suspended." : "Reactivate this gym?")) return;
      await createClient().from("gyms").update({ status: active ? "suspended" : "active" }).eq("id", id);
      router.refresh();
    }}>{status}</button>
  );
}
