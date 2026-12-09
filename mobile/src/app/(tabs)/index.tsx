import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { getAssignment, greeting, nextDay, recentSessions, weekStreak, type Assignment, type PlanDay, type SessionRow } from "@/lib/data";
import { Button, Card, Chip, Loading, T } from "@/ui/kit";
import { C, R, S } from "@/ui/theme";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

export default function Today() {
  const { me } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [a, setA] = useState<Assignment | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [checkedIn, setCheckedIn] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!me) return;
    const today = new Date().toISOString().slice(0, 10);
    const [as, ss, att] = await Promise.all([
      getAssignment(me.userId),
      recentSessions(me.userId),
      supabase.from("attendance").select("id").eq("member_id", me.userId).eq("attended_on", today).maybeSingle(),
    ]);
    setA(as);
    setSessions(ss);
    setCheckedIn(!!att.data);
    setLoading(false);
  }, [me]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !me) return <Loading />;
  const next: PlanDay | null = a ? nextDay(a.plan, sessions) : null;
  const { streak, thisWeek } = weekStreak(sessions);
  const doneToday = sessions.some((s) => s.started_at.slice(0, 10) === new Date().toISOString().slice(0, 10) && s.ended_at);

  // This week's training days, Monday first
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = DAYS.map((_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    return { key, done: sessions.some((s) => s.started_at.slice(0, 10) === key), today: key === new Date().toISOString().slice(0, 10), future: d > new Date() };
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <T color={C.muted}>{greeting()},</T>
        <T size={30} weight="800">{me.name.split(" ")[0] || "there"}</T>

        <View style={{ flexDirection: "row", gap: S.md, marginTop: S.lg }}>
          <Card style={{ flex: 1, backgroundColor: C.dark, borderColor: C.dark }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Ionicons name="flame" color={C.brand} size={18} /><T color="#cbd5e1" size={13}>Week streak</T></View>
            <T size={34} weight="800" color="#fff">{streak}</T>
            <T size={12} color="#94a3b8">weeks with 3+ workouts</T>
          </Card>
          <Card style={{ flex: 1 }}>
            <T color={C.muted} size={13}>This week</T>
            <T size={34} weight="800">{thisWeek}<T size={16} color={C.muted}> / 3+</T></T>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
              {week.map((d, i) => (
                <View key={d.key} style={{ alignItems: "center", gap: 2 }}>
                  <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: d.done ? C.brand : d.future ? C.paper : "#e5e7eb", borderWidth: d.today ? 2 : 0, borderColor: C.ink }} />
                  <T size={10} color={C.muted}>{DAYS[i]}</T>
                </View>
              ))}
            </View>
          </Card>
        </View>

        {!a || !next ? (
          <Card style={{ marginTop: S.lg }}>
            <T size={18} weight="700">No plan yet</T>
            <T color={C.muted} style={{ marginTop: 4 }}>Ask your trainer to assign one, or snap a photo of your paper workout card.</T>
            <Button title="Add my plan from a photo" kind="brand" style={{ marginTop: S.lg }} onPress={() => router.push("/import")} icon={<Ionicons name="camera" color="#fff" size={18} />} />
          </Card>
        ) : (
          <Card style={{ marginTop: S.lg, padding: 0, overflow: "hidden" }}>
            <View style={{ padding: S.lg }}>
              <Chip label={doneToday ? "Done today" : `Today · Day ${next.position}`} bg={doneToday ? "#dcfce7" : C.brandSoft} color={doneToday ? C.ok : C.brand} />
              <T size={26} weight="800" style={{ marginTop: 8 }}>{next.title}</T>
              <T color={C.muted}>{next.plan_exercises.length} exercises · about {Math.max(20, Math.round(next.plan_exercises.reduce((n, e) => n + (e.sets ?? 1), 0) * 2))} min</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: S.md }}>
                {next.plan_exercises.slice(0, 5).map((e) => <Chip key={e.id} label={e.exercise.name} />)}
                {next.plan_exercises.length > 5 && <Chip label={`+${next.plan_exercises.length - 5} more`} color={C.muted} />}
              </View>
              {!!a.plan.warmup && <T size={13} color={C.muted} style={{ marginTop: S.md }}>Warm-up: {a.plan.warmup}</T>}
            </View>
            <Button big kind="brand" title={doneToday ? "Train again" : "Start workout"} style={{ borderRadius: 0 }} onPress={() => router.push({ pathname: "/workout/[dayId]", params: { dayId: next.id } })} icon={<Ionicons name="play" size={20} color="#fff" />} />
          </Card>
        )}

        {!checkedIn && (
          <Pressable onPress={async () => { if (!me.gymId) return; await supabase.from("attendance").insert({ gym_id: me.gymId, member_id: me.userId }); setCheckedIn(true); }} style={{ marginTop: S.md, flexDirection: "row", alignItems: "center", gap: 10, padding: S.lg, borderRadius: R.lg, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }} accessibilityRole="button">
            <Ionicons name="location" size={20} color={C.brand} />
            <T weight="600">I'm at the gym, check me in</T>
          </Pressable>
        )}

        {a && (
          <>
            <T size={18} weight="800" style={{ marginTop: S.xl }}>{a.plan.name}</T>
            {!!a.plan.notes && <T color={C.muted} style={{ marginTop: 2 }}>{a.plan.notes}</T>}
            <View style={{ marginTop: S.md, gap: S.sm }}>
              {a.plan.plan_days.map((d) => (
                <Pressable key={d.id} onPress={() => router.push({ pathname: "/workout/[dayId]", params: { dayId: d.id } })} style={{ flexDirection: "row", alignItems: "center", padding: S.md, backgroundColor: C.card, borderRadius: R.md, borderWidth: 1, borderColor: d.id === next?.id ? C.brand : C.line }}>
                  <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: d.id === next?.id ? C.brand : C.paper, alignItems: "center", justifyContent: "center", marginRight: S.md }}>
                    <T weight="800" color={d.id === next?.id ? "#fff" : C.ink}>{d.position}</T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T weight="700">{d.title}</T>
                    <T size={13} color={C.muted}>{d.plan_exercises.length} exercises</T>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.muted} />
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
