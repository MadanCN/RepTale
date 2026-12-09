import { redirect } from "next/navigation";
import { getContext } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmtDateLong, todayISO } from "@/lib/dates";
import { CreateGym, GymStatusToggle } from "./client";

export default async function Admin() {
  const ctx = await getContext();
  if (!ctx.isAdmin) redirect("/dashboard");
  const supabase = await createClient();
  const since = addDays(todayISO(), -29);
  const [{ data: gyms }, { data: members }, { data: sessions }] = await Promise.all([
    supabase.from("gyms").select("*").order("created_at", { ascending: false }),
    supabase.from("gym_members").select("gym_id, role, active"),
    supabase.from("workout_sessions").select("gym_id, member_id").gte("started_at", since),
  ]);
  const by = (gid: string, role: string) => (members ?? []).filter((m) => m.gym_id === gid && m.role === role && m.active).length;
  const totalMembers = (members ?? []).filter((m) => m.role === "member" && m.active).length;
  const activeUsers = new Set((sessions ?? []).map((s) => s.member_id)).size;
  return (
    <div>
      <h1 className="h1">Super Admin</h1>
      <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Gyms", (gyms ?? []).length], ["Members", totalMembers], ["Members training (30d)", activeUsers], ["Workouts (30d)", (sessions ?? []).length]].map(([l, v]) => (
          <div key={String(l)} className="card p-4"><p className="text-xs font-semibold uppercase tracking-wide text-muted">{l}</p><p className="kpi mt-1">{v}</p></div>
        ))}
      </section>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card overflow-x-auto p-5 lg:col-span-2">
          <h2 className="font-bold">Gyms</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr><th className="p-2">Gym</th><th className="p-2">City</th><th className="p-2">Trainers</th><th className="p-2">Members</th><th className="p-2">Workouts (30d)</th><th className="p-2">Since</th><th className="p-2">Status</th></tr></thead>
            <tbody>
              {(gyms ?? []).map((g) => (
                <tr key={g.id} className="border-t border-line">
                  <td className="p-2 font-semibold">{g.name}</td><td className="p-2">{g.city}</td>
                  <td className="p-2 tabular-nums">{by(g.id, "trainer")}</td><td className="p-2 tabular-nums">{by(g.id, "member")}</td>
                  <td className="p-2 tabular-nums">{(sessions ?? []).filter((s) => s.gym_id === g.id).length}</td>
                  <td className="p-2 text-muted">{fmtDateLong(g.created_at.slice(0, 10))}</td>
                  <td className="p-2"><GymStatusToggle id={g.id} status={g.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card p-5"><h2 className="font-bold">Onboard a gym</h2><CreateGym /></section>
      </div>
    </div>
  );
}
