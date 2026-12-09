// Members and trainers sign in with phone + PIN; phones map to an internal email (no SMS cost).
export function loginEmail(phoneOrEmail: string) {
  const v = phoneOrEmail.trim().toLowerCase();
  if (v.includes("@")) return v;
  let digits = v.replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  return `p${digits}@users.reptale.app`;
}

export function displayPhone(phone?: string | null) {
  if (!phone) return "";
  const d = phone.replace(/\D/g, "");
  const local = d.length === 12 && d.startsWith("91") ? d.slice(2) : d;
  return local.length === 10 ? `${local.slice(0, 5)} ${local.slice(5)}` : phone;
}
