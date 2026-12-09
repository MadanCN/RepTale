import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { ImportFlow } from "./ImportFlow";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  const { member } = await searchParams;
  const ctx = await requireGym();
  const supabase = await createClient();
  const { data } = await supabase.from("gym_members").select("user_id, profile:profiles!inner(full_name, phone)").eq("gym_id", ctx.gym.id).eq("role", "member").eq("active", true);
  const members = ((data ?? []) as unknown as { user_id: string; profile: { full_name: string; phone: string | null } }[])
    .map((m) => ({ id: m.user_id, name: m.profile.full_name, phone: m.profile.phone ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div>
      <h1 className="h1">Photo import</h1>
      <p className="mt-1 max-w-2xl text-muted">Photograph a handwritten workout card or a measurement sheet. Reptale reads it, matches every exercise to the library, and shows you a draft. Check it, then confirm.</p>
      <ImportFlow gymId={ctx.gym.id} members={members} defaultMember={member ?? ""} />
    </div>
  );
}
