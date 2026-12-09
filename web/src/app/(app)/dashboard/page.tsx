import Link from "next/link";
import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { addDays, daysBetween, fmtDate, todayISO } from "@/lib/dates";
import { BarSeries } from "@/components/Charts";
import { AlertTriangle, CalendarClock, Camera, UserPlus } from "lucide-react";

export default async function Dashboard() {
  const ctx = await requireGym();
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const today = todayISO();
  const from = addDays(today, -27);

  const [{ data: members }, { data: att }, { data: renewals }, { data: recent }] = await Promise.all([
    supabase.from("gym_members").select("user_id, trainer_id, profile:profiles!inner(full_name, phone)").eq("gym_id", gymId).eq("role", "member").eq("active", true),
    supabase.from("attendance").select("member_id, attended_on").eq("gym_id", gymId).gte("attended_on", from),
    supabase.from("memberships").select("id, member_id, package_name, ends_on, status").eq("gym_id", gymId).eq("status", "active").lte("ends_on", addDays(today, 7)).order("ends_on"),
    supabase.from("workout_sessions").select("id, member_id, title, started_at, ended_at").eq("gym_id", gymId).order("started_at", { ascending: false }).limit(6),
  ]);

  type M = { user_id: string; trainer_id: string | null; profile: { full_name: string; phone: string | null } };
  const roster = (members ?? []) as unknown as M[];
  const names = new Map(roster.map((m) => [m.user_id, m.profile.full_name || "Member"]));
  const scoped = ctx.role === "trainer" ? roster.filter((m) => m.trainer_id === ctx.userId) : roster;

  const lastVisit = new Map<string, string>();
  for (const a of att ?? []) if (!lastVisit.has(a.member_id) || lastVisit.get(a.member_id)! < a.attended_on) lastVisit.set(a.member_id, a.attended_on);
  const todayCount = (att ?? []).filter((a) => a.attended_on === today).length;
  const atRisk = scoped
    .map((m) => ({ ...m, last: lastVisit.get(m.user_id) }))
    .filter((m) => !m.last || daysBetween(m.last, today) >= 5)
    .sort((a, b) => (a.last ?? "").localeCompare(b.last ?? ""));

  const series = Array.from({ length: 28 }, (_, i) => {
    const d = addDays(from, i);
    return { day: fmtDate(d), visits: (att ?? []).filter((a) => a.attended_on === d).length };
  });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="h1">Good {greeting()}, {ctx.fullName.split(" ")[0] || "coach"}</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/import" className="btn-brand"><Camera className="h-4 w-4" /> Import a card</Link>
          <Link href="/members/new" className="btn-ghost"><UserPlus className="h-4 w-4" /> Add member</Link>
        </div>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Key numbers">
        <Kpi label="Active members" value={roster.length} />
        <Kpi label="Checked in today" value={todayCount} />
        <Kpi label="Renewals due in 7 days" value={(renewals ?? []).length} tone={(renewals ?? []).length ? "warn" : undefined} />
        <Kpi label={ctx.role === "trainer" ? "Your members to nudge" : "Members to nudge"} value={atRisk.length} tone={atRisk.length ? "bad" : undefined} />
      </section>

      <section className="card mt-6 p-5">
        <h2 className="font-bold">Check-ins, last 4 weeks</h2>
        <BarSeries data={series} x="day" y="visits" label="Daily check-ins over the last 28 days" />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-bold"><AlertTriangle className="h-4 w-4 text-bad" /> Haven&apos;t trained in 5+ days</h2>
          <ul className="mt-3 divide-y divide-line">
            {atRisk.slice(0, 8).map((m) => (
              <li key={m.user_id} className="flex items-center justify-between py-2 text-sm">
                <Link href={`/members/${m.user_id}`} className="font-medium hover:underline">{m.profile.full_name || "Member"}</Link>
                <span className="text-muted">{m.last ? `last visit ${fmtDate(m.last)}` : "no visits yet"}</span>
              </li>
            ))}
            {!atRisk.length && <li className="py-2 text-sm text-muted">Everyone has trained in the last 5 days.</li>}
          </ul>
        </section>
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-bold"><CalendarClock className="h-4 w-4 text-warn" /> Renewals due</h2>
          <ul className="mt-3 divide-y divide-line">
            {(renewals ?? []).map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2 text-sm">
                <Link href={`/members/${r.member_id}`} className="font-medium hover:underline">{names.get(r.member_id) ?? "Member"}</Link>
                <span className={r.ends_on < today ? "text-bad" : "text-muted"}>
                  {r.package_name} · {r.ends_on < today ? "expired" : "ends"} {fmtDate(r.ends_on)}
                </span>
              </li>
            ))}
            {!(renewals ?? []).length && <li className="py-2 text-sm text-muted">No renewals due this week.</li>}
          </ul>
        </section>
      </div>

      <section className="card mt-6 p-5">
        <h2 className="font-bold">Latest workouts</h2>
        <ul className="mt-3 divide-y divide-line">
          {(recent ?? []).map((w) => (
            <li key={w.id} className="flex items-center justify-between py-2 text-sm">
              <span><Link href={`/members/${w.member_id}`} className="font-medium hover:underline">{names.get(w.member_id) ?? "Member"}</Link> · {w.title}</span>
              <span className="text-muted">{fmtDate(w.started_at.slice(0, 10))}{w.ended_at ? ` · ${Math.round((+new Date(w.ended_at) - +new Date(w.started_at)) / 60000)} min` : ""}</span>
            </li>
          ))}
          {!(recent ?? []).length && <li className="py-2 text-sm text-muted">No workouts logged yet.</li>}
        </ul>
      </section>
    </div>
  );
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

function Kpi({ label, value, tone }: { label: string; value: number; tone?: "warn" | "bad" }) {
  const color = tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-ink";
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={`kpi mt-1 ${color}`}>{value}</p>
    </div>
  );
}
