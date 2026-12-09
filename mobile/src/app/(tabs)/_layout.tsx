import { Tabs } from "expo-router/js-tabs";
import { Ionicons } from "@expo/vector-icons";
import { C } from "@/ui/theme";

const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={name} color={color as string} size={size} />;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.brand,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line, height: 64, paddingBottom: 8, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon("flame") }} />
      <Tabs.Screen name="progress" options={{ title: "Progress", tabBarIcon: icon("trending-up") }} />
      <Tabs.Screen name="history" options={{ title: "History", tabBarIcon: icon("calendar") }} />
      <Tabs.Screen name="me" options={{ title: "Me", tabBarIcon: icon("person-circle") }} />
    </Tabs>
  );
}
