import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Button, Empty, Loading, Row, s, StatCard, Title } from "../../src/components/ui";
import { isActive, useStore } from "../../src/store";
import { colors, formatMoney, startOfDay } from "../../src/theme";

export default function Dashboard() {
  const { ready, orders, drivers } = useStore();
  if (!ready) return <Loading />;

  const today = startOfDay();
  const todays = orders.filter((o) => o.createdAt >= today);
  const delivered = todays.filter((o) => o.status === "delivered");
  const active = orders.filter(isActive);
  const revenue = delivered.reduce((sum, o) => sum + o.amount + o.deliveryFee, 0);
  const available = drivers.filter((d) => d.status === "available").length;
  const waiting = orders.filter((o) => o.status === "new");
  const recent = [...orders].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <StatCard label="طلبات اليوم" value={todays.length} icon="receipt-outline" />
        <StatCard label="طلبات نشطة" value={active.length} icon="time-outline" color={colors.warning} />
        <StatCard label="تم تسليمها اليوم" value={delivered.length} icon="checkmark-done-outline" color={colors.success} />
        <StatCard label="سائقين متاحين" value={`${available}/${drivers.length}`} icon="bicycle-outline" color={colors.purple} />
      </View>

      <View style={[s.card, { backgroundColor: colors.primary, borderColor: colors.primary }]}>
        <Text style={[s.muted, { color: "#CFFAFE" }]}>إيرادات اليوم (الطلبات المسلّمة)</Text>
        <Text style={{ color: "#fff", fontSize: 28, fontWeight: "800", marginTop: 4, textAlign: "left" }}>{formatMoney(revenue)}</Text>
      </View>

      <Row style={{ marginBottom: 16 }}>
        <Button label="طلب جديد" icon="add-circle-outline" onPress={() => router.push("/order/new")} style={{ flex: 1 }} />
        <Button label="وضع السائق" icon="navigate-outline" variant="outline" onPress={() => router.push("/driver/tracking")} style={{ flex: 1 }} />
      </Row>

      {waiting.length > 0 && (
        <View style={[s.card, { borderColor: colors.info, backgroundColor: "#EFF6FF" }]}>
          <Text style={[s.bold, { color: colors.info }]}>⚠️ {waiting.length} طلب بانتظار تعيين سائق</Text>
          <Text style={[s.muted, { marginTop: 4 }]}>افتح الطلب واختر سائق متاح.</Text>
        </View>
      )}

      <Title>آخر الطلبات</Title>
      {recent.length === 0 ? <Empty text="ما فيه طلبات للحين" /> : recent.map((o) => <OrderCard key={o.id} order={o} />)}
    </ScrollView>
  );
}
