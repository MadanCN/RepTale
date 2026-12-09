import { useCallback, useState } from "react";
import { Alert, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { Button, Card, Chip, Loading, T } from "@/ui/kit";
import { C, S } from "@/ui/theme";

type Membership = { package_name: string; starts_on: string; ends_on: string; status: string };

export default function Me() {
  const { me, session } = useAuth();
  const router = useRouter();
  const [m, setM] = useState<Membership | null | undefined>(undefined);
  const [phone, setPhone] = useState<string | null>(null);
  const [total, setTotal] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!me) return;
    supabase.from("memberships").select("package_name, starts_on, ends_on, status").eq("member_id", me.userId).order("ends_on", { ascending: false }).limit(1).maybeSingle().then(({ data }) => setM(data));
    supabase.from("profiles").select("phone").eq("id", me.userId).maybeSingle().then(({ data }) => setPhone(data?.phone ?? null));
    supabase.from("workout_sessions").select("id", { count: "exact", head: true }).eq("member_id", me.userId).then(({ count }) => setTotal(count ?? 0));
  }, [me]));

  if (!me || m === undefined) return <Loading />;
  const daysLeft = m ? Math.ceil((new Date(m.ends_on).getTime() - Date.now()) / 86400000) : 0;
  const initials = me.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";

  const signOut = () => {
    if (Platform.OS === "web") return supabase.auth.signOut();
    Alert.alert("Sign out?", "You can sign in again with your phone number and PIN.", [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => supabase.auth.signOut() }]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 40 }}>
        <View style={{ alignItems: "center", marginTop: S.lg }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: C.ink, alignItems: "center", justifyContent: "center" }}><T size={30} weight="800" color="#fff">{initials}</T></View>
          <T size={24} weight="800" style={{ marginTop: S.md }}>{me.name || "Member"}</T>
          <T color={C.muted}>{phone ?? session?.user.email}</T>
          <T color={C.muted} size={13} style={{ marginTop: 4 }}>{total} workouts logged</T>
        </View>

        <Card style={{ marginTop: S.xl }}>
          <Row icon="business" label="Gym" value={me.gymName ?? "Not linked to a gym"} />
          <Row icon="person" label="Trainer" value={me.trainerName ?? "Not assigned yet"} />
        </Card>

        <Card style={{ marginTop: S.md }}>
          <T size={12} weight="700" color={C.muted}>MEMBERSHIP</T>
          {m ? (
            <>
              <T size={20} weight="800" style={{ marginTop: 4 }}>{m.package_name}</T>
              <T color={C.muted}>Valid till {new Date(m.ends_on).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</T>
              <View style={{ marginTop: S.sm }}>
                {daysLeft < 0 ? <Chip label="Expired" bg="#fee2e2" color={C.bad} /> : daysLeft <= 7 ? <Chip label={`${daysLeft} days left, renew soon`} bg="#fef3c7" color={C.warn} /> : <Chip label={`${daysLeft} days left`} bg="#dcfce7" color={C.ok} />}
              </View>
            </>
          ) : <T color={C.muted} style={{ marginTop: 4 }}>No membership on record. Ask at the front desk.</T>}
        </Card>

        <Button title="Add a plan or measurement from a photo" kind="ghost" style={{ marginTop: S.lg }} onPress={() => router.push("/import")} icon={<Ionicons name="camera-outline" size={18} color={C.ink} />} />
        <T size={13} color={C.muted} style={{ marginTop: S.md, textAlign: "center" }}>Forgot your PIN? Your trainer can reset it from the gym dashboard.</T>
        <Button title="Sign out" kind="danger" style={{ marginTop: S.xl }} onPress={signOut} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: S.md, paddingVertical: 8 }}>
      <Ionicons name={icon} size={20} color={C.brand} />
      <T color={C.muted} style={{ width: 70 }}>{label}</T>
      <T weight="700" style={{ flex: 1 }}>{value}</T>
    </View>
  );
}
