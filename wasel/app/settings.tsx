import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useAuth } from "../src/auth";
import { Badge, Button, Card, Muted, Row, s, Title } from "../src/components/ui";
import { confirm, notify } from "../src/confirm";
import { useStore } from "../src/store";
import { supabase } from "../src/supabase";
import { colors } from "../src/theme";

type StaffRow = { user_id: string; email: string; approved: boolean };

export default function Settings() {
  const { session, signOut } = useAuth();
  const { orders, drivers, customers, restaurants, online, reload, addDemoData, addDemoOrders } = useStore();
  const [staff, setStaff] = useState<StaffRow[]>([]);

  const loadStaff = useCallback(async () => {
    const { data } = await supabase.from("staff").select("user_id,email,approved").order("created_at");
    setStaff(data ?? []);
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const setApproved = async (id: string, approved: boolean) => {
    const { error } = await supabase.from("staff").update({ approved }).eq("user_id", id);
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

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Card>
        <Row>
          <Title>الاتصال بالسيرفر</Title>
          <Badge label={online ? "متصل" : "غير متصل"} color={online ? colors.success : colors.danger} />
        </Row>
        <Text style={s.text}>الطلبات: {orders.length} · السائقين: {drivers.length}</Text>
        <Text style={s.text}>العملاء: {customers.length} · المطاعم: {restaurants.length}</Text>
        <Button label="تحديث البيانات" variant="outline" icon="refresh" onPress={reload} style={{ marginTop: 12 }} />
      </Card>

      <Card>
        <Row>
          <Title>الموظفين والسائقين</Title>
          {pending > 0 && <Badge label={`${pending} بانتظار`} color={colors.warning} />}
        </Row>
        <Muted style={{ marginBottom: 8 }}>أي أحد يسوي حساب جديد يظهر هنا، وما يقدر يدخل إلا بعد موافقتك.</Muted>
        {staff.map((m) => {
          const me = m.user_id === session?.user.id;
          return (
            <View key={m.user_id} style={{ paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border }}>
              <Row>
                <Text style={[s.text, { flex: 1 }]} numberOfLines={1}>
                  {m.email} {me ? "(أنت)" : ""}
                </Text>
                <Badge label={m.approved ? "معتمد" : "بانتظار الموافقة"} color={m.approved ? colors.success : colors.warning} />
              </Row>
              {!me && (
                <Row style={{ justifyContent: "flex-start", marginTop: 8 }}>
                  {m.approved ? (
                    <Button label="إيقاف" variant="outline" onPress={() => setApproved(m.user_id, false)} />
                  ) : (
                    <Button label="موافقة" icon="checkmark" onPress={() => setApproved(m.user_id, true)} />
                  )}
                  <Button
                    label="حذف"
                    variant="ghost"
                    onPress={() => confirm("حذف الحساب", `تبي تحذف ${m.email} من الموظفين؟`, () => removeStaff(m.user_id), "حذف")}
                  />
                </Row>
              )}
            </View>
          );
        })}
      </Card>

      {isEmpty && (
        <Button
          label="إضافة بيانات تجريبية (مطاعم وعملاء وسائقين)"
          variant="outline"
          icon="sparkles-outline"
          onPress={addDemoData}
          style={{ marginBottom: 12 }}
        />
      )}

      {!isEmpty && orders.length === 0 && (
        <Button
          label="إضافة طلبات تجريبية (آخر 14 يوم)"
          variant="outline"
          icon="sparkles-outline"
          onPress={() => confirm("طلبات تجريبية", "بنضيف 60 طلب تجريبي مسلّم لآخر 14 يوم عشان تجرب التقارير. تكمل؟", addDemoOrders, "إضافة")}
          style={{ marginBottom: 12 }}
        />
      )}

      <Button
        label="تسجيل خروج"
        variant="danger"
        icon="log-out-outline"
        onPress={() =>
          confirm("تسجيل خروج", "تبي تطلع من حسابك؟", async () => {
            await AsyncStorage.removeItem("wasel:cache:v2");
            await signOut();
          }, "خروج")
        }
      />

      <Muted style={{ marginTop: 24 }}>
        {session?.user.email} · واصل — إدارة التوصيل 2.0.0
      </Muted>
    </ScrollView>
  );
}
