export type MeasureField = { key: string; label: string; unit: "len" | "kg" | "cm" | "%" | "" | "kcal"; group: "body" | "comp" };

// Same fields, same order as the gym's paper sheets.
export const MEASURE_FIELDS: MeasureField[] = [
  { key: "height_cm", label: "Height", unit: "cm", group: "body" },
  { key: "weight_kg", label: "Weight", unit: "kg", group: "body" },
  { key: "chest_expanded", label: "Chest (expanded)", unit: "len", group: "body" },
  { key: "chest_normal", label: "Chest (normal)", unit: "len", group: "body" },
  { key: "shoulder", label: "Shoulder", unit: "len", group: "body" },
  { key: "neck", label: "Neck", unit: "len", group: "body" },
  { key: "arm_normal", label: "Arm (normal)", unit: "len", group: "body" },
  { key: "arm_flexed", label: "Arm (flexed)", unit: "len", group: "body" },
  { key: "forearm", label: "Forearm", unit: "len", group: "body" },
  { key: "wrist", label: "Wrist", unit: "len", group: "body" },
  { key: "abdomen_upper", label: "Abdomen (upper)", unit: "len", group: "body" },
  { key: "abdomen_lower", label: "Abdomen (lower)", unit: "len", group: "body" },
  { key: "waist", label: "Waist", unit: "len", group: "body" },
  { key: "hip", label: "Hip", unit: "len", group: "body" },
  { key: "thigh", label: "Thigh", unit: "len", group: "body" },
  { key: "calf", label: "Calf", unit: "len", group: "body" },
  { key: "ankle", label: "Ankle", unit: "len", group: "body" },
  { key: "body_fat_pct", label: "Body fat", unit: "%", group: "comp" },
  { key: "visceral_fat", label: "Visceral fat", unit: "", group: "comp" },
  { key: "resting_metabolism_kcal", label: "Resting metabolism", unit: "kcal", group: "comp" },
  { key: "bmi", label: "BMI", unit: "", group: "comp" },
  { key: "body_age", label: "Body age", unit: "", group: "comp" },
  { key: "subcutaneous_fat_whole", label: "Subcutaneous fat (whole)", unit: "%", group: "comp" },
  { key: "subcutaneous_fat_trunk", label: "Subcutaneous fat (trunk)", unit: "%", group: "comp" },
  { key: "subcutaneous_fat_arms", label: "Subcutaneous fat (arms)", unit: "%", group: "comp" },
  { key: "subcutaneous_fat_legs", label: "Subcutaneous fat (legs)", unit: "%", group: "comp" },
  { key: "muscle_whole", label: "Muscle (whole)", unit: "%", group: "comp" },
  { key: "muscle_trunk", label: "Muscle (trunk)", unit: "%", group: "comp" },
  { key: "muscle_arms", label: "Muscle (arms)", unit: "%", group: "comp" },
  { key: "muscle_legs", label: "Muscle (legs)", unit: "%", group: "comp" },
];

// Lower is better for these; used to colour changes.
export const LOWER_IS_BETTER = new Set([
  "weight_kg", "abdomen_upper", "abdomen_lower", "waist", "hip", "body_fat_pct", "visceral_fat", "bmi", "body_age",
  "subcutaneous_fat_whole", "subcutaneous_fat_trunk", "subcutaneous_fat_arms", "subcutaneous_fat_legs",
]);

export const unitLabel = (f: MeasureField, lengthUnit: string) => (f.unit === "len" ? lengthUnit : f.unit);

export function bmi(weightKg?: number | null, heightCm?: number | null) {
  if (!weightKg || !heightCm) return null;
  return Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
}
