import { requireGym } from "@/lib/gym";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";
import { NewPersonForm } from "./NewPersonForm";

export default async function NewMember() {
  const ctx = await requireGym();
  const supabase = await createClient();
  const [{ data: staff }, { data: plans }] = await Promise.all([
    supabase.from("gym_members").select("user_id, role, profile:profiles!inner(full_name)").eq("gym_id", ctx.gym.id).in("role", ["owner", "trainer"]).eq("active", true),
    supabase.from("plans").select("id, name, is_template").eq("gym_id", ctx.gym.id).order("created_at", { ascending: false }),
  ]);
  const trainers = ((staff ?? []) as unknown as { user_id: string; role: string; profile: { full_name: string } }[]).map((s) => ({ id: s.user_id, name: s.profile.full_name || s.role }));
  return (
    <div className="max-w-2xl">
      <h1 className="h1">Add a member</h1>
      <p className="mt-1 text-muted">They sign in to the Reptale app with their phone number and the PIN below.</p>
      <NewPersonForm gymId={ctx.gym.id} role="member" trainers={trainers} defaultTrainer={ctx.role === "trainer" ? ctx.userId : ""} plans={plans ?? []} today={todayISO()} />
    </div>
  );
}
