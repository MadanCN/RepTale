"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Search } from "lucide-react";

export type ExerciseLite = { id: string; name: string; image?: string | null; is_timed?: boolean };

export function ExercisePicker({ gymId, initialQuery = "", onPick, autoFocus }: { gymId: string; initialQuery?: string; onPick: (e: ExerciseLite) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState(initialQuery);
  const [results, setResults] = useState<ExerciseLite[]>([]);
  useEffect(() => {
    const t = setTimeout(async () => {
      if (q.trim().length < 2) return setResults([]);
      const supabase = createClient();
      const [{ data: fuzzy }, { data: plain }] = await Promise.all([
        supabase.rpc("match_exercises", { q, p_gym: gymId, max_results: 8 }),
        supabase.from("exercises").select("id, name").ilike("name", `%${q}%`).or(`gym_id.is.null,gym_id.eq.${gymId}`).limit(8),
      ]);
      const seen = new Set<string>();
      const merged = [...((fuzzy ?? []) as ExerciseLite[]), ...((plain ?? []) as ExerciseLite[])].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
      const { data: imgs } = await supabase.from("exercises").select("id, image_paths, is_timed").in("id", merged.map((m) => m.id));
      const im = new Map((imgs ?? []).map((i) => [i.id, i]));
      setResults(merged.slice(0, 10).map((m) => ({ ...m, image: im.get(m.id)?.image_paths?.[0] ?? null, is_timed: im.get(m.id)?.is_timed })));
    }, 220);
    return () => clearTimeout(t);
  }, [q, gymId]);
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" aria-hidden />
        <input autoFocus={autoFocus} className="input pl-9" placeholder="Search exercises, e.g. incline db press" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" />
      </div>
      <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto">
        {results.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onPick(r)} className="flex w-full items-center gap-3 px-1 py-2 text-left text-sm hover:bg-paper">
              {r.image ? <img src={r.image} alt="" className="h-10 w-10 rounded object-cover" loading="lazy" /> : <span className="h-10 w-10 rounded bg-paper" />}
              {r.name}
            </button>
          </li>
        ))}
        {q.length >= 2 && !results.length && <li className="py-3 text-sm text-muted">No match. Try another word.</li>}
      </ul>
    </div>
  );
}
