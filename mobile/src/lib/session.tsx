import { createContext, useContext, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type Me = { userId: string; name: string; gymId: string | null; gymName: string | null; trainerName: string | null };
type Ctx = { session: Session | null; me: Me | null; ready: boolean; refreshMe: () => Promise<void> };
const AuthCtx = createContext<Ctx>({ session: null, me: null, ready: false, refreshMe: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);

  async function loadMe(s: Session | null) {
    if (!s) return setMe(null);
    const uid = s.user.id;
    const [{ data: profile }, { data: gm }] = await Promise.all([
      supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle(),
      supabase.from("gym_members").select("gym_id, trainer_id, gym:gyms(name)").eq("user_id", uid).eq("active", true).limit(1).maybeSingle(),
    ]);
    let trainerName: string | null = null;
    const g = gm as unknown as { gym_id: string; trainer_id: string | null; gym: { name: string } | null } | null;
    if (g?.trainer_id) {
      const { data: t } = await supabase.from("profiles").select("full_name").eq("id", g.trainer_id).maybeSingle();
      trainerName = t?.full_name ?? null;
    }
    setMe({ userId: uid, name: profile?.full_name ?? "", gymId: g?.gym_id ?? null, gymName: g?.gym?.name ?? null, trainerName });
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadMe(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      loadMe(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return <AuthCtx.Provider value={{ session, me, ready, refreshMe: () => loadMe(session) }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
