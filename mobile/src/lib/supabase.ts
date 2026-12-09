import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "https://ggjzrlikbguofmwetsde.supabase.co";
const ANON =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdnanpybGlrYmd1b2Ztd2V0c2RlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NDYwMTMsImV4cCI6MjExMjMyMjAxM30.St8gIatTlYEz7lkaH-DWELBOV3t0kj3VX2JP5-y_juw";

export const supabase = createClient(SUPABASE_URL, ANON, {
  auth: {
    storage: Platform.OS === "web" && typeof window === "undefined" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Same mapping as the web app: phone numbers become an internal email, so no SMS is needed.
export function loginEmail(phoneOrEmail: string) {
  const v = phoneOrEmail.trim().toLowerCase();
  if (v.includes("@")) return v;
  let digits = v.replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  return `p${digits}@users.reptale.app`;
}
