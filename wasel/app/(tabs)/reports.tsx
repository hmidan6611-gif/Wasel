import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Card, Loading, Row, s, Segmented, StatCard, Title } from "../../src/components/ui";
import { useStore } from "../../src/store";
import { colors, formatMoney, startOfDay } from "../../src/theme";

type Period = "1" | "7" | "30";
const DAY = 24 * 3600000;

export default function Reports() {
  const { ready, orders, drivers, restaurants } = useStore();
  const [period, setPeriod] = useState<Period>("7");

  const r = useMemo(() => {
    const days = Number(period);
    const from = startOfDay() - (days - 1) * DAY;
    const inRange = orders.filter((o) => o.createdAt >= from);
    const delivered = inRange.filter((o) => o.status === "delivered");
    const cancelled = inRange.filter((o) => o.status === "cancelled");
    const sales = delivered.reduce((a, o) => a + o.amount, 0);
    const fees = delivered.reduce((a, o) => a + o.deliveryFee, 0);
    const times = delivered.filter((o) => o.deliveredAt).map((o) => (o.deliveredAt! - o.createdAt) / 60000);
    const avgTime = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;

    // طلبات كل يوم (آخر 7 أيام على الأقل للرسم)
    const chartDays = Math.max(days, 7) > 14 ? 14 : Math.max(days, 7);
    const chart = Array.from({ length: chartDays }, (_, i) => {
      const dayStart = startOfDay() - (chartDays - 1 - i) * DAY;
      const count = orders.filter((o) => o.createdAt >= dayStart && o.createdAt < dayStart + DAY && o.status !== "cancelled").length;
      const d = new Date(dayStart);
      return { label: `${d.getDate()}/${d.getMonth() + 1}`, count };
    });

    const byDriver = drivers
      .map((d) => ({ name: d.name, count: delivered.filter((o) => o.driverId === d.id).length }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);

    const byRestaurant = restaurants
      .map((x) => {
        const list = delivered.filter((o) => o.restaurantId === x.id);
        return { name: x.name, count: list.length, total: list.reduce((a, o) => a + o.amount, 0) };
      })
      .filter((x) => x.count > 0)
      .sort((a, b) => b.total - a.total);

    return { inRange, delivered, cancelled, sales, fees, avgTime, chart, byDriver, byRestaurant };
  }, [orders, drivers, restaurants, period]);

  if (!ready) return <Loading />;

  const max = Math.max(1, ...r.chart.map((c) => c.count));
  const successRate = r.inRange.length ? Math.round((r.delivered.length / r.inRange.length) * 100) : 0;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Segmented
        options={[
          { value: "1", label: "اليوم" },
          { value: "7", label: "آخر 7 أيام" },
          { value: "30", label: "آخر 30 يوم" },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
        <StatCard label="إجمالي الطلبات" value={r.inRange.length} icon="receipt-outline" />
        <StatCard label="نسبة التسليم" value={`${successRate}%`} icon="checkmark-circle-outline" color={colors.success} />
        <StatCard label="ملغية" value={r.cancelled.length} icon="close-circle-outline" color={colors.danger} />
        <StatCard label="متوسط وقت التوصيل" value={`${r.avgTime} د`} icon="timer-outline" color={colors.warning} />
      </View>

      <Card>
        <Row>
          <Text style={s.muted}>المبيعات</Text>
          <Text style={s.bold}>{formatMoney(r.sales)}</Text>
        </Row>
        <Row style={{ marginTop: 8 }}>
          <Text style={s.muted}>رسوم التوصيل</Text>
          <Text style={s.bold}>{formatMoney(r.fees)}</Text>
        </Row>
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 10 }} />
        <Row>
          <Text style={s.bold}>الإجمالي</Text>
          <Text style={[s.bold, { color: colors.primary, fontSize: 18 }]}>{formatMoney(r.sales + r.fees)}</Text>
        </Row>
      </Card>

      <Card>
        <Title>الطلبات اليومية</Title>
        <View style={{ flexDirection: "row", alignItems: "flex-end", height: 150, gap: 4 }}>
          {r.chart.map((c, i) => (
            <View key={i} style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ fontSize: 10, color: colors.muted, marginBottom: 2 }}>{c.count || ""}</Text>
              <View
                style={{
                  width: "70%",
                  height: Math.max(3, (c.count / max) * 110),
                  backgroundColor: i === r.chart.length - 1 ? colors.primary : colors.primary + "66",
                  borderRadius: 4,
                }}
              />
              <Text style={{ fontSize: 9, color: colors.muted, marginTop: 4 }}>{c.label}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <Title>أفضل السائقين</Title>
        {r.byDriver.length === 0 && <Text style={s.muted}>ما فيه بيانات</Text>}
        {r.byDriver.map((d, i) => (
          <Row key={d.name} style={{ paddingVertical: 6 }}>
            <Text style={s.text}>
              {i + 1}. {d.name}
            </Text>
            <Text style={s.bold}>{d.count} توصيلة</Text>
          </Row>
        ))}
      </Card>

      <Card>
        <Title>المطاعم حسب المبيعات</Title>
        {r.byRestaurant.length === 0 && <Text style={s.muted}>ما فيه بيانات</Text>}
        {r.byRestaurant.map((x) => (
          <Row key={x.name} style={{ paddingVertical: 6 }}>
            <Text style={s.text}>
              {x.name} ({x.count})
            </Text>
            <Text style={s.bold}>{formatMoney(x.total)}</Text>
          </Row>
        ))}
      </Card>
    </ScrollView>
  );
}
