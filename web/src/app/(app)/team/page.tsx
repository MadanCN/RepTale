import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { addDays, todayISO } from "@/lib/dates";
import { displayPhone } from "@/lib/login";
import { NewPersonForm } from "../members/new/NewPersonForm";

export default async function Team() {
  const ctx = await requireGym();
  if (ctx.role !== "owner") redirect("/dashboard");
  const supabase = await createClient();
  const today = todayISO();
  const [{ data: staff }, { data: members }, { data: att }, { data: sessions }] = await Promise.all([
    supabase.from("gym_members").select("user_id, role, profile:profiles!inner(full_name, phone)").eq("gym_id", ctx.gym.id).in("role", ["owner", "trainer"]).eq("active", true),
    supabase.from("gym_members").select("user_id, trainer_id").eq("gym_id", ctx.gym.id).eq("role", "member").eq("active", true),
    supabase.from("attendance").select("member_id, attended_on").eq("gym_id", ctx.gym.id).gte("attended_on", addDays(today, -29)),
    supabase.from("workout_sessions").select("member_id").eq("gym_id", ctx.gym.id).gte("started_at", addDays(today, -29)),
  ]);
  const people = (staff ?? []) as unknown as { user_id: string; role: string; profile: { full_name: string; phone: string | null } }[];
  const stats = people.map((s) => {
    const mine = (members ?? []).filter((m) => m.trainer_id === s.user_id).map((m) => m.user_id);
    const set = new Set(mine);
    const visits = (att ?? []).filter((a) => set.has(a.member_id)).length;
    const active = new Set((att ?? []).filter((a) => set.has(a.member_id)).map((a) => a.member_id)).size;
    const logged = (sessions ?? []).filter((x) => set.has(x.member_id)).length;
    return { ...s, members: mine.length, visits, activeRate: mine.length ? Math.round((active / mine.length) * 100) : 0, logged };
  });
  return (
    <div>
      <h1 className="h1">Trainers</h1>
      <div className="card mt-6 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Members</th><th className="p-3">Active (30d)</th><th className="p-3">Visits (30d)</th><th className="p-3">Workouts logged (30d)</th></tr></thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.user_id} className="border-b border-line last:border-0">
                <td className="p-3 font-semibold">{s.profile.full_name} {s.role === "owner" && <span className="chip ml-1 bg-paper text-muted">owner</span>}</td>
                <td className="p-3 text-muted">{displayPhone(s.profile.phone)}</td>
                <td className="p-3 tabular-nums">{s.members}</td>
                <td className="p-3 tabular-nums"><span className={s.activeRate >= 70 ? "text-ok" : s.activeRate >= 40 ? "text-warn" : s.members ? "text-bad" : ""}>{s.members ? `${s.activeRate}%` : "—"}</span></td>
                <td className="p-3 tabular-nums">{s.visits}</td>
                <td className="p-3 tabular-nums">{s.logged}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mt-10 text-lg font-bold">Add a trainer</h2>
      <p className="text-sm text-muted">Trainers can add members, build plans and record measurements. Only owners can add trainers.</p>
      <div className="max-w-2xl"><NewPersonForm gymId={ctx.gym.id} role="trainer" today={today} /></div>
    </div>
  );
}
