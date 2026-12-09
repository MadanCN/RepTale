import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider, useAuth } from "@/lib/session";
import { Loading } from "@/ui/kit";
import { C } from "@/ui/theme";

function Gate() {
  const { session, ready } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    const onLogin = segments[0] === "login";
    if (!session && !onLogin) router.replace("/login");
    if (session && onLogin) router.replace("/");
  }, [ready, session, segments, router]);
  if (!ready) return <Loading />;
  return (
    <Stack screenOptions={{ headerShadowVisible: false, headerStyle: { backgroundColor: C.paper }, headerTintColor: C.ink, contentStyle: { backgroundColor: C.paper } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="workout/[dayId]" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="exercise/[id]" options={{ title: "", presentation: "modal" }} />
      <Stack.Screen name="session/[id]" options={{ title: "Workout" }} />
      <Stack.Screen name="import" options={{ title: "Add my plan" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <StatusBar style="dark" />
        <Gate />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
