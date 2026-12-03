import { Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { View } from "react-native";
import { TrackOrder } from "../src/components/TrackOrder";
import { StatusBar } from "expo-status-bar";
import { I18nManager, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/auth";
import { LoginScreen, PendingScreen } from "../src/components/LoginScreen";
import { Loading } from "../src/components/ui";
import { DataProvider } from "../src/store";
import { colors } from "../src/theme";

// تفعيل اتجاه اليمين لليسار (قد يحتاج إعادة تشغيل التطبيق أول مرة)
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}
if (Platform.OS === "web" && typeof document !== "undefined") {
  document.documentElement.dir = "rtl";
  document.documentElement.lang = "ar";
}

function Gate() {
  const pathname = usePathname();
  const { track } = useGlobalSearchParams<{ track?: string }>();
  const { loading, session, approved, refreshApproval, signOut } = useAuth();

  // رابط العميل: https://موقعك/?track=الرمز — يشتغل على أي استضافة
  if (typeof track === "string" && track) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <TrackOrder token={track} />
      </View>
    );
  }

  // صفحة تتبع العميل مفتوحة للجميع بدون تسجيل دخول
  if (pathname?.startsWith("/track/")) {
    return (
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: "#fff",
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
    );
  }

  if (loading) return <Loading />;
  if (!session) return <LoginScreen />;
  if (approved === null) return <Loading />;
  if (!approved) return <PendingScreen email={session.user.email} onRefresh={refreshApproval} onSignOut={signOut} />;

  return (
    <DataProvider key={session.user.id}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: "#fff",
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="order/new" options={{ title: "طلب جديد", presentation: "modal" }} />
        <Stack.Screen name="order/[id]" options={{ title: "تفاصيل الطلب" }} />
        <Stack.Screen name="order/edit" options={{ title: "تعديل الطلب", presentation: "modal" }} />
        <Stack.Screen name="partner/[id]" options={{ title: "التفاصيل" }} />
        <Stack.Screen name="driver/new" options={{ title: "إضافة سائق", presentation: "modal" }} />
        <Stack.Screen name="driver/[id]" options={{ title: "السائق" }} />
        <Stack.Screen name="driver/tracking" options={{ title: "وضع السائق" }} />
        <Stack.Screen name="partner/new" options={{ title: "إضافة", presentation: "modal" }} />
        <Stack.Screen name="settings" options={{ title: "الإعدادات" }} />
        <Stack.Screen name="track/[token]" options={{ title: "تتبع الطلب" }} />
      </Stack>
    </DataProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
