import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Button, Card, Empty, Loading, Muted, OfflineBanner, Row, s, StatCard, Title } from "../../src/components/ui";
import { isActive, useStore } from "../../src/store";
import { colors, formatMoney, startOfDay } from "../../src/theme";
import { formatDuration, formatKm, isLate, minutesSince, rankDrivers } from "../../src/utils";

export default function Dashboard() {
  const { ready, online, orders, drivers, restaurants, reload, assignDriver } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  // نعيد الرسم كل دقيقة عشان تتحدث الأوقات والتأخير
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 60000);
    return () => clearInterval(t);
  }, []);

  if (!ready) return <Loading />;

  const today = startOfDay();
  const yesterday = today - 86400000;
  const todays = orders.filter((o) => o.createdAt >= today);
  const yesterdays = orders.filter((o) => o.createdAt >= yesterday && o.createdAt < today);
  const delivered = todays.filter((o) => o.status === "delivered");
  const active = orders.filter(isActive);
  const revenue = delivered.reduce((sum, o) => sum + o.amount + o.deliveryFee, 0);
  const fees = delivered.reduce((sum, o) => sum + o.deliveryFee, 0);
  const available = drivers.filter((d) => d.status === "available").length;
  const online_ = drivers.filter((d) => d.status !== "offline").length;
  const waiting = orders.filter((o) => o.status === "new").sort((a, b) => a.createdAt - b.createdAt);
  const late = active.filter(isLate).sort((a, b) => a.createdAt - b.createdAt);
  const recent = [...orders].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const times = delivered.filter((o) => o.deliveredAt).map((o) => (o.deliveredAt! - o.createdAt) / 60000);
  const avgTime = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
  const diff = todays.length - yesterdays.length;

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await reload();
            setRefreshing(false);
          }}
        />
      }
    >
      <OfflineBanner online={online} onRetry={reload} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <StatCard label={`طلبات اليوم${diff ? ` (${diff > 0 ? "+" : ""}${diff} عن أمس)` : ""}`} value={todays.length} icon="receipt-outline" />
        <StatCard label="طلبات نشطة" value={active.length} icon="time-outline" color={colors.warning} />
        <StatCard label="تم تسليمها اليوم" value={delivered.length} icon="checkmark-done-outline" color={colors.success} />
        <StatCard label={`سائقين متاحين (${online_} متصل)`} value={`${available}/${drivers.length}`} icon="bicycle-outline" color={colors.purple} />
      </View>

      <View style={[s.card, { backgroundColor: colors.primary, borderColor: colors.primary }]}>
        <Text style={[s.muted, { color: "#CFFAFE" }]}>إيرادات اليوم (الطلبات المسلّمة)</Text>
        <Text style={{ color: "#fff", fontSize: 28, fontWeight: "800", marginTop: 4, textAlign: "left" }}>{formatMoney(revenue)}</Text>
        <Text style={{ color: "#CFFAFE", marginTop: 4, textAlign: "left" }}>
          منها رسوم توصيل {formatMoney(fees)}
          {avgTime ? ` · متوسط التوصيل ${formatDuration(avgTime)}` : ""}
        </Text>
      </View>

      <Row style={{ marginBottom: 16 }}>
        <Button label="طلب جديد" icon="add-circle-outline" onPress={() => router.push("/order/new")} style={{ flex: 1 }} />
        <Button label="وضع السائق" icon="navigate-outline" variant="outline" onPress={() => router.push("/driver/tracking")} style={{ flex: 1 }} />
      </Row>

      {late.length > 0 && (
        <Card style={{ borderColor: colors.danger, backgroundColor: "#FEF2F2" }}>
          <Text style={[s.bold, { color: colors.danger }]}>🚨 {late.length} طلب متأخر</Text>
          {late.slice(0, 4).map((o) => (
            <Pressable key={o.id} onPress={() => router.push(`/order/${o.id}`)} style={{ paddingVertical: 6 }}>
              <Text style={s.text}>
                طلب #{o.number} — مضى {formatDuration(minutesSince(o.createdAt))}
              </Text>
            </Pressable>
          ))}
        </Card>
      )}

      {waiting.length > 0 && (
        <Card style={{ borderColor: colors.info, backgroundColor: "#EFF6FF" }}>
          <Text style={[s.bold, { color: colors.info }]}>⚠️ {waiting.length} طلب بانتظار تعيين سائق</Text>
          {waiting.slice(0, 5).map((o) => {
            const best = rankDrivers(drivers, orders, restaurants.find((r) => r.id === o.restaurantId))[0];
            return (
              <Row key={o.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: "#DBEAFE" }}>
                <Pressable onPress={() => router.push(`/order/${o.id}`)} style={{ flex: 1 }}>
                  <Text style={s.text}>طلب #{o.number}</Text>
                  <Muted>{restaurants.find((r) => r.id === o.restaurantId)?.name ?? ""} · قبل {formatDuration(minutesSince(o.createdAt))}</Muted>
                </Pressable>
                {best ? (
                  <Button
                    label={`${best.driver.name.split(" ")[0]}${best.km != null ? ` · ${formatKm(best.km)}` : ""}`}
                    icon="flash-outline"
                    onPress={() => assignDriver(o.id, best.driver.id)}
                    style={{ paddingVertical: 8, paddingHorizontal: 10 }}
                  />
                ) : (
                  <Muted>ما فيه سائق</Muted>
                )}
              </Row>
            );
          })}
          <Muted style={{ marginTop: 6 }}>⚡ يعيّن أنسب سائق: المتاح والأقرب للمطعم.</Muted>
        </Card>
      )}

      <Title>آخر الطلبات</Title>
      {recent.length === 0 ? <Empty text="ما فيه طلبات للحين" /> : recent.map((o) => <OrderCard key={o.id} order={o} />)}
    </ScrollView>
  );
}
