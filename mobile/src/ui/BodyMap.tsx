import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Rect } from "react-native-svg";
import { T } from "./kit";
import { C } from "./theme";

/** Muscle names follow free-exercise-db. */
export const MUSCLES = ["chest", "lats", "middle back", "lower back", "shoulders", "biceps", "triceps", "forearms", "abdominals", "quadriceps", "hamstrings", "glutes", "calves", "traps", "neck", "adductors", "abductors"] as const;

/** Primary muscles get a full point per set, secondary half. Normalised to 0..1. */
export function musclesFromSets(items: { primary: string[]; secondary: string[]; sets: number }[]): Record<string, number> {
  const raw: Record<string, number> = {};
  for (const it of items) {
    if (!it.sets) continue;
    it.primary.forEach((m) => (raw[m] = (raw[m] ?? 0) + it.sets));
    it.secondary.forEach((m) => (raw[m] = (raw[m] ?? 0) + it.sets * 0.5));
  }
  const max = Math.max(0, ...Object.values(raw));
  if (!max) return {};
  const out: Record<string, number> = {};
  Object.entries(raw).forEach(([k, v]) => (out[k] = v / max));
  return out;
}

type Shape = { m: string; k: "e"; cx: number; cy: number; rx: number; ry: number; r?: number } | { m: string; k: "r"; x: number; y: number; w: number; h: number; r?: number };
const mirror = (s: Shape[]): Shape[] => s.flatMap((p): Shape[] => (p.k === "e" ? [p, { ...p, cx: 120 - p.cx }] : [p, { ...p, x: 120 - p.x - p.w }]));

// Original stylised figure, 120 x 236 units each. Left-side shapes are mirrored.
const FRONT: Shape[] = [
  { m: "neck", k: "r", x: 52, y: 34, w: 16, h: 12, r: 4 },
  ...mirror([
    { m: "traps", k: "e", cx: 47, cy: 47, rx: 9, ry: 4 },
    { m: "shoulders", k: "e", cx: 31, cy: 56, rx: 9, ry: 10 },
    { m: "chest", k: "e", cx: 49, cy: 64, rx: 12, ry: 10 },
    { m: "biceps", k: "e", cx: 25, cy: 80, rx: 6, ry: 12 },
    { m: "forearms", k: "e", cx: 20, cy: 108, rx: 5, ry: 14 },
    { m: "abductors", k: "e", cx: 38, cy: 124, rx: 5, ry: 9 },
    { m: "quadriceps", k: "e", cx: 48, cy: 150, rx: 9, ry: 24 },
    { m: "adductors", k: "e", cx: 56, cy: 140, rx: 3.5, ry: 13 },
    { m: "calves", k: "e", cx: 47, cy: 200, rx: 6, ry: 17 },
  ]),
  { m: "abdominals", k: "r", x: 47, y: 77, w: 26, h: 40, r: 8 },
];
const BACK: Shape[] = [
  { m: "neck", k: "r", x: 52, y: 34, w: 16, h: 10, r: 4 },
  { m: "traps", k: "e", cx: 60, cy: 52, rx: 16, ry: 10 },
  ...mirror([
    { m: "shoulders", k: "e", cx: 31, cy: 56, rx: 9, ry: 10 },
    { m: "triceps", k: "e", cx: 25, cy: 80, rx: 6, ry: 12 },
    { m: "forearms", k: "e", cx: 20, cy: 108, rx: 5, ry: 14 },
    { m: "lats", k: "e", cx: 44, cy: 80, rx: 9, ry: 16 },
    { m: "glutes", k: "e", cx: 50, cy: 126, rx: 11, ry: 11 },
    { m: "abductors", k: "e", cx: 37, cy: 122, rx: 4, ry: 8 },
    { m: "hamstrings", k: "e", cx: 48, cy: 158, rx: 9, ry: 21 },
    { m: "calves", k: "e", cx: 47, cy: 199, rx: 7, ry: 16 },
  ]),
  { m: "middle back", k: "r", x: 52, y: 64, w: 16, h: 22, r: 5 },
  { m: "lower back", k: "r", x: 51, y: 90, w: 18, h: 20, r: 6 },
];

function Figure({ shapes, intensity, dark }: { shapes: Shape[]; intensity: Record<string, number>; dark?: boolean }) {
  const base = dark ? "#2d323c" : "#e9e7e1";
  const body = dark ? "#23272f" : "#f1f0ec";
  const fill = (m: string) => (intensity[m] ? C.brand : base);
  const op = (m: string) => (intensity[m] ? 0.3 + 0.7 * intensity[m] : 1);
  return (
    <Svg width="100%" height="100%" viewBox="0 0 120 236">
      <G>
        {/* silhouette */}
        <Circle cx={60} cy={20} r={13} fill={body} />
        <Rect x={30} y={44} width={60} height={76} rx={18} fill={body} />
        <Rect x={14} y={48} width={18} height={80} rx={9} fill={body} />
        <Rect x={88} y={48} width={18} height={80} rx={9} fill={body} />
        <Rect x={36} y={112} width={22} height={116} rx={11} fill={body} />
        <Rect x={62} y={112} width={22} height={116} rx={11} fill={body} />
        {shapes.map((s, i) =>
          s.k === "e" ? (
            <Ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={fill(s.m)} opacity={op(s.m)} />
          ) : (
            <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r ?? 4} fill={fill(s.m)} opacity={op(s.m)} />
          ),
        )}
      </G>
    </Svg>
  );
}

export function BodyMap({ intensity, dark, height = 220 }: { intensity: Record<string, number>; dark?: boolean; height?: number }) {
  const top = Object.entries(intensity).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
  const fg = dark ? "#cbd0d8" : C.muted;
  return (
    <View>
      <View style={{ flexDirection: "row", height, gap: 8 }}>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Figure shapes={FRONT} intensity={intensity} dark={dark} />
          <T size={11} color={fg}>Front</T>
        </View>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Figure shapes={BACK} intensity={intensity} dark={dark} />
          <T size={11} color={fg}>Back</T>
        </View>
      </View>
      {top.length > 0 && (
        <T size={13} color={dark ? "#fff" : C.ink} style={{ marginTop: 10, textAlign: "center", textTransform: "capitalize" }}>
          Most worked: {top.join(", ")}
        </T>
      )}
    </View>
  );
}
