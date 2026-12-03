import { Ionicons } from "@expo/vector-icons";
import { Link, Tabs } from "expo-router";
import { Pressable, View } from "react-native";
import { usePermissions } from "../../src/auth";
import { colors } from "../../src/theme";

type IconName = keyof typeof Ionicons.glyphMap;

const tab = (title: string, icon: IconName, hidden = false) => ({
  title,
  href: hidden ? null : undefined,
  tabBarIcon: ({ color, size }: { color: string; size: number }) => <Ionicons name={icon} size={size} color={color} />,
});

function HeaderLink({ href, icon }: { href: "/settings" | "/ops" | "/assistant"; icon: IconName }) {
  return (
    <Link href={href} asChild>
      <Pressable style={{ paddingHorizontal: 9 }}>
        <Ionicons name={icon} size={22} color="#fff" />
      </Pressable>
    </Link>
  );
}

export default function TabsLayout() {
  const { isDriver } = usePermissions();
  const m = isDriver; // الشاشات المخفية حسب الدور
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
          <View style={{ flexDirection: "row", paddingHorizontal: 4 }}>
            {!isDriver && <HeaderLink href="/ops" icon="pulse-outline" />}
            {!isDriver && <HeaderLink href="/assistant" icon="sparkles-outline" />}
            <HeaderLink href="/settings" icon="settings-outline" />
          </View>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ ...tab("الرئيسية", "home-outline", m), headerTitle: "واصل — إدارة التوصيل" }} />
      <Tabs.Screen name="orders" options={tab("الطلبات", "receipt-outline", m)} />
      <Tabs.Screen name="drivers" options={tab("السائقين", "bicycle-outline", m)} />
      <Tabs.Screen name="partners" options={{ ...tab("العملاء", "people-outline", m), headerTitle: "العملاء والمطاعم" }} />
      <Tabs.Screen name="reports" options={tab("التقارير", "bar-chart-outline", m)} />
      <Tabs.Screen name="my" options={{ ...tab("مهامي", "navigate-outline", !m), headerTitle: "مهامي" }} />
      <Tabs.Screen name="record" options={{ ...tab("سجلي وأرباحي", "wallet-outline", !m), headerTitle: "سجلي وأرباحي" }} />
    </Tabs>
  );
}
