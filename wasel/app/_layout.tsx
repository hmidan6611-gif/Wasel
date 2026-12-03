import { IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold, useFonts } from "@expo-google-fonts/ibm-plex-sans-arabic";
import { Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { I18nManager, Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/auth";
import { LangProvider, t, tr } from "../src/i18n";
import { InactiveScreen, LoginScreen, OnboardingScreen, PendingScreen } from "../src/components/LoginScreen";
import { PlatformPanel } from "../src/components/PlatformPanel";
import { TrackOrder } from "../src/components/TrackOrder";
import { Button, Loading } from "../src/components/ui";
import { DataProvider } from "../src/store";
import { supabase } from "../src/supabase";
import { colors, F } from "../src/theme";
import { ThemeModeProvider } from "../src/themeMode";

// تفعيل اتجاه اليمين لليسار (قد يحتاج إعادة تشغيل التطبيق أول مرة)
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}
if (Platform.OS === "web" && typeof document !== "undefined") {
  document.documentElement.dir = "rtl";
  document.documentElement.lang = "ar";
}

const header = () => ({
  headerStyle: { backgroundColor: colors.header },
  headerShadowVisible: false,
  headerTintColor: "#fff",
  headerTitleStyle: { fontFamily: F.bold },
  contentStyle: { backgroundColor: colors.bg },
});

function Gate() {
  const pathname = usePathname();
  const { track } = useGlobalSearchParams<{ track?: string }>();
  const { loading, session, staff, company, isPlatformAdmin, refresh, signOut } = useAuth();
  const [showPlatform, setShowPlatform] = useState(false);

  // رابط العميل: https://موقعك/?track=الرمز — يفتح بدون تسجيل دخول
  if (typeof track === "string" && track) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <TrackOrder token={track} />
      </View>
    );
  }
  if (pathname?.startsWith("/track/")) return <Stack screenOptions={header()} />;

  if (loading) return <Loading />;
  if (!session) return <LoginScreen />;
  if (!staff) return <Loading />;

  // مدير منصة واصل: لوحة المنصة (يقدر يفتحها من الإعدادات أو قبل ما ينضم لشركة)
  if (isPlatformAdmin && showPlatform) return <PlatformPanel onClose={() => setShowPlatform(false)} />;
  if (!staff.companyId)
    return (
      <OnboardingScreen
        onDone={refresh}
        onSignOut={signOut}
        email={staff.email}
        footer={
          isPlatformAdmin ? (
            <Button label={tr("🛡️ لوحة إدارة منصة واصل")} variant="outline" onPress={() => setShowPlatform(true)} style={{ marginTop: 12 }} />
          ) : undefined
        }
      />
    );
  if (!staff.approved)
    return (
      <PendingScreen
        staff={staff}
        companyName={company?.name}
        onRefresh={refresh}
        onSignOut={signOut}
        onCancel={async () => {
          await supabase.rpc("leave_pending_company");
          refresh();
        }}
      />
    );
  if (!company) return <Loading />;
  if (!company.active) return <InactiveScreen onSignOut={signOut} />;

  return (
    <DataProvider key={session.user.id + company.id}>
      <Stack screenOptions={header()}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="order/new" options={{ title: tr("طلب جديد"), presentation: "modal" }} />
        <Stack.Screen name="order/[id]" options={{ title: t("title_order_details") }} />
        <Stack.Screen name="order/edit" options={{ title: tr("تعديل الطلب"), presentation: "modal" }} />
        <Stack.Screen name="driver/new" options={{ title: tr("إضافة سائق"), presentation: "modal" }} />
        <Stack.Screen name="driver/[id]" options={{ title: tr("السائق") }} />
        <Stack.Screen name="driver/tracking" options={{ title: tr("وضع السائق") }} />
        <Stack.Screen name="driver/deliver" options={{ title: t("title_deliver"), presentation: "modal" }} />
        <Stack.Screen name="partner/new" options={{ title: tr("إضافة"), presentation: "modal" }} />
        <Stack.Screen name="partner/[id]" options={{ title: tr("التفاصيل") }} />
        <Stack.Screen name="settings" options={{ title: t("title_settings") }} />
        <Stack.Screen name="company" options={{ title: tr("إعدادات الشركة") }} />
        <Stack.Screen name="complaints" options={{ title: tr("الشكاوى") }} />
        <Stack.Screen name="ops" options={{ title: tr("غرفة العمليات") }} />
        <Stack.Screen name="assistant" options={{ title: tr("المساعد الذكي") }} />
        <Stack.Screen name="cash" options={{ title: tr("تحصيل الكاش") }} />
        <Stack.Screen name="billing" options={{ title: tr("الاشتراك والفواتير") }} />
        <Stack.Screen name="platform" options={{ title: tr("منصة واصل") }} />
        <Stack.Screen name="track/[token]" options={{ title: tr("تتبع الطلب") }} />
      </Stack>
    </DataProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold });
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: colors.primary }} />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <ThemeModeProvider>
        <LangProvider>
          <AuthProvider>
            <Gate />
          </AuthProvider>
        </LangProvider>
      </ThemeModeProvider>
    </SafeAreaProvider>
  );
}
