import { Ionicons } from "@expo/vector-icons";
import { Link, Tabs } from "expo-router";
import { Pressable } from "react-native";
import { colors } from "../../src/theme";

type IconName = keyof typeof Ionicons.glyphMap;

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color, size }: { color: string; size: number }) => <Ionicons name={icon} size={size} color={color} />,
});

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "700" },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        headerRight: () => (
          <Link href="/settings" asChild>
            <Pressable style={{ paddingHorizontal: 14 }}>
              <Ionicons name="settings-outline" size={22} color="#fff" />
            </Pressable>
          </Link>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ ...tab("الرئيسية", "home-outline"), headerTitle: "واصل — إدارة التوصيل" }} />
      <Tabs.Screen name="orders" options={tab("الطلبات", "receipt-outline")} />
      <Tabs.Screen name="drivers" options={tab("السائقين", "bicycle-outline")} />
      <Tabs.Screen name="partners" options={{ ...tab("العملاء", "people-outline"), headerTitle: "العملاء والمطاعم" }} />
      <Tabs.Screen name="reports" options={tab("التقارير", "bar-chart-outline")} />
    </Tabs>
  );
}
