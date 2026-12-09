import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

export type Role = "owner" | "trainer" | "member";

export type GymContext = {
  userId: string;
  fullName: string;
  isAdmin: boolean;
  gym: { id: string; name: string; city: string | null } | null;
  role: Role | null;
  gyms: { id: string; name: string; role: Role }[];
};

export async function getContext(): Promise<GymContext> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const userId = auth.user.id;
  const [{ data: memberships }, { data: profile }, { data: isAdmin }] = await Promise.all([
    supabase.from("gym_members").select("role, gym:gyms(id, name, city)").eq("user_id", userId).eq("active", true),
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    supabase.rpc("is_platform_admin"),
  ]);
  type Row = { role: Role; gym: { id: string; name: string; city: string | null } | null };
  const rows = ((memberships ?? []) as unknown as Row[]).filter((r) => r.gym && r.role !== "member");
  const gyms = rows.map((r) => ({ id: r.gym!.id, name: r.gym!.name, role: r.role }));
  const cookieStore = await cookies();
  const chosen = cookieStore.get("gym_id")?.value;
  const current = rows.find((r) => r.gym!.id === chosen) ?? rows[0];
  return {
    userId,
    fullName: profile?.full_name ?? "",
    isAdmin: !!isAdmin,
    gym: current?.gym ?? null,
    role: current?.role ?? null,
    gyms,
  };
}

export async function requireGym() {
  const ctx = await getContext();
  if (!ctx.gym) redirect(ctx.isAdmin ? "/admin" : "/no-gym");
  return ctx as GymContext & { gym: NonNullable<GymContext["gym"]>; role: Role };
}
