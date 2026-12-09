// manage-users: creates gyms and people. Runs with the service role so it can create auth users,
// but every action first checks the caller's role through the database.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Members log in with phone + PIN. Phones map to a synthetic email so no SMS provider is needed.
export function loginEmail(phoneOrEmail: string) {
  const v = phoneOrEmail.trim().toLowerCase();
  if (v.includes("@")) return v;
  let digits = v.replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits; // default India
  return `p${digits}@users.reptale.app`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const body = await req.json();
    const action = body.action as string;

    // One-time bootstrap: create the first platform admin while none exist.
    if (action === "bootstrap_admin") {
      const { count } = await admin.from("platform_admins").select("*", { count: "exact", head: true });
      if ((count ?? 0) > 0) return json({ error: "Already bootstrapped" }, 403);
      const u = await createUser(admin, body.login, body.password, body.full_name);
      if ("error" in u) return json(u, 400);
      await admin.from("platform_admins").insert({ user_id: u.id });
      return json({ ok: true, user_id: u.id });
    }

    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: me } = await admin.auth.getUser(token);
    if (!me?.user) return json({ error: "Not signed in" }, 401);
    const callerId = me.user.id;

    const isAdmin = !!(await admin.from("platform_admins").select("user_id").eq("user_id", callerId).maybeSingle()).data;
    const roleIn = async (gymId: string) =>
      (await admin.from("gym_members").select("role").eq("gym_id", gymId).eq("user_id", callerId).eq("active", true).maybeSingle()).data?.role as string | undefined;

    if (action === "create_gym") {
      if (!isAdmin) return json({ error: "Only platform admins can create gyms" }, 403);
      const { data: gym, error } = await admin.from("gyms").insert({ name: body.gym_name, city: body.city ?? null }).select().single();
      if (error) return json({ error: error.message }, 400);
      const u = await createUser(admin, body.owner_login, body.owner_password, body.owner_name, body.owner_phone);
      if ("error" in u) return json(u, 400);
      await admin.from("gym_members").upsert({ gym_id: gym.id, user_id: u.id, role: "owner" });
      return json({ ok: true, gym_id: gym.id, owner_id: u.id });
    }

    if (action === "create_person") {
      const gymId = body.gym_id as string;
      const role = body.role as "trainer" | "member" | "owner";
      const myRole = isAdmin ? "owner" : await roleIn(gymId);
      const allowed = myRole === "owner" || (myRole === "trainer" && role === "member");
      if (!allowed) return json({ error: "You can't add this person" }, 403);
      const u = await createUser(admin, body.login, body.password, body.full_name, body.phone);
      if ("error" in u) return json(u, 400);
      const { error } = await admin.from("gym_members").upsert({
        gym_id: gymId, user_id: u.id, role, trainer_id: role === "member" ? (body.trainer_id ?? (myRole === "trainer" ? callerId : null)) : null, active: true,
      });
      if (error) return json({ error: error.message }, 400);
      if (body.profile) await admin.from("profiles").update(body.profile).eq("id", u.id);
      return json({ ok: true, user_id: u.id, existing: u.existing });
    }

    if (action === "reset_pin") {
      const gymId = body.gym_id as string;
      const myRole = isAdmin ? "owner" : await roleIn(gymId);
      const target = (await admin.from("gym_members").select("role").eq("gym_id", gymId).eq("user_id", body.user_id).maybeSingle()).data;
      if (!target) return json({ error: "Person not in this gym" }, 404);
      const allowed = myRole === "owner" || (myRole === "trainer" && target.role === "member");
      if (!allowed) return json({ error: "Not allowed" }, 403);
      const { error } = await admin.auth.admin.updateUserById(body.user_id, { password: body.password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

async function createUser(admin: any, login: string, password: string, fullName: string, phone?: string) {
  if (!login || !password || password.length < 6) return { error: "Login and a PIN of at least 6 digits are required" };
  const email = loginEmail(login);
  const digits = login.includes("@") ? (phone ?? null) : login.replace(/\D/g, "");
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: fullName ?? "" },
  });
  if (error) {
    // Already exists: find and reuse (person joining a second gym)
    const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const found = list?.users?.find((x: any) => x.email === email);
    if (found) return { id: found.id as string, existing: true };
    return { error: error.message };
  }
  await admin.from("profiles").upsert({ id: data.user.id, full_name: fullName ?? "", phone: digits });
  return { id: data.user.id as string, existing: false };
}
