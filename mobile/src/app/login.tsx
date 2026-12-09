import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { loginEmail, supabase } from "@/lib/supabase";
import { Button, Field, T } from "@/ui/kit";
import { C, S } from "@/ui/theme";

export default function Login() {
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(phone), password: pin });
    setBusy(false);
    if (error) setError("Phone number and PIN don't match. Your trainer can reset your PIN.");
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: S.xl, flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}>
            <T size={28} weight="900" color="#fff">R</T>
          </View>
          <T size={32} weight="800" style={{ marginTop: S.xl }}>Welcome to Reptale</T>
          <T size={16} color={C.muted} style={{ marginTop: 6 }}>Sign in with the phone number and 6-digit PIN your gym gave you.</T>
          <Field label="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="98765 43210" autoComplete="tel" textContentType="telephoneNumber" />
          <Field label="PIN" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={12} placeholder="••••••" />
          {!!error && <T color={C.bad} style={{ marginTop: S.md }}>{error}</T>}
          <Button title="Sign in" big kind="brand" loading={busy} disabled={!phone || pin.length < 6} onPress={go} style={{ marginTop: S.xl }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
