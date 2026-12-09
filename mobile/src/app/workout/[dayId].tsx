import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { bestLifts, e1rm, fmtDuration, getDay, previousSets, type PlanDay, type SetRow } from "@/lib/data";
import { BodyMap, musclesFromSets } from "@/ui/BodyMap";
import { Button, Card, Chip, Loading, T } from "@/ui/kit";
import { C, R, S } from "@/ui/theme";

type SetType = "warmup" | "normal" | "failure" | "drop";
type WSet = { type: SetType; weight: string; reps: string; secs: string; done: boolean };
type WEx = { key: string; exerciseId: string; name: string; image?: string; timed: boolean; rest: number; group: number | null; target: string; notes: string | null; muscles: string[]; secondary: string[]; sets: WSet[] };

const TYPE_LABEL: Record<SetType, string> = { warmup: "W", normal: "", failure: "F", drop: "D" };
const TYPE_COLOR: Record<SetType, string> = { warmup: C.warn, normal: C.ink, failure: C.bad, drop: "#7c3aed" };
const NEXT_TYPE: Record<SetType, SetType> = { normal: "warmup", warmup: "failure", failure: "drop", drop: "normal" };

export default function Workout() {
  const { dayId } = useLocalSearchParams<{ dayId: string }>();
  const { me } = useAuth();
  const router = useRouter();
  const draftKey = `workout-draft-${dayId}`;
  const [day, setDay] = useState<PlanDay | null>(null);
  const [items, setItems] = useState<WEx[]>([]);
  const [prev, setPrev] = useState<Map<string, SetRow[]>>(new Map());
  const [startedAt, setStartedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<null | { minutes: number; volume: number; sets: number; prs: string[]; muscles: Record<string, number> }>(null);
  const loaded = useRef(false);

  useEffect(() => {
    (async () => {
      if (!me) return;
      const d = await getDay(dayId);
      if (!d) return;
      setDay(d);
      const p = await previousSets(me.userId, d.plan_exercises.map((e) => e.exercise.id));
      setPrev(p);
      const draft = await AsyncStorage.getItem(draftKey);
      if (draft) {
        const parsed = JSON.parse(draft);
        setItems(parsed.items);
        setStartedAt(parsed.startedAt);
      } else {
        setItems(d.plan_exercises.map((pe) => {
          const last = p.get(pe.exercise.id) ?? [];
          const n = pe.sets ?? Math.max(1, last.length) ?? 3;
          const targetReps = (pe.reps ?? "").match(/\d+/)?.[0] ?? "";
          return {
            key: pe.id, exerciseId: pe.exercise.id, name: pe.exercise.name, image: pe.exercise.image_paths?.[0], timed: !!pe.duration_seconds || pe.exercise.is_timed,
            rest: pe.rest_seconds ?? 90, group: pe.superset_group, notes: pe.notes, muscles: pe.exercise.primary_muscles, secondary: pe.exercise.secondary_muscles,
            target: pe.duration_seconds ? `${pe.sets ?? 1} × ${pe.duration_seconds}s` : `${pe.sets ?? "?"} × ${pe.reps ?? "?"}`,
            sets: Array.from({ length: n }, (_, i) => ({
              type: (last[i]?.set_type as SetType) ?? "normal",
              weight: last[i]?.weight_kg != null ? String(last[i].weight_kg) : "",
              reps: targetReps || (last[i]?.reps != null ? String(last[i].reps) : ""),
              secs: pe.duration_seconds ? String(pe.duration_seconds) : "",
              done: false,
            })),
          };
        }));
      }
      loaded.current = true;
    })();
  }, [dayId, me, draftKey]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (loaded.current && !summary) AsyncStorage.setItem(draftKey, JSON.stringify({ items, startedAt })); }, [items, startedAt, draftKey, summary]);
  useEffect(() => {
    if (rest && now >= rest.until) { setRest(null); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
  }, [now, rest]);

  const doneSets = items.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const totalSets = items.reduce((n, e) => n + e.sets.length, 0);
  const volume = useMemo(() => items.reduce((v, e) => v + e.sets.filter((s) => s.done && s.type !== "warmup").reduce((a, s) => a + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0), 0), [items]);

  function update(ei: number, si: number, patch: Partial<WSet>) {
    setItems((list) => list.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j !== si ? s : { ...s, ...patch })) })));
  }
  function toggleDone(ei: number, si: number) {
    const ex = items[ei];
    const s = ex.sets[si];
    update(ei, si, { done: !s.done });
    if (!s.done) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      // In a superset, rest only after the last exercise of the group.
      const nextInGroup = ex.group != null && items[ei + 1]?.group === ex.group;
      if (!nextInGroup && ex.rest > 0) setRest({ until: Date.now() + ex.rest * 1000, total: ex.rest });
    }
  }

  async function finish() {
    if (!me || !me.gymId || !day) return;
    if (!doneSets) return Alert.alert("No sets ticked", "Tick the sets you completed, then finish.");
    setSaving(true);
    const { data: session, error } = await supabase.from("workout_sessions").insert({ gym_id: me.gymId, member_id: me.userId, plan_day_id: day.id, title: day.title, started_at: new Date(startedAt).toISOString(), ended_at: new Date().toISOString() }).select("id").single();
    if (error || !session) { setSaving(false); return Alert.alert("Couldn't save", error?.message ?? "Try again"); }
    const rows = items.flatMap((e, ei) => e.sets.map((s, si) => ({ s, si })).filter(({ s }) => s.done).map(({ s, si }) => ({
      gym_id: me.gymId!, session_id: session.id, member_id: me.userId, exercise_id: e.exerciseId, exercise_position: ei + 1, set_number: si + 1, set_type: s.type,
      weight_kg: s.weight ? Number(s.weight) : null, reps: s.reps ? Number(s.reps) : null, duration_seconds: s.secs ? Number(s.secs) : null, superset_group: e.group,
    })));
    // PRs: compare against best before this workout
    const before = new Map((await bestLifts(me.userId)).map((b) => [b.id, b.score]));
    await supabase.from("session_sets").insert(rows);
    await supabase.from("attendance").upsert({ gym_id: me.gymId, member_id: me.userId, attended_on: new Date().toISOString().slice(0, 10) }, { onConflict: "gym_id,member_id,attended_on", ignoreDuplicates: true });
    const prs: string[] = [];
    for (const e of items) {
      const top = Math.max(0, ...e.sets.filter((s) => s.done && s.type !== "warmup" && s.weight && s.reps).map((s) => e1rm(Number(s.weight), Number(s.reps))));
      if (top > 0 && top > (before.get(e.exerciseId) ?? 0)) {
        const bestSet = e.sets.filter((s) => s.done && s.weight && s.reps).sort((a, b) => e1rm(Number(b.weight), Number(b.reps)) - e1rm(Number(a.weight), Number(a.reps)))[0];
        prs.push(`${e.name}: ${bestSet.weight} kg × ${bestSet.reps}`);
      }
    }
    await AsyncStorage.removeItem(draftKey);
    setSaving(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setSummary({ minutes: Math.round((Date.now() - startedAt) / 60000), volume, sets: doneSets, prs, muscles: musclesFromSets(items.map((e) => ({ primary: e.muscles, secondary: e.secondary, sets: e.sets.filter((s) => s.done).length }))) });
  }

  if (!day || !items.length) return <Loading />;

  if (summary) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
        <ScrollView contentContainerStyle={{ padding: S.xl }}>
          <T size={14} color="#94a3b8" weight="700" style={{ textTransform: "uppercase", letterSpacing: 1 }}>Workout complete</T>
          <T size={34} weight="900" color="#fff" style={{ marginTop: 4 }}>{day.title} ✓</T>
          <View style={{ flexDirection: "row", gap: S.md, marginTop: S.xl }}>
            {[["Time", `${summary.minutes} min`], ["Sets", String(summary.sets)], ["Volume", `${Math.round(summary.volume).toLocaleString("en-IN")} kg`]].map(([l, v]) => (
              <View key={l} style={{ flex: 1, backgroundColor: "#1f232b", borderRadius: R.lg, padding: S.md }}>
                <T size={12} color="#94a3b8">{l}</T><T size={20} weight="800" color="#fff">{v}</T>
              </View>
            ))}
          </View>
          {summary.prs.length > 0 && (
            <View style={{ marginTop: S.xl, backgroundColor: C.brand, borderRadius: R.lg, padding: S.lg }}>
              <T weight="900" color="#fff" size={18}>🏆 New personal best{summary.prs.length > 1 ? "s" : ""}</T>
              {summary.prs.map((p) => <T key={p} color="#fff" style={{ marginTop: 4 }}>{p}</T>)}
            </View>
          )}
          <T weight="800" color="#fff" size={18} style={{ marginTop: S.xl }}>Muscles worked</T>
          <View style={{ backgroundColor: "#1f232b", borderRadius: R.lg, padding: S.md, marginTop: S.sm }}><BodyMap intensity={summary.muscles} dark /></View>
          <Button big kind="brand" title="Done" style={{ marginTop: S.xl }} onPress={() => router.back()} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const restLeft = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: S.lg, paddingVertical: S.md, borderBottomWidth: 1, borderColor: C.line, backgroundColor: C.card }}>
        <Pressable accessibilityLabel="Close workout" onPress={() => Alert.alert("Leave workout?", "Your progress is kept on this phone until you finish.", [{ text: "Stay" }, { text: "Leave", onPress: () => router.back() }, { text: "Discard", style: "destructive", onPress: async () => { await AsyncStorage.removeItem(draftKey); router.back(); } }])}>
          <Ionicons name="chevron-down" size={26} color={C.ink} />
        </Pressable>
        <View style={{ flex: 1, alignItems: "center" }}>
          <T weight="800">{day.title}</T>
          <T size={13} color={C.muted}>{fmtDuration(now - startedAt)} · {doneSets}/{totalSets} sets</T>
        </View>
        <Button title="Finish" kind="brand" loading={saving} onPress={finish} style={{ paddingVertical: 8, paddingHorizontal: 14 }} />
      </View>
      <View style={{ height: 4, backgroundColor: C.line }}><View style={{ height: 4, width: `${(doneSets / Math.max(1, totalSets)) * 100}%`, backgroundColor: C.brand }} /></View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {items.map((e, ei) => {
            const p = prev.get(e.exerciseId) ?? [];
            const inGroup = e.group != null;
            const groupStart = inGroup && items[ei - 1]?.group !== e.group;
            return (
              <View key={e.key} style={{ marginBottom: S.md }}>
                {groupStart && <Chip label="SUPERSET · do these back to back" bg={C.brandSoft} color={C.brand} />}
                <Card style={[{ marginTop: groupStart ? 6 : 0 }, inGroup ? { borderLeftWidth: 4, borderLeftColor: C.brand } : {}]}>
                  <Pressable onPress={() => router.push({ pathname: "/exercise/[id]", params: { id: e.exerciseId } })} style={{ flexDirection: "row", alignItems: "center", gap: S.md }} accessibilityRole="button" accessibilityLabel={`How to do ${e.name}`}>
                    {e.image ? <Image source={{ uri: e.image }} style={{ width: 56, height: 56, borderRadius: 10 }} contentFit="cover" /> : <View style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: C.paper }} />}
                    <View style={{ flex: 1 }}>
                      <T weight="800" size={16}>{e.name}</T>
                      <T size={13} color={C.muted}>Target {e.target}{e.rest ? ` · rest ${e.rest}s` : ""}</T>
                    </View>
                    <Ionicons name="information-circle-outline" size={22} color={C.muted} />
                  </Pressable>
                  {!!e.notes && <T size={13} color={C.ink2} style={{ marginTop: 6 }}>Note: {e.notes}</T>}

                  <View style={{ flexDirection: "row", marginTop: S.md, paddingHorizontal: 2 }}>
                    <T size={11} color={C.muted} weight="700" style={{ width: 38 }}>SET</T>
                    <T size={11} color={C.muted} weight="700" style={{ flex: 1.3 }}>LAST TIME</T>
                    {!e.timed && <T size={11} color={C.muted} weight="700" style={{ flex: 1, textAlign: "center" }}>KG</T>}
                    <T size={11} color={C.muted} weight="700" style={{ flex: 1, textAlign: "center" }}>{e.timed ? "SECS" : "REPS"}</T>
                    <View style={{ width: 44 }} />
                  </View>
                  {e.sets.map((s, si) => {
                    const last = p[si];
                    const lastText = last ? (e.timed ? `${last.duration_seconds ?? "–"}s` : `${last.weight_kg ?? "–"} × ${last.reps ?? "–"}`) : "–";
                    return (
                      <View key={si} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 4, backgroundColor: s.done ? "#ecfdf3" : "transparent", borderRadius: 8, marginTop: 2 }}>
                        <Pressable onPress={() => update(ei, si, { type: NEXT_TYPE[s.type] })} style={{ width: 38, alignItems: "center" }} accessibilityLabel={`Set ${si + 1}, type ${s.type}. Tap to change type`}>
                          <T weight="800" color={TYPE_COLOR[s.type]}>{TYPE_LABEL[s.type] || si + 1 - e.sets.slice(0, si).filter((x) => x.type === "warmup").length}</T>
                        </Pressable>
                        <Pressable style={{ flex: 1.3 }} onPress={() => last && update(ei, si, { weight: last.weight_kg != null ? String(last.weight_kg) : s.weight, reps: last.reps != null ? String(last.reps) : s.reps })}>
                          <T size={13} color={C.muted}>{lastText}</T>
                        </Pressable>
                        {!e.timed && <NumBox value={s.weight} onChange={(v) => update(ei, si, { weight: v })} label={`Set ${si + 1} weight`} decimal />}
                        <NumBox value={e.timed ? s.secs : s.reps} onChange={(v) => update(ei, si, e.timed ? { secs: v } : { reps: v })} label={`Set ${si + 1} ${e.timed ? "seconds" : "reps"}`} />
                        <Pressable onPress={() => toggleDone(ei, si)} style={{ width: 44, alignItems: "center" }} accessibilityRole="checkbox" accessibilityState={{ checked: s.done }} accessibilityLabel={`Mark set ${si + 1} done`}>
                          <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: s.done ? C.ok : C.paper, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: s.done ? C.ok : C.line }}>
                            <Ionicons name="checkmark" size={20} color={s.done ? "#fff" : C.muted} />
                          </View>
                        </Pressable>
                      </View>
                    );
                  })}
                  <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.sm }}>
                    <Pressable onPress={() => setItems((l) => l.map((x, i) => (i !== ei ? x : { ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { type: "normal", weight: "", reps: "", secs: "" }), type: "normal", done: false }] })))} style={{ flex: 1, padding: 10, borderRadius: 8, backgroundColor: C.paper, alignItems: "center" }} accessibilityRole="button">
                      <T weight="700" size={13}>+ Add set</T>
                    </Pressable>
                    {e.sets.length > 1 && (
                      <Pressable onPress={() => setItems((l) => l.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.slice(0, -1) })))} style={{ padding: 10, borderRadius: 8, backgroundColor: C.paper, alignItems: "center" }} accessibilityRole="button" accessibilityLabel="Remove last set">
                        <T weight="700" size={13} color={C.bad}>– Remove</T>
                      </Pressable>
                    )}
                  </View>
                </Card>
              </View>
            );
          })}
          <T size={12} color={C.muted} style={{ textAlign: "center" }}>Tip: tap a set number to mark it Warm-up (W), Failure (F) or Drop set (D). Tap "last time" to copy it.</T>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={!!rest} transparent animationType="slide" onRequestClose={() => setRest(null)}>
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: C.dark, padding: S.xl, borderTopLeftRadius: 28, borderTopRightRadius: 28, alignItems: "center" }}>
            <T color="#94a3b8" weight="700">REST</T>
            <T size={64} weight="900" color="#fff" style={{ fontVariant: ["tabular-nums"] }}>{fmtDuration(restLeft * 1000)}</T>
            <View style={{ height: 6, width: "100%", backgroundColor: "#2a2e36", borderRadius: 3, marginTop: S.md }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: C.brand, width: `${rest ? (restLeft / rest.total) * 100 : 0}%` }} />
            </View>
            <View style={{ flexDirection: "row", gap: S.md, marginTop: S.xl, width: "100%" }}>
              <Button title="−15s" kind="ghost" style={{ flex: 1 }} onPress={() => rest && setRest({ ...rest, until: rest.until - 15000 })} />
              <Button title="+15s" kind="ghost" style={{ flex: 1 }} onPress={() => rest && setRest({ ...rest, until: rest.until + 15000, total: rest.total + 15 })} />
              <Button title="Skip" kind="brand" style={{ flex: 1 }} onPress={() => setRest(null)} />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function NumBox({ value, onChange, label, decimal }: { value: string; onChange: (v: string) => void; label: string; decimal?: boolean }) {
  return (
    <View style={{ flex: 1, paddingHorizontal: 3 }}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={(t) => onChange(t.replace(decimal ? /[^0-9.]/g : /\D/g, ""))} keyboardType={decimal ? "decimal-pad" : "number-pad"} selectTextOnFocus
        style={{ backgroundColor: C.paper, borderRadius: 8, paddingVertical: 8, textAlign: "center", fontSize: 16, fontWeight: "700", color: C.ink }} placeholder="–" placeholderTextColor="#9ca3af" />
    </View>
  );
}
