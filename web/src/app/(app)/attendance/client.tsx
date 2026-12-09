"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Check } from "lucide-react";

export function QuickCheckIn({ gymId, people }: { gymId: string; people: { id: string; name: string; phone: string; inToday: boolean }[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const hits = q.length >= 2 ? people.filter((p) => `${p.name} ${p.phone}`.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  return (
    <div className="mt-3">
      <input className="input" placeholder="Name or last 4 digits of phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find member to check in" />
      <ul className="mt-2 space-y-1">
        {hits.map((p) => (
          <li key={p.id} className="flex items-center justify-between rounded-lg bg-paper px-3 py-2 text-sm">
            {p.name}
            {p.inToday ? <span className="flex items-center gap-1 text-ok"><Check className="h-4 w-4" /> In</span> : (
              <button className="btn-primary px-3 py-1" onClick={async () => { await createClient().from("attendance").insert({ gym_id: gymId, member_id: p.id }); setQ(""); router.refresh(); }}>Check in</button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
