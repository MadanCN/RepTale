"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function switchGym(formData: FormData) {
  const id = String(formData.get("gym_id") ?? "");
  (await cookies()).set("gym_id", id, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
