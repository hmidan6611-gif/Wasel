import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, ScrollView, Share, Text, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Badge, Button, Card, Divider, Empty, Muted, Row, s, Segmented, Title } from "../../src/components/ui";
import { confirm } from "../../src/confirm";
import { useStore } from "../../src/store";
import { colors, driverStatusColor, driverStatusLabel, formatMoney, startOfDay, timeAgo } from "../../src/theme";
import type { DriverStatus } from "../../src/types";
import { formatDuration, whatsappUrl } from "../../src/utils";

type Period = "1" | "7" | "30";
const DAY = 86400000;

export default function DriverDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { drivers, orders, setDriverStatus, removeDriver } = useStore();
  const [period, setPeriod] = useState<Period>("1");
  const d = drivers.find((x) => x.id === id);

  const stats = useMemo(() => {
    const from = startOfDay() - (Number(period) - 1) * DAY;
    const mine = orders.filter((o) => o.driverId === id);
    const delivered = mine.filter((o) => o.status === "delivered" && (o.deliveredAt ?? o.updatedAt) >= from);
    const fees = delivered.reduce((a, o) => a + o.deliveryFee, 0);
    // النقد اللي مع السائق = قيمة الطلبات + رسوم التوصيل (الدفع عند الاستلام)
    const cash = delivered.reduce((a, o) => a + o.amount + o.deliveryFee, 0);
    const times = delivered.filter((o) => o.deliveredAt).map((o) => (o.deliveredAt! - o.createdAt) / 60000);
    const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
    const active = mine.filter((o) => o.status === "assigned" || o.status === "picked");
    return { delivered, fees, cash, avg, active, total: mine.filter((o) => o.status === "delivered").length };
  }, [orders, id, period]);

  if (!d) return <Empty text="السائق غير موجود" />;

  const periodLabel = period === "1" ? "اليوم" : `آخر ${period} أيام`;
  const settlement = [
    `📋 تسوية السائق ${d.name} — ${periodLabel}`,
    `عدد التوصيلات: ${stats.delivered.length}`,
    `رسوم التوصيل: ${formatMoney(stats.fees)}`,
    `المبلغ المحصّل من العملاء: ${formatMoney(stats.cash)}`,
    "",
    ...stats.delivered.map((o) => `#${o.number} — ${formatMoney(o.amount + o.deliveryFee)}`),
  ].join("\n");

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: d.name }} />
      <Card>
        <Row>
          <Text style={s.bold}>{d.name}</Text>
          <Badge label={driverStatusLabel[d.status]} color={driverStatusColor[d.status]} />
        </Row>
        <Muted style={{ marginTop: 4 }}>
          {d.vehicle} · {d.phone} · آخر ظهور {timeAgo(d.lastSeen)}
        </Muted>
        <View style={{ height: 12 }} />
        <Segmented<DriverStatus>
          options={(["available", "busy", "offline"] as DriverStatus[]).map((v) => ({ value: v, label: driverStatusLabel[v] }))}
          value={d.status}
          onChange={(v) => setDriverStatus(d.id, v)}
        />
      </Card>

      <Row style={{ marginBottom: 14 }}>
        <Button label="اتصال" icon="call-outline" onPress={() => Linking.openURL(`tel:${d.phone}`)} style={{ flex: 1 }} />
        <Button label="واتساب" icon="logo-whatsapp" variant="outline" onPress={() => Linking.openURL(whatsappUrl(d.phone))} style={{ flex: 1 }} />
      </Row>

      <Segmented
        options={[
          { value: "1", label: "اليوم" },
          { value: "7", label: "7 أيام" },
          { value: "30", label: "30 يوم" },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
        <Card style={{ flex: 1 }}>
          <Muted>توصيلات</Muted>
          <Text style={[s.bold, { fontSize: 20 }]}>{stats.delivered.length}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Muted>رسوم التوصيل</Muted>
          <Text style={[s.bold, { fontSize: 16 }]}>{formatMoney(stats.fees)}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Muted>متوسط الوقت</Muted>
          <Text style={[s.bold, { fontSize: 16 }]}>{stats.avg ? formatDuration(stats.avg) : "-"}</Text>
        </Card>
      </View>

      <Card style={{ borderColor: colors.warning, backgroundColor: "#FFFBEB" }}>
        <Title>💵 التسوية النقدية — {periodLabel}</Title>
        <Row>
          <Text style={s.muted}>المبلغ المحصّل من العملاء</Text>
          <Text style={[s.bold, { fontSize: 18 }]}>{formatMoney(stats.cash)}</Text>
        </Row>
        <Divider />
        <Muted>إذا الدفع عند الاستلام: هذا المبلغ المفروض يسلّمه السائق للشركة.</Muted>
        <Button label="مشاركة كشف التسوية" variant="outline" icon="share-outline" onPress={() => Share.share({ message: settlement })} style={{ marginTop: 10 }} />
      </Card>
      <Muted style={{ marginBottom: 12 }}>إجمالي توصيلاته (آخر 90 يوم): {stats.total}</Muted>

      <Button
        label="فتح وضع السائق لهذا السائق"
        icon="navigate-outline"
        variant="outline"
        onPress={() => router.push({ pathname: "/driver/tracking", params: { driverId: d.id } })}
        style={{ marginBottom: 14 }}
      />

      <Title>الطلبات النشطة ({stats.active.length})</Title>
      {stats.active.length === 0 ? <Muted>ما عنده طلبات نشطة.</Muted> : stats.active.map((o) => <OrderCard key={o.id} order={o} />)}

      {stats.delivered.length > 0 && (
        <>
          <Title style={{ marginTop: 14 }}>تم تسليمها — {periodLabel}</Title>
          {[...stats.delivered]
            .sort((a, b) => (b.deliveredAt ?? 0) - (a.deliveredAt ?? 0))
            .slice(0, 30)
            .map((o) => (
              <OrderCard key={o.id} order={o} />
            ))}
        </>
      )}

      <View style={{ height: 20 }} />
      <Row>
        <Button label="تعديل" variant="outline" icon="create-outline" onPress={() => router.push({ pathname: "/driver/new", params: { id: d.id } })} style={{ flex: 1 }} />
        <Button
          label="حذف"
          variant="ghost"
          icon="trash-outline"
          style={{ flex: 1 }}
          onPress={() =>
            confirm("حذف السائق", `تبي تحذف ${d.name}؟ طلباته النشطة بترجع "جديد".`, async () => {
              await removeDriver(d.id);
              router.back();
            }, "حذف")
          }
        />
      </Row>
    </ScrollView>
  );
}
