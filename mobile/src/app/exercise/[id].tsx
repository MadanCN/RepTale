import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { supabase } from "@/lib/supabase";
import { Card, Chip, Loading, T } from "@/ui/kit";
import { C, R, S } from "@/ui/theme";

type Ex = { name: string; category: string | null; equipment: string | null; level: string | null; primary_muscles: string[]; secondary_muscles: string[]; instructions: string[]; image_paths: string[] };

export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [ex, setEx] = useState<Ex | null>(null);
  const [frame, setFrame] = useState(0);
  const [best, setBest] = useState<{ weight_kg: number; reps: number | null; logged_at: string } | null>(null);

  useEffect(() => {
    supabase.from("exercises").select("name, category, equipment, level, primary_muscles, secondary_muscles, instructions, image_paths").eq("id", id).maybeSingle().then(({ data }) => setEx(data as Ex));
    supabase.from("session_sets").select("weight_kg, reps, logged_at").eq("exercise_id", id).not("weight_kg", "is", null).order("weight_kg", { ascending: false }).limit(1).maybeSingle().then(({ data }) => setBest(data as typeof best));
  }, [id]);

  // Alternate the start and end photos so the movement reads like a short animation.
  useEffect(() => {
    const t = setInterval(() => setFrame((f) => f + 1), 900);
    return () => clearInterval(t);
  }, []);

  if (!ex) return <Loading />;
  const img = ex.image_paths.length ? ex.image_paths[frame % ex.image_paths.length] : null;
  return (
    <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 48 }} style={{ backgroundColor: C.paper }}>
      <Stack.Screen options={{ title: "" }} />
      {img ? (
        <Image source={{ uri: img }} style={{ width: "100%", aspectRatio: 1.2, borderRadius: R.lg, backgroundColor: "#fff" }} contentFit="contain" transition={150} />
      ) : (
        <View style={{ height: 120, borderRadius: R.lg, backgroundColor: C.card, alignItems: "center", justifyContent: "center" }}><T color={C.muted}>No photo yet</T></View>
      )}
      <T size={26} weight="800" style={{ marginTop: S.lg }}>{ex.name}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: S.sm }}>
        {ex.primary_muscles.map((m) => <Chip key={m} label={m} bg={C.brandSoft} color={C.brand} />)}
        {ex.secondary_muscles.map((m) => <Chip key={m} label={m} />)}
        {ex.equipment ? <Chip label={ex.equipment} /> : null}
      </View>
      {best && (
        <Card style={{ marginTop: S.lg }}>
          <T size={12} weight="700" color={C.muted}>YOUR HEAVIEST</T>
          <T size={22} weight="800">{best.weight_kg} kg{best.reps ? ` × ${best.reps}` : ""}</T>
        </Card>
      )}
      {ex.instructions.length > 0 && (
        <Card style={{ marginTop: S.lg }}>
          <T size={12} weight="700" color={C.muted}>HOW TO DO IT</T>
          {ex.instructions.map((s, i) => (
            <View key={i} style={{ flexDirection: "row", gap: S.md, marginTop: S.md }}>
              <T weight="800" color={C.brand}>{i + 1}</T>
              <T style={{ flex: 1, lineHeight: 22 }}>{s}</T>
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}
