import { useCallback, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { fmtDuration } from "@/lib/data";
import { Loading, T } from "@/ui/kit";
import { C, R, S } from "@/ui/theme";

type Item = { id: string; title: string | null; started_at: string; ended_at: string | null; session_sets: { weight_kg: number | null; reps: number | null; set_type: string }[] };

export default function History() {
  const { me } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const load = useCallback(async () => {
    if (!me) return;
    const { data } = await supabase.from("workout_sessions").select("id, title, started_at, ended_at, session_sets(weight_kg, reps, set_type)").eq("member_id", me.userId).order("started_at", { ascending: false }).limit(100);
    setItems((data ?? []) as Item[]);
  }, [me]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!items) return <Loading />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }} edges={["top"]}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: S.lg, gap: S.sm, paddingBottom: 40 }}
        ListHeaderComponent={<T size={30} weight="800" style={{ marginBottom: S.md }}>History</T>}
        ListEmptyComponent={<T color={C.muted}>No workouts yet. Your first one will show up here.</T>}
        renderItem={({ item, index }) => {
          const d = new Date(item.started_at);
          const prev = items[index - 1];
          const month = d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
          const showMonth = !prev || new Date(prev.started_at).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) !== month;
          const vol = item.session_sets.reduce((a, s) => a + (s.set_type !== "warmup" ? (s.weight_kg ?? 0) * (s.reps ?? 0) : 0), 0);
          const ms = item.ended_at ? new Date(item.ended_at).getTime() - d.getTime() : 0;
          return (
            <View>
              {showMonth && <T size={13} weight="700" color={C.muted} style={{ marginTop: index ? S.md : 0, marginBottom: S.sm, textTransform: "uppercase" }}>{month}</T>}
              <Pressable onPress={() => router.push({ pathname: "/session/[id]", params: { id: item.id } })} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: S.md, padding: S.md, backgroundColor: C.card, borderRadius: R.md, borderWidth: 1, borderColor: C.line, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ width: 48, alignItems: "center" }}>
                  <T size={11} weight="700" color={C.brand}>{d.toLocaleDateString("en-IN", { weekday: "short" }).toUpperCase()}</T>
                  <T size={22} weight="800">{d.getDate()}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T weight="700">{item.title ?? "Workout"}</T>
                  <T size={13} color={C.muted}>{[ms ? fmtDuration(ms) : null, `${item.session_sets.length} sets`, vol ? `${Math.round(vol).toLocaleString("en-IN")} kg` : null].filter(Boolean).join("  ·  ")}</T>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.muted} />
              </Pressable>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}
