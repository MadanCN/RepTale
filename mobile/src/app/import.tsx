import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { Button, Card, Chip, T } from "@/ui/kit";
import { C, R, S } from "@/ui/theme";

type Kind = "plan" | "measurement";
type Pic = { uri: string; base64: string; mime: string };
type DraftEx = { name: string; sets: number | null; reps: string | null; duration_seconds: number | null; confidence: number; match: { id: string; name: string } | null };
type Draft = {
  kind: "plan" | "measurement" | "unknown";
  unclear: string[];
  plan: { name: string | null; days: { title: string; exercises: DraftEx[] }[] } | null;
  measurement: { measured_on: string | null; length_unit: string; values: Record<string, number | null> } | null;
};

function toBytes(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export default function ImportScreen() {
  const { me } = useAuth();
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("plan");
  const [pics, setPics] = useState<Pic[]>([]);
  const [step, setStep] = useState<"pick" | "reading" | "review" | "done">("pick");
  const [importId, setImportId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function pick(camera: boolean) {
    setError(null);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6, base64: true, allowsMultipleSelection: !camera, selectionLimit: 4 };
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError("Camera permission is needed to take a photo. You can pick one from your gallery instead.");
    }
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled) return;
    const added = res.assets.filter((a) => a.base64).map((a) => ({ uri: a.uri, base64: a.base64!, mime: a.mimeType ?? "image/jpeg" }));
    setPics((p) => [...p, ...added].slice(0, 4));
  }

  async function read() {
    if (!me?.gymId) return setError("Your account is not linked to a gym yet. Ask at the front desk.");
    setStep("reading");
    setError(null);
    try {
      const paths: string[] = [];
      for (const [i, p] of pics.entries()) {
        const ext = p.mime.includes("png") ? "png" : "jpg";
        const path = `${me.gymId}/${me.userId}/${Date.now()}-${i}.${ext}`;
        const { error: up } = await supabase.storage.from("imports").upload(path, toBytes(p.base64), { contentType: p.mime });
        if (up) throw new Error(up.message);
        paths.push(path);
      }
      const { data: imp, error: ie } = await supabase.from("imports").insert({ gym_id: me.gymId, uploaded_by: me.userId, for_member_id: me.userId, kind, image_paths: paths }).select("id").single();
      if (ie) throw new Error(ie.message);
      setImportId(imp.id);
      const { data, error: fe } = await supabase.functions.invoke("ai-import", { body: { import_id: imp.id } });
      if (fe) {
        // The photo is saved either way, so the trainer can still set the plan up by hand.
        let msg = "We could not read the photo right now.";
        try { msg = (await (fe as { context?: Response }).context?.json())?.error ?? msg; } catch {}
        throw new Error(`${msg} Your photo is saved and your trainer can see it.`);
      }
      setDraft(data.extracted as Draft);
      setStep("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStep("pick");
    }
  }

  async function confirm() {
    if (!importId || !draft) return;
    setSaving(true);
    const { error: fe } = await supabase.functions.invoke("ai-import", { body: { import_id: importId, action: "confirm", extracted: draft } });
    setSaving(false);
    if (fe) return setError("Saving failed. Please try again.");
    setStep("done");
  }

  if (step === "done") {
    return (
      <View style={{ flex: 1, backgroundColor: C.paper, alignItems: "center", justifyContent: "center", padding: S.xl }}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: "#dcfce7", alignItems: "center", justifyContent: "center" }}><Ionicons name="checkmark" size={48} color={C.ok} /></View>
        <T size={24} weight="800" style={{ marginTop: S.lg, textAlign: "center" }}>{draft?.kind === "plan" ? "Your plan is ready" : "Measurements saved"}</T>
        <T color={C.muted} style={{ marginTop: S.sm, textAlign: "center" }}>{draft?.kind === "plan" ? "Open Today to start your first workout." : "See them on the Progress tab."}</T>
        <Button title="Done" big style={{ marginTop: S.xl, alignSelf: "stretch" }} onPress={() => router.replace(draft?.kind === "plan" ? "/" : "/progress")} />
      </View>
    );
  }

  if (step === "review" && draft) {
    const total = draft.plan?.days.reduce((a, d) => a + d.exercises.length, 0) ?? 0;
    const filled = draft.measurement ? Object.values(draft.measurement.values).filter((v) => v != null).length : 0;
    return (
      <View style={{ flex: 1, backgroundColor: C.paper }}>
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 140 }}>
          <T size={26} weight="800">Does this look right?</T>
          <T color={C.muted} style={{ marginTop: 4 }}>
            {draft.kind === "plan" ? `${draft.plan?.days.length ?? 0} days and ${total} exercises found.` : draft.kind === "measurement" ? `${filled} measurements found.` : "This photo does not look like a workout plan or measurement sheet."}
          </T>
          {draft.unclear?.length > 0 && (
            <Card style={{ marginTop: S.md, backgroundColor: "#fffbeb", borderColor: "#fde68a" }}>
              <T weight="700" color={C.warn}>Some parts were hard to read</T>
              <T size={13} color={C.ink2} style={{ marginTop: 4 }}>{draft.unclear.join(", ")}. Your trainer can fix these later.</T>
            </Card>
          )}
          {draft.plan?.days.map((d, i) => (
            <Card key={i} style={{ marginTop: S.md }}>
              <T size={12} weight="700" color={C.brand}>DAY {i + 1}</T>
              <T size={18} weight="800">{d.title}</T>
              {d.exercises.map((e, j) => (
                <View key={j} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 8, borderTopWidth: j ? 1 : 0, borderTopColor: C.line, marginTop: j ? 0 : 8 }}>
                  <View style={{ flex: 1 }}>
                    <T weight="600">{e.match?.name ?? e.name}</T>
                    {e.match && e.match.name.toLowerCase() !== e.name.toLowerCase() ? <T size={12} color={C.muted}>Written as “{e.name}”</T> : null}
                    {!e.match ? <T size={12} color={C.warn}>New exercise, will be added as written</T> : null}
                  </View>
                  <T weight="700" color={C.ink2}>{e.duration_seconds ? `${Math.round(e.duration_seconds / 60) || e.duration_seconds + "s"}${e.duration_seconds >= 60 ? " min" : ""}` : `${e.sets ?? "–"} × ${e.reps ?? "–"}`}</T>
                </View>
              ))}
            </Card>
          ))}
          {draft.measurement && (
            <Card style={{ marginTop: S.md }}>
              {Object.entries(draft.measurement.values).filter(([, v]) => v != null).map(([k, v]) => (
                <View key={k} style={{ flexDirection: "row", paddingVertical: 6 }}>
                  <T style={{ flex: 1, textTransform: "capitalize" }} color={C.ink2}>{k.replace(/_/g, " ").replace(" kg", "").replace(" cm", "").replace(" pct", " %")}</T>
                  <T weight="700">{v}</T>
                </View>
              ))}
            </Card>
          )}
          {error && <T color={C.bad} style={{ marginTop: S.md }}>{error}</T>}
        </ScrollView>
        {draft.kind !== "unknown" && (
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: S.lg, backgroundColor: C.paper, borderTopWidth: 1, borderTopColor: C.line }}>
            <Button big kind="brand" title="Confirm" loading={saving} onPress={confirm} />
            <Pressable onPress={() => { setStep("pick"); setDraft(null); }} style={{ alignItems: "center", paddingTop: S.md }}><T color={C.muted}>Retake photo</T></Pressable>
          </View>
        )}
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: C.paper }} contentContainerStyle={{ padding: S.lg, paddingBottom: 48 }}>
      <T size={26} weight="800">Add from a photo</T>
      <T color={C.muted} style={{ marginTop: 4 }}>Take a photo of the card your trainer wrote. We will set everything up, and you just press Confirm.</T>

      <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.lg }}>
        {([["plan", "Workout plan", "barbell"], ["measurement", "Measurements", "resize"]] as const).map(([k, label, icon]) => (
          <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ selected: kind === k }} style={{ flex: 1, padding: S.md, borderRadius: R.md, borderWidth: 2, borderColor: kind === k ? C.brand : C.line, backgroundColor: kind === k ? C.brandSoft : C.card, alignItems: "center", gap: 6 }}>
            <Ionicons name={icon} size={24} color={kind === k ? C.brand : C.muted} />
            <T weight="700">{label}</T>
          </Pressable>
        ))}
      </View>

      {pics.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: S.sm, marginTop: S.lg }}>
          {pics.map((p, i) => (
            <View key={i}>
              <Image source={{ uri: p.uri }} style={{ width: 100, height: 130, borderRadius: R.md }} contentFit="cover" />
              <Pressable onPress={() => setPics(pics.filter((_, j) => j !== i))} accessibilityLabel="Remove photo" style={{ position: "absolute", top: 4, right: 4, backgroundColor: "#000a", borderRadius: 12, padding: 2 }}><Ionicons name="close" size={16} color="#fff" /></Pressable>
            </View>
          ))}
        </View>
      )}

      <Button title={pics.length ? "Take another photo" : "Take a photo"} big kind={pics.length ? "ghost" : "brand"} style={{ marginTop: S.lg }} onPress={() => pick(true)} icon={<Ionicons name="camera" size={20} color={pics.length ? C.ink : "#fff"} />} />
      <Button title="Choose from gallery" kind="ghost" style={{ marginTop: S.sm }} onPress={() => pick(false)} icon={<Ionicons name="images-outline" size={18} color={C.ink} />} />
      {pics.length > 0 && <Button title={step === "reading" ? "Reading your card…" : "Read my card"} big loading={step === "reading"} style={{ marginTop: S.lg }} onPress={read} />}
      {step === "reading" && <T color={C.muted} style={{ marginTop: S.sm, textAlign: "center" }}>This takes about 20 seconds.</T>}
      {error && <Card style={{ marginTop: S.lg, borderColor: "#fecaca", backgroundColor: "#fef2f2" }}><T color={C.bad}>{error}</T></Card>}
      <View style={{ flexDirection: "row", gap: 6, marginTop: S.xl, flexWrap: "wrap" }}>
        <Chip label="Tip: flat on a table" />
        <Chip label="Good light" />
        <Chip label="Front and back if needed" />
      </View>
    </ScrollView>
  );
}
