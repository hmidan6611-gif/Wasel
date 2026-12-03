import { router, Stack, useLocalSearchParams } from "expo-router";
import { Linking, ScrollView, Text, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Badge, Button, Card, Empty, Muted, Row, s, Segmented, Title } from "../../src/components/ui";
import { confirm } from "../../src/confirm";
import { useStore } from "../../src/store";
import { driverStatusColor, driverStatusLabel, formatMoney, startOfDay, timeAgo } from "../../src/theme";
import type { DriverStatus } from "../../src/types";

export default function DriverDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { drivers, orders, setDriverStatus, removeDriver } = useStore();
  const d = drivers.find((x) => x.id === id);
  if (!d) return <Empty text="السائق غير موجود" />;

  const mine = orders.filter((o) => o.driverId === d.id);
  const active = mine.filter((o) => o.status === "assigned" || o.status === "picked");
  const todayDelivered = mine.filter((o) => o.status === "delivered" && (o.deliveredAt ?? 0) >= startOfDay());
  const totalDelivered = mine.filter((o) => o.status === "delivered");
  const feesToday = todayDelivered.reduce((a, o) => a + o.deliveryFee, 0);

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

      <View style={{ flexDirection: "row", gap: 10 }}>
        <Card style={{ flex: 1 }}>
          <Muted>توصيلات اليوم</Muted>
          <Text style={[s.bold, { fontSize: 20 }]}>{todayDelivered.length}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Muted>رسوم اليوم</Muted>
          <Text style={[s.bold, { fontSize: 20 }]}>{formatMoney(feesToday)}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Muted>الإجمالي</Muted>
          <Text style={[s.bold, { fontSize: 20 }]}>{totalDelivered.length}</Text>
        </Card>
      </View>

      <Row style={{ marginBottom: 14 }}>
        <Button label="اتصال" icon="call-outline" onPress={() => Linking.openURL(`tel:${d.phone}`)} style={{ flex: 1 }} />
        <Button
          label="تتبع كهذا السائق"
          icon="navigate-outline"
          variant="outline"
          onPress={() => router.push({ pathname: "/driver/tracking", params: { driverId: d.id } })}
          style={{ flex: 1 }}
        />
      </Row>

      <Title>الطلبات النشطة ({active.length})</Title>
      {active.length === 0 ? <Muted>ما عنده طلبات نشطة.</Muted> : active.map((o) => <OrderCard key={o.id} order={o} />)}

      <View style={{ height: 20 }} />
      <Button
        label="حذف السائق"
        variant="ghost"
        icon="trash-outline"
        onPress={() =>
          confirm("حذف السائق", `تبي تحذف ${d.name}؟ طلباته النشطة بترجع "جديد".`, async () => {
            await removeDriver(d.id);
            router.back();
          }, "حذف")
        }
      />
    </ScrollView>
  );
}
