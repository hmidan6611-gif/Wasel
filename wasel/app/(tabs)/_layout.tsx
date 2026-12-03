import { Ionicons } from "@expo/vector-icons";
import { Link, Tabs } from "expo-router";
import { Pressable, View } from "react-native";
import { usePermissions } from "../../src/auth";
import { t, tr } from "../../src/i18n";
import { colors, F } from "../../src/theme";

type IconName = keyof typeof Ionicons.glyphMap;

const tab = (title: string, icon: IconName, hidden = false) => ({
  title,
  href: hidden ? null : undefined,
  tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => (
    <View style={{ backgroundColor: focused ? colors.primaryLight : "transparent", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 1 }}>
      <Ionicons name={focused ? (icon.replace("-outline", "") as IconName) : icon} size={20} color={color} />
    </View>
  ),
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
        headerStyle: { backgroundColor: colors.header },
        headerShadowVisible: false,
        headerTintColor: "#fff",
        headerTitleStyle: { fontFamily: F.bold },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: { backgroundColor: colors.tabBar, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 11, fontFamily: F.semibold },
        headerRight: () => (
          <View style={{ flexDirection: "row", paddingHorizontal: 4 }}>
            {!isDriver && <HeaderLink href="/ops" icon="pulse-outline" />}
            {!isDriver && <HeaderLink href="/assistant" icon="sparkles-outline" />}
            <HeaderLink href="/settings" icon="settings-outline" />
          </View>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ ...tab(tr("الرئيسية"), "home-outline", m), headerTitle: tr("واصل") }} />
      <Tabs.Screen name="orders" options={tab(tr("الطلبات"), "receipt-outline", m)} />
      <Tabs.Screen name="drivers" options={tab(tr("السائقين"), "bicycle-outline", m)} />
      <Tabs.Screen name="partners" options={{ ...tab(tr("العملاء"), "people-outline", m), headerTitle: tr("العملاء والمطاعم") }} />
      <Tabs.Screen name="reports" options={tab(tr("التقارير"), "bar-chart-outline", m)} />
      <Tabs.Screen name="my" options={{ ...tab(t("tab_my"), "navigate-outline", !m), headerTitle: t("tab_my") }} />
      <Tabs.Screen name="record" options={{ ...tab(t("tab_record"), "wallet-outline", !m), headerTitle: t("tab_record") }} />
    </Tabs>
  );
}
