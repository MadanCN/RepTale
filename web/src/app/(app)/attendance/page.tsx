import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmtDate, todayISO } from "@/lib/dates";
import { QuickCheckIn } from "./client";
import Link from "next/link";

export default async function Attendance() {
  const ctx = await requireGym();
  const supabase = await createClient();
  const today = todayISO();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const [{ data: roster }, { data: att }] = await Promise.all([
    supabase.from("gym_members").select("user_id, profile:profiles!inner(full_name, phone)").eq("gym_id", ctx.gym.id).eq("role", "member").eq("active", true),
    supabase.from("attendance").select("member_id, attended_on, checked_in_at").eq("gym_id", ctx.gym.id).gte("attended_on", days[0]),
  ]);
  const people = ((roster ?? []) as unknown as { user_id: string; profile: { full_name: string; phone: string | null } }[]).sort((a, b) => a.profile.full_name.localeCompare(b.profile.full_name));
  const set = new Set((att ?? []).map((a) => `${a.member_id}|${a.attended_on}`));
  const todays = (att ?? []).filter((a) => a.attended_on === today).sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at));
  const name = new Map(people.map((p) => [p.user_id, p.profile.full_name]));
  return (
    <div>
      <h1 className="h1">Attendance</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-1">
          <h2 className="font-bold">Check someone in</h2>
          <QuickCheckIn gymId={ctx.gym.id} people={people.map((p) => ({ id: p.user_id, name: p.profile.full_name, phone: p.profile.phone ?? "", inToday: set.has(`${p.user_id}|${today}`) }))} />
          <h2 className="mt-6 font-bold">Today ({todays.length})</h2>
          <ul className="mt-2 divide-y divide-line text-sm">
            {todays.map((a) => <li key={a.member_id} className="flex justify-between py-2"><span>{name.get(a.member_id) ?? "Member"}</span><span className="text-muted">{new Date(a.checked_in_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}</span></li>)}
            {!todays.length && <li className="py-2 text-muted">Nobody yet. Members can also check in from their app.</li>}
          </ul>
        </section>
        <section className="card overflow-x-auto p-5 lg:col-span-2">
          <h2 className="font-bold">Last 14 days</h2>
          <table className="mt-3 text-xs">
            <thead><tr><th className="p-1 text-left">Member</th>{days.map((d) => <th key={d} className="p-1 font-normal text-muted">{fmtDate(d).split(" ")[0]}</th>)}<th className="p-1">Total</th></tr></thead>
            <tbody>
              {people.map((p) => {
                const total = days.filter((d) => set.has(`${p.user_id}|${d}`)).length;
                return (
                  <tr key={p.user_id} className="border-t border-line">
                    <td className="whitespace-nowrap p-1 pr-3 text-sm"><Link href={`/members/${p.user_id}`} className="hover:underline">{p.profile.full_name}</Link></td>
                    {days.map((d) => <td key={d} className="p-1"><span className={`block h-5 w-5 rounded ${set.has(`${p.user_id}|${d}`) ? "bg-brand" : "bg-paper"}`} title={`${fmtDate(d)}: ${set.has(`${p.user_id}|${d}`) ? "present" : "absent"}`} /></td>)}
                    <td className="p-1 text-center text-sm font-semibold tabular-nums">{total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
