import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

const MUSCLES = ["chest", "lats", "middle back", "lower back", "shoulders", "biceps", "triceps", "forearms", "abdominals", "quadriceps", "hamstrings", "glutes", "calves", "traps", "neck", "adductors", "abductors"];

export default async function Exercises({ searchParams }: { searchParams: Promise<{ q?: string; muscle?: string; id?: string }> }) {
  const { q = "", muscle = "", id } = await searchParams;
  const ctx = await requireGym();
  const supabase = await createClient();
  let query = supabase.from("exercises").select("id, name, equipment, level, primary_muscles, image_paths").or(`gym_id.is.null,gym_id.eq.${ctx.gym.id}`).order("name").limit(60);
  if (q) query = query.ilike("name", `%${q}%`);
  if (muscle) query = query.contains("primary_muscles", [muscle]);
  const [{ data: list }, { data: one }] = await Promise.all([
    query,
    id ? supabase.from("exercises").select("*").eq("id", id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return (
    <div>
      <h1 className="h1">Exercise library</h1>
      <p className="mt-1 text-sm text-muted">880+ exercises with photos and step-by-step instructions. Source: free-exercise-db (public domain).</p>
      <form className="mt-5 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search" className="input max-w-xs" aria-label="Search exercises" />
        <select name="muscle" defaultValue={muscle} className="input max-w-[200px]" aria-label="Muscle">
          <option value="">All muscles</option>
          {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <button className="btn-primary">Filter</button>
      </form>
      {one && (
        <section className="card mt-6 grid gap-6 p-5 md:grid-cols-2">
          <div className="grid grid-cols-2 gap-2">{one.image_paths.map((p: string) => <img key={p} src={p} alt={`${one.name} position`} className="w-full rounded-lg" />)}</div>
          <div>
            <h2 className="text-xl font-bold">{one.name}</h2>
            <p className="mt-1 text-sm capitalize text-muted">{[one.equipment, one.level, ...one.primary_muscles].filter(Boolean).join(" · ")}</p>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">{one.instructions.map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>
          </div>
        </section>
      )}
      <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
        {(list ?? []).map((e) => (
          <li key={e.id}>
            <Link href={`/exercises?id=${e.id}${q ? `&q=${encodeURIComponent(q)}` : ""}${muscle ? `&muscle=${muscle}` : ""}`} className="card block overflow-hidden hover:shadow-md">
              {e.image_paths?.[0] ? <img src={e.image_paths[0]} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] bg-paper" />}
              <div className="p-3"><p className="text-sm font-semibold leading-tight">{e.name}</p><p className="mt-1 text-xs capitalize text-muted">{e.primary_muscles.join(", ")}</p></div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
