import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";
import { C, R, S } from "./theme";

export function T({ children, style, size = 15, weight = "400", color = C.ink, numberOfLines }: { children: React.ReactNode; style?: TextStyle; size?: number; weight?: TextStyle["fontWeight"]; color?: string; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[{ fontSize: size, fontWeight: weight, color, letterSpacing: size >= 24 ? -0.5 : 0 }, style]}>{children}</Text>;
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ title, onPress, kind = "primary", loading, disabled, icon, style, big }: { title: string; onPress: () => void; kind?: "primary" | "brand" | "ghost" | "danger"; loading?: boolean; disabled?: boolean; icon?: React.ReactNode; style?: ViewStyle; big?: boolean } & Omit<PressableProps, "style">) {
  const bg = kind === "brand" ? C.brand : kind === "ghost" ? C.card : kind === "danger" ? C.bad : C.ink;
  const fg = kind === "ghost" ? C.ink : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || loading}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); onPress(); }}
      style={({ pressed }) => [styles.btn, big && { paddingVertical: 18, borderRadius: R.lg }, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, borderWidth: kind === "ghost" ? 1 : 0, transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <>{icon}<T color={fg} weight="700" size={big ? 18 : 15}>{title}</T></>}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ marginTop: S.md }}>
      <T size={12} weight="700" color={C.muted} style={{ textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 6 }}>{props.label}</T>
      <TextInput placeholderTextColor="#9ca3af" {...props} style={[styles.input, props.style]} />
    </View>
  );
}

export function Chip({ label, color = C.ink, bg = C.paper }: { label: string; color?: string; bg?: string }) {
  return <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, alignSelf: "flex-start" }}><T size={12} weight="700" color={color}>{label}</T></View>;
}

export function Loading() {
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.paper }}><ActivityIndicator color={C.brand} size="large" /></View>;
}

export const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, borderWidth: 1, borderColor: C.line },
  btn: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingVertical: 14, paddingHorizontal: 18, borderRadius: R.md, borderColor: C.line },
  input: { borderWidth: 1, borderColor: C.line, backgroundColor: "#fff", borderRadius: R.md, paddingHorizontal: 14, paddingVertical: 14, fontSize: 18, color: C.ink },
});
