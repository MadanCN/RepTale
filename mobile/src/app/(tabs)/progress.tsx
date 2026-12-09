import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { useAuth } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { bestLifts } from "@/lib/data";
import { LOWER_IS_BETTER, MEASURE_FIELDS, unitLabel } from "@/lib/measures";
import { BodyMap, musclesFromSets } from "@/ui/BodyMap";
import { Card, Chip, Loading, T } from "@/ui/kit";
import { C, R, S } from "@/ui/theme";

type M = Record<string, number | string | null> & { measured_on: string; length_unit: string };
type Lift = Awaited<ReturnType<typeof bestLifts>>[number];

export default function Progress() {
  const { me } = useAuth();
  const [ready, setReady] = useState(false);
  const [ms, setMs] = useState<M[]>([]);
  const [lifts, setLifts] = useState<Lift[]>([]);
  const [week, setWeek] = useState<Record<string, number>>({});
  const [weekly, setWeekly] = useState<{ label: string; vol: number }[]>([]);
  const [metric, setMetric] = useState("weight_kg");

  const load = useCallback(async () => {
    if (!me) return;
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const since8w = new Date(Date.now() - 56 * 86400000).toISOString();
    const [m, l, recent, vol] = await Promise.all([
      supabase.from("measurements").select("*").eq("member_id", me.userId).order("measured_on"),
      bestLifts(me.userId),
      supabase.from("session_sets").select("exercise_id, exercise:exercises(primary_muscles, secondary_muscles)").eq("member_id", me.userId).gte("logged_at", since).neq("set_type", "warmup"),
      supabase.from("session_sets").select("weight_kg, reps, logged_at").eq("member_id", me.userId).gte("logged_at", since8w).neq("set_type", "warmup"),
    ]);
    setMs((m.data ?? []) as M[]);
    setLifts(l.slice(0, 6));
    const per = new Map<string, { primary: string[]; secondary: string[]; sets: number }>();
    for (const r of (recent.data ?? []) as unknown as { exercise_id: string; exercise: { primary_muscles: string[]; secondary_muscles: string[] } }[]) {
      const cur = per.get(r.exercise_id) ?? { primary: r.exercise.primary_muscles, secondary: r.exercise.secondary_muscles, sets: 0 };
      cur.sets++;
      per.set(r.exercise_id, cur);
    }
    setWeek(musclesFromSets([...per.values()]));
    // Volume per week for the last 8 weeks, Monday-based.
    const buckets = Array.from({ length: 8 }, (_, i) => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * (7 - i));
      return { start: d.getTime(), label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), vol: 0 };
    });
    for (const r of (vol.data ?? []) as { weight_kg: number | null; reps: number | null; logged_at: string }[]) {
      const t = new Date(r.logged_at).getTime();
      const b = [...buckets].reverse().find((x) => t >= x.start);
      if (b) b.vol += (r.weight_kg ?? 0) * (r.reps ?? 0);
    }
    setWeekly(buckets);
    setReady(true);
  }, [me]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const available = useMemo(() => MEASURE_FIELDS.filter((f) => ms.filter((m) => m[f.key] != null).length >= 1), [ms]);
  if (!ready) return <Loading />;
  const field = available.find((f) => f.key === metric) ?? available[0];
  const series = field ? ms.filter((m) => m[field.key] != null).map((m) => ({ x: m.measured_on, y: Number(m[field.key]) })) : [];
  const change = series.length >= 2 ? series[series.length - 1].y - series[0].y : 0;
  const good = field && (LOWER_IS_BETTER.has(field.key) ? change < 0 : change > 0);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 48 }}>
        <T size={30} weight="800">Progress</T>

        <Card style={{ marginTop: S.lg }}>
          <T size={12} weight="700" color={C.muted}>MUSCLES WORKED, LAST 7 DAYS</T>
          <View style={{ marginTop: S.md }}>
            {Object.keys(week).length ? <BodyMap intensity={week} height={210} /> : <T color={C.muted}>Log a workout to light this up.</T>}
          </View>
        </Card>

        <Card style={{ marginTop: S.md }}>
          <T size={12} weight="700" color={C.muted}>VOLUME PER WEEK (KG)</T>
          <Bars data={weekly} />
        </Card>

        <Card style={{ marginTop: S.md }}>
          <T size={12} weight="700" color={C.muted}>BODY MEASUREMENTS</T>
          {field ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: S.sm }} contentContainerStyle={{ gap: 6 }}>
                {available.map((f) => (
                  <Pressable key={f.key} onPress={() => setMetric(f.key)} accessibilityRole="button">
                    <Chip label={f.label} bg={f.key === field.key ? C.ink : C.paper} color={f.key === field.key ? "#fff" : C.ink} />
                  </Pressable>
                ))}
              </ScrollView>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: S.md }}>
                <T size={28} weight="800">{series[series.length - 1].y}</T>
                <T color={C.muted}>{unitLabel(field, ms[ms.length - 1].length_unit)}</T>
                {series.length >= 2 && change !== 0 && <T weight="700" color={good ? C.ok : C.bad}>{change > 0 ? "+" : ""}{Math.round(change * 10) / 10} since {new Date(series[0].x).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</T>}
              </View>
              <LineChart points={series} />
            </>
          ) : <T color={C.muted} style={{ marginTop: 6 }}>Your trainer has not recorded measurements yet.</T>}
        </Card>

        <Card style={{ marginTop: S.md }}>
          <T size={12} weight="700" color={C.muted}>BEST LIFTS</T>
          {lifts.length ? lifts.map((l) => (
            <View key={l.id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <T weight="600" style={{ flex: 1 }} numberOfLines={1}>{l.name}</T>
              <T weight="800">{l.weight} kg × {l.reps}</T>
            </View>
          )) : <T color={C.muted} style={{ marginTop: 6 }}>No weighted sets yet.</T>}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function Bars({ data }: { data: { label: string; vol: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.vol));
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", height: 130, gap: 6, marginTop: S.md }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
          <View style={{ width: "100%", height: Math.max(3, (d.vol / max) * 100), backgroundColor: i === data.length - 1 ? C.brand : C.ink, borderRadius: 4, opacity: d.vol ? 1 : 0.15 }} />
          <T size={9} color={C.muted} style={{ marginTop: 4 }}>{d.label.split(" ")[0]}</T>
        </View>
      ))}
    </View>
  );
}

function LineChart({ points }: { points: { x: string; y: number }[] }) {
  const [w, setW] = useState(300);
  const h = 150, pad = 18;
  if (points.length < 2) return <T color={C.muted} size={13} style={{ marginTop: S.sm }}>One reading so far. The chart appears after the next one.</T>;
  const ys = points.map((p) => p.y);
  const min = Math.min(...ys), max = Math.max(...ys), span = max - min || 1;
  const xy = points.map((p, i) => [pad + (i * (w - 2 * pad)) / (points.length - 1), pad + (1 - (p.y - min) / span) * (h - 2 * pad)] as const);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ marginTop: S.md, borderRadius: R.md }}>
      <Svg width={w} height={h}>
        <Line x1={pad} x2={w - pad} y1={h - pad} y2={h - pad} stroke={C.line} />
        <Path d={d} stroke={C.brand} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {xy.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={4} fill="#fff" stroke={C.brand} strokeWidth={2} />)}
        {[0, points.length - 1].map((i) => (
          <SvgText key={i} x={xy[i][0]} y={h - 2} fontSize={10} fill={C.muted} textAnchor={i ? "end" : "start"}>{new Date(points[i].x).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</SvgText>
        ))}
      </Svg>
    </View>
  );
}
