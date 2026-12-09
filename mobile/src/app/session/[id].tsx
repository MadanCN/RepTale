import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { supabase } from "@/lib/supabase";
import { fmtDuration } from "@/lib/data";
import { BodyMap, musclesFromSets } from "@/ui/BodyMap";
import { Card, Loading, T } from "@/ui/kit";
import { C, S } from "@/ui/theme";

type Row = { exercise_id: string; set_number: number; set_type: string; weight_kg: number | null; reps: number | null; duration_seconds: number | null; exercise: { name: string; primary_muscles: string[]; secondary_muscles: string[] } };
const TYPE_LABEL: Record<string, string> = { warmup: "W", failure: "F", drop: "D" };

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [s, setS] = useState<{ title: string | null; started_at: string; ended_at: string | null; notes: string | null } | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    supabase.from("workout_sessions").select("title, started_at, ended_at, notes").eq("id", id).maybeSingle().then(({ data }) => setS(data));
    supabase.from("session_sets").select("exercise_id, set_number, set_type, weight_kg, reps, duration_seconds, exercise:exercises(name, primary_muscles, secondary_muscles)").eq("session_id", id).order("logged_at").then(({ data }) => setRows((data ?? []) as unknown as Row[]));
  }, [id]);
  if (!s) return <Loading />;

  const groups: { id: string; name: string; sets: Row[] }[] = [];
  rows.forEach((r) => {
    let g = groups.find((x) => x.id === r.exercise_id);
    if (!g) groups.push((g = { id: r.exercise_id, name: r.exercise.name, sets: [] }));
    g.sets.push(r);
  });
  const volume = rows.reduce((a, r) => a + (r.set_type !== "warmup" ? (r.weight_kg ?? 0) * (r.reps ?? 0) : 0), 0);
  const ms = s.ended_at ? new Date(s.ended_at).getTime() - new Date(s.started_at).getTime() : 0;
  const muscles = musclesFromSets(groups.map((g) => ({ primary: g.sets[0].exercise.primary_muscles, secondary: g.sets[0].exercise.secondary_muscles, sets: g.sets.length })));

  return (
    <ScrollView style={{ backgroundColor: C.paper }} contentContainerStyle={{ padding: S.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: s.title ?? "Workout" }} />
      <T color={C.muted}>{new Date(s.started_at).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</T>
      <View style={{ flexDirection: "row", gap: S.md, marginTop: S.md }}>
        {[["Time", ms ? fmtDuration(ms) : "–"], ["Sets", String(rows.length)], ["Volume", `${Math.round(volume).toLocaleString("en-IN")} kg`]].map(([k, v]) => (
          <Card key={k} style={{ flex: 1, padding: S.md }}>
            <T size={12} color={C.muted} weight="700">{k}</T>
            <T size={18} weight="800">{v}</T>
          </Card>
        ))}
      </View>
      <Card style={{ marginTop: S.lg }}><BodyMap intensity={muscles} height={200} /></Card>
      {groups.map((g) => (
        <Card key={g.id} style={{ marginTop: S.md }}>
          <T weight="800" size={16}>{g.name}</T>
          {g.sets.map((r, i) => (
            <View key={i} style={{ flexDirection: "row", marginTop: 8 }}>
              <T weight="700" color={r.set_type === "normal" ? C.muted : C.brand} style={{ width: 28 }}>{TYPE_LABEL[r.set_type] ?? r.set_number}</T>
              <T>{r.duration_seconds ? fmtDuration(r.duration_seconds * 1000) : `${r.weight_kg ?? 0} kg × ${r.reps ?? 0}`}</T>
            </View>
          ))}
        </Card>
      ))}
      {s.notes ? <Card style={{ marginTop: S.md }}><T color={C.muted}>{s.notes}</T></Card> : null}
    </ScrollView>
  );
}
