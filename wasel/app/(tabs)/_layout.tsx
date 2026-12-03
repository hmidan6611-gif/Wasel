import { Ionicons } from "@expo/vector-icons";
import { Link, Tabs } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePermissions } from "../../src/auth";
import { t, tr } from "../../src/i18n";
import { colors, F } from "../../src/theme";

type IconName = keyof typeof Ionicons.glyphMap;

const tab = (title: string, icon: IconName, hidden = false) => ({
  title,
  href: hidden ? null : undefined,
  // أيقونة داخل مربع ثابت الحجم (عشان ما تنقص بالأندرويد مع اتجاه اليمين لليسار)
  tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => (
    <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: focused ? colors.primaryLight : "transparent" }}>
      <Ionicons name={focused ? (icon.replace("-outline", "") as IconName) : icon} size={22} color={color} />
    </View>
  ),
  tabBarLabel: ({ color, focused }: { color: string; focused: boolean }) => (
    <Text
      numberOfLines={1}
      allowFontScaling={false}
      style={{ color, fontSize: 12, fontFamily: focused ? F.bold : F.semibold, textAlign: "center", paddingHorizontal: 4, lineHeight: 18, height: 20, marginTop: 2 }}
    >
      {title}
    </Text>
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
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.header },
        headerShadowVisible: false,
        headerTintColor: "#fff",
        headerTitleStyle: { fontFamily: F.bold },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: { backgroundColor: colors.tabBar, borderTopColor: colors.border, height: 74 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom + 6 },
        tabBarIconStyle: { width: 52, height: 30 },
        tabBarItemStyle: { paddingHorizontal: 0 },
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
