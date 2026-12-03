import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { roleLabel, useAuth, usePermissions } from "../src/auth";
import { Badge, Button, Card, Field, Muted, Row, s, Segmented, Title } from "../src/components/ui";
import { confirm, notify } from "../src/confirm";
import { LanguagePicker } from "../src/components/LanguagePicker";
import { t } from "../src/i18n";
import { clearCache, useStore } from "../src/store";
import { supabase } from "../src/supabase";
import { colors } from "../src/theme";
import { type ThemePref, useThemeMode } from "../src/themeMode";
import type { Role } from "../src/types";

type StaffRow = { user_id: string; email: string; name: string | null; role: Role; approved: boolean };
type Approve = { user: StaffRow; role: Exclude<Role, "owner">; driver: string; phone: string };

export default function Settings() {
  const { session, signOut, staff: me } = useAuth();
  const { isManager, isAdmin, isDriver, isPlatformAdmin } = usePermissions();
  const { orders, drivers, customers, restaurants, online, company, reload, addDemoData, addDemoOrders } = useStore();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [approving, setApproving] = useState<Approve | null>(null);

  const loadStaff = useCallback(async () => {
    if (!isManager) return;
    const { data } = await supabase.from("staff").select("user_id,email,name,role,approved").eq("company_id", company.id).order("created_at");
    setStaff((data as StaffRow[]) ?? []);
  }, [isManager, company.id]);

  useEffect(() => {
    loadStaff();
    if (!isManager) return;
    // طلبات الانضمام الجديدة توصل مباشرة
    const ch = supabase
      .channel("staff-" + company.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "staff" }, () => loadStaff())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [loadStaff, isManager, company.id]);

  const approve = async (a: Approve) => {
    const { error } = await supabase.rpc("approve_staff", { p_user: a.user.user_id, p_role: a.role, p_driver: a.role === "driver" && a.driver ? a.driver : null, p_phone: a.phone });
    if (error) return notify("خطأ", error.message);
    setApproving(null);
    loadStaff();
    reload();
  };
  const suspend = async (id: string) => {
    const { error } = await supabase.from("staff").update({ approved: false }).eq("user_id", id);
    if (error) notify("خطأ", error.message);
    loadStaff();
  };
  const removeStaff = async (id: string) => {
    const { error } = await supabase.from("staff").delete().eq("user_id", id);
    if (error) notify("خطأ", error.message);
    loadStaff();
  };
  const pending = staff.filter((m) => !m.approved).length;
  const isEmpty = drivers.length + customers.length + restaurants.length === 0;
  const unlinked = drivers.filter((d) => !d.userId);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Card>
        <Row>
          <Title style={{ marginBottom: 0 }}>{company.name}</Title>
          <Badge label={online ? t("online") : t("offline")} color={online ? colors.success : colors.danger} />
        </Row>
        <Muted style={{ marginTop: 4 }}>
          {me?.name || session?.user.email} · {roleLabel[me?.role ?? "dispatcher"]}
        </Muted>
        {isManager && (
          <Text style={[s.text, { marginTop: 8 }]}>
            الطلبات: {orders.length} · السائقين: {drivers.length} · العملاء: {customers.length} · المطاعم: {restaurants.length}
          </Text>
        )}
        <Row style={{ marginTop: 12 }}>
          <Button label={t("refresh")} variant="outline" icon="refresh" onPress={reload} style={{ flex: 1 }} />
          {isDriver && company.supportPhone ? (
            <Button label={t("call_company")} variant="outline" icon="call-outline" onPress={() => Linking.openURL(`tel:${company.supportPhone}`)} style={{ flex: 1 }} />
          ) : null}
        </Row>
      </Card>

      <ThemeCard />
      {isDriver && (
        <Card>
          <Title>{t("language")}</Title>
          <LanguagePicker />
        </Card>
      )}

      {isAdmin && <Button label="الاشتراك والفواتير" icon="card-outline" variant="outline" onPress={() => router.push("/billing")} style={{ marginBottom: 12 }} />}
      {isAdmin && <Button label="إعدادات الشركة والصلاحيات والعمولات" icon="business-outline" onPress={() => router.push("/company")} style={{ marginBottom: 12 }} />}
      {isManager && <Button label="💵 تحصيل الكاش من السائقين" variant="outline" onPress={() => router.push("/cash")} style={{ marginBottom: 12 }} />}
      {isManager && (
        <Row style={{ marginBottom: 12 }}>
          <Button label="الشكاوى" variant="outline" icon="megaphone-outline" onPress={() => router.push("/complaints")} style={{ flex: 1 }} />
          <Button label="غرفة العمليات" variant="outline" icon="pulse-outline" onPress={() => router.push("/ops")} style={{ flex: 1 }} />
        </Row>
      )}
      {isPlatformAdmin && <Button label="🛡️ إدارة منصة واصل (كل الشركات)" variant="outline" onPress={() => router.push("/platform")} style={{ marginBottom: 12 }} />}

      {isManager && (
        <Card>
          <Row>
            <Title>الموظفين والسائقين</Title>
            {pending > 0 && <Badge label={`${pending} بانتظار`} color={colors.warning} />}
          </Row>
          <Muted style={{ marginBottom: 8 }}>
            رمز الدعوة: <Text style={[s.bold, { color: colors.primary }]}>{company.inviteCode}</Text> — أي أحد ينضم بالرمز يظهر هنا، وما يدخل إلا بعد موافقتك.
          </Muted>
          {staff.map((m) => {
            const self = m.user_id === session?.user.id;
            const linked = drivers.find((d) => d.userId === m.user_id);
            return (
              <View key={m.user_id} style={{ paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border }}>
                <Row>
                  <View style={{ flex: 1 }}>
                    <Text style={s.text} numberOfLines={1}>
                      {m.name || m.email} {self ? "(أنت)" : ""}
                    </Text>
                    <Text style={s.muted} numberOfLines={1}>
                      {m.email} · {roleLabel[m.role]}
                      {linked ? ` · 🛵 ${linked.name}` : ""}
                    </Text>
                  </View>
                  <Badge label={m.approved ? "معتمد" : "بانتظار الموافقة"} color={m.approved ? colors.success : colors.warning} />
                </Row>
                {!self && isAdmin && m.role !== "owner" && (
                  <Row style={{ justifyContent: "flex-start", marginTop: 8, flexWrap: "wrap" }}>
                    <Button
                      label={m.approved ? "تغيير الدور" : "موافقة"}
                      icon={m.approved ? "swap-horizontal" : "checkmark"}
                      variant={m.approved ? "outline" : "primary"}
                      onPress={() => setApproving({ user: m, role: m.role === "owner" ? "dispatcher" : m.role, driver: linked?.id ?? "", phone: "" })}
                    />
                    {m.approved && <Button label="إيقاف" variant="ghost" onPress={() => suspend(m.user_id)} />}
                    <Button label="حذف" variant="ghost" onPress={() => confirm("حذف الحساب", `تبي تحذف ${m.email} من الشركة؟`, () => removeStaff(m.user_id), "حذف")} />
                  </Row>
                )}
                {approving?.user.user_id === m.user_id && (
                  <View style={{ marginTop: 10, padding: 12, backgroundColor: colors.bg, borderRadius: 12 }}>
                    <Text style={s.label}>الدور والصلاحيات</Text>
                    <Segmented
                      options={[
                        { value: "driver", label: "سائق" },
                        { value: "dispatcher", label: "موظف عمليات" },
                        { value: "admin", label: "مدير" },
                      ]}
                      value={approving.role}
                      onChange={(role) => setApproving({ ...approving, role })}
                    />
                    <Muted style={{ marginVertical: 6 }}>
                      {approving.role === "driver"
                        ? "السائق يشوف طلباته بس، يقبل أو يرفض، ويحدّث الحالة ويثبت التسليم."
                        : approving.role === "dispatcher"
                          ? "موظف العمليات يدير الطلبات والسائقين والعملاء."
                          : "المدير له كل الصلاحيات: الإعدادات والموظفين والعمولات."}
                    </Muted>
                    {approving.role === "driver" && (
                      <>
                        <Text style={s.label}>ربطه بسائق</Text>
                        <Segmented
                          options={[{ value: "", label: "➕ سائق جديد" }, ...unlinked.concat(linked ? [linked] : []).map((d) => ({ value: d.id, label: d.name }))]}
                          value={approving.driver}
                          onChange={(driver) => setApproving({ ...approving, driver })}
                        />
                        {!approving.driver && <Field label="رقم جوال السائق" value={approving.phone} onChangeText={(phone) => setApproving({ ...approving, phone })} keyboardType="phone-pad" />}
                      </>
                    )}
                    <Row style={{ marginTop: 8 }}>
                      <Button label="إلغاء" variant="ghost" onPress={() => setApproving(null)} style={{ flex: 1 }} />
                      <Button label="حفظ" icon="checkmark" onPress={() => approve(approving)} style={{ flex: 1 }} />
                    </Row>
                  </View>
                )}
              </View>
            );
          })}
        </Card>
      )}

      {isManager && isEmpty && (
        <Button label="إضافة بيانات تجريبية (مطاعم وعملاء وسائقين)" variant="outline" icon="sparkles-outline" onPress={addDemoData} style={{ marginBottom: 12 }} />
      )}
      {isManager && !isEmpty && orders.length === 0 && (
        <Button
          label="إضافة طلبات تجريبية (آخر 14 يوم)"
          variant="outline"
          icon="sparkles-outline"
          onPress={() => confirm("طلبات تجريبية", "بنضيف 60 طلب تجريبي مسلّم لآخر 14 يوم عشان تجرب التقارير. تكمل؟", addDemoOrders, "إضافة")}
          style={{ marginBottom: 12 }}
        />
      )}

      <Button
        label={t("logout")}
        variant="danger"
        icon="log-out-outline"
        onPress={() =>
          confirm(t("logout"), t("logout_q"), async () => {
            await clearCache();
            await signOut();
          }, t("logout_yes"))
        }
      />

      <Muted style={{ marginTop: 24 }}>{session?.user.email} · واصل — {t("app_tagline")} 3.5.0</Muted>
    </ScrollView>
  );
}

function ThemeCard() {
  const { pref, setPref } = useThemeMode();
  return (
    <Card>
      <Title>{t("night_mode")}</Title>
      <Segmented<ThemePref>
        options={[
          { value: "system", label: t("theme_system") },
          { value: "light", label: t("theme_light") },
          { value: "dark", label: t("theme_dark") },
        ]}
        value={pref}
        onChange={setPref}
      />
    </Card>
  );
}
