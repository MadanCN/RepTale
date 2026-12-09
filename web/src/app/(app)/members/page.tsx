import Link from "next/link";
import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { addDays, daysBetween, fmtDate, todayISO } from "@/lib/dates";
import { displayPhone } from "@/lib/login";
import { UserPlus, Search } from "lucide-react";

export default async function Members({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string }> }) {
  const { q = "", filter = "all" } = await searchParams;
  const ctx = await requireGym();
  const supabase = await createClient();
  const today = todayISO();
  const [{ data: rows }, { data: att }, { data: ms }, { data: staff }] = await Promise.all([
    supabase.from("gym_members").select("user_id, trainer_id, joined_at, profile:profiles!inner(full_name, phone)").eq("gym_id", ctx.gym.id).eq("role", "member").eq("active", true),
    supabase.from("attendance").select("member_id, attended_on").eq("gym_id", ctx.gym.id).gte("attended_on", addDays(today, -60)),
    supabase.from("memberships").select("member_id, ends_on, package_name").eq("gym_id", ctx.gym.id).eq("status", "active"),
    supabase.from("gym_members").select("user_id, profile:profiles!inner(full_name)").eq("gym_id", ctx.gym.id).in("role", ["owner", "trainer"]),
  ]);
  type R = { user_id: string; trainer_id: string | null; joined_at: string; profile: { full_name: string; phone: string | null } };
  const trainerName = new Map(((staff ?? []) as unknown as { user_id: string; profile: { full_name: string } }[]).map((s) => [s.user_id, s.profile.full_name]));
  const last = new Map<string, string>();
  const visits30 = new Map<string, number>();
  for (const a of att ?? []) {
    if (!last.has(a.member_id) || last.get(a.member_id)! < a.attended_on) last.set(a.member_id, a.attended_on);
    if (a.attended_on >= addDays(today, -29)) visits30.set(a.member_id, (visits30.get(a.member_id) ?? 0) + 1);
  }
  const ends = new Map<string, { ends_on: string; package_name: string }>();
  for (const m of ms ?? []) if (!ends.has(m.member_id) || ends.get(m.member_id)!.ends_on < m.ends_on) ends.set(m.member_id, m);

  let list = (rows ?? []) as unknown as R[];
  if (ctx.role === "trainer" && filter === "mine") list = list.filter((r) => r.trainer_id === ctx.userId);
  if (filter === "inactive") list = list.filter((r) => !last.get(r.user_id) || daysBetween(last.get(r.user_id)!, today) >= 5);
  if (filter === "renewal") list = list.filter((r) => ends.get(r.user_id) && ends.get(r.user_id)!.ends_on <= addDays(today, 7));
  if (q) list = list.filter((r) => `${r.profile.full_name} ${r.profile.phone ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  list.sort((a, b) => a.profile.full_name.localeCompare(b.profile.full_name));

  const filters = [
    ["all", "All"],
    ...(ctx.role === "trainer" ? [["mine", "My members"]] : []),
    ["inactive", "Not training"],
    ["renewal", "Renewal due"],
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Members <span className="text-muted">({(rows ?? []).length})</span></h1>
        <Link href="/members/new" className="btn-brand"><UserPlus className="h-4 w-4" /> Add member</Link>
      </div>
      <form className="mt-5 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" aria-hidden />
          <input name="q" defaultValue={q} placeholder="Search name or phone" className="input pl-9" aria-label="Search members" />
          <input type="hidden" name="filter" value={filter} />
        </div>
        {filters.map(([k, label]) => (
          <Link key={k} href={`/members?filter=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`chip px-3 py-1.5 ${filter === k ? "bg-ink text-white" : "bg-white border border-line"}`}>{label}</Link>
        ))}
      </form>
      <div className="card mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted">
            <tr className="border-b border-line">
              <th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Trainer</th><th className="p-3">Last visit</th><th className="p-3">Visits (30d)</th><th className="p-3">Membership</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const l = last.get(r.user_id);
              const gap = l ? daysBetween(l, today) : null;
              const e = ends.get(r.user_id);
              return (
                <tr key={r.user_id} className="border-b border-line last:border-0 hover:bg-paper">
                  <td className="p-3 font-semibold"><Link href={`/members/${r.user_id}`} className="hover:underline">{r.profile.full_name || "Member"}</Link></td>
                  <td className="p-3 tabular-nums text-muted">{displayPhone(r.profile.phone)}</td>
                  <td className="p-3">{(r.trainer_id && trainerName.get(r.trainer_id)) || <span className="text-muted">—</span>}</td>
                  <td className="p-3">{l ? <span className={gap! >= 5 ? "text-bad" : ""}>{gap === 0 ? "Today" : `${gap}d ago`}</span> : <span className="text-muted">Never</span>}</td>
                  <td className="p-3 tabular-nums">{visits30.get(r.user_id) ?? 0}</td>
                  <td className="p-3">{e ? <span className={e.ends_on < today ? "text-bad" : e.ends_on <= addDays(today, 7) ? "text-warn" : ""}>{e.package_name} · till {fmtDate(e.ends_on)}</span> : <span className="text-muted">None</span>}</td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={6} className="p-6 text-center text-muted">No members match.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
