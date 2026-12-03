import { tr } from "../../src/i18n";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Linking, ScrollView, Text, View } from "react-native";
import { DriverRecord } from "../../src/components/DriverRecord";
import { OrderCard } from "../../src/components/OrderCard";
import { Badge, Button, Card, Empty, Muted, Row, s, Segmented, Title } from "../../src/components/ui";
import { confirm } from "../../src/confirm";
import { useStore } from "../../src/store";
import { driverStatusColor, driverStatusLabel, timeAgo } from "../../src/theme";
import type { DriverStatus } from "../../src/types";
import { whatsappUrl } from "../../src/utils";

export default function DriverDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { drivers, orders, company, setDriverStatus, removeDriver } = useStore();
  const d = drivers.find((x) => x.id === id);
  const active = orders.filter((o) => o.driverId === id && (o.status === "assigned" || o.status === "picked"));

  if (!d) return <Empty text={tr("السائق غير موجود")} />;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: d.name }} />
      <Card>
        <Row>
          <Text style={s.bold}>{d.name}</Text>
          <Badge label={driverStatusLabel[d.status]} color={driverStatusColor[d.status]} />
        </Row>
        <Muted style={{ marginTop: 4 }}>
          {tr(d.vehicle)} · {d.phone}{" "}{tr("· آخر ظهور")}{" "}{timeAgo(d.lastSeen)}
        </Muted>
        <Muted>
          {tr("نسبة السائق من التوصيل:")}{" "}{d.commissionPct ?? company.driverSharePct}%{d.commissionPct == null ? tr(" (نسبة الشركة)") : ""}
          {d.userId ? tr(" · مربوط بحساب دخول ✅") : tr(" · بدون حساب دخول")}
        </Muted>
        <View style={{ height: 12 }} />
        <Segmented<DriverStatus>
          options={(["available", "busy", "offline"] as DriverStatus[]).map((v) => ({ value: v, label: driverStatusLabel[v] }))}
          value={d.status}
          onChange={(v) => setDriverStatus(d.id, v)}
        />
      </Card>

      <Row style={{ marginBottom: 14 }}>
        <Button label={tr("اتصال")} icon="call-outline" onPress={() => Linking.openURL(`tel:${d.phone}`)} style={{ flex: 1 }} />
        <Button label={tr("واتساب")} icon="logo-whatsapp" variant="outline" onPress={() => Linking.openURL(whatsappUrl(d.phone))} style={{ flex: 1 }} />
      </Row>

      <DriverRecord driverId={d.id} />
      <View style={{ height: 14 }} />

      <Button
        label={tr("فتح وضع السائق لهذا السائق")}
        icon="navigate-outline"
        variant="outline"
        onPress={() => router.push({ pathname: "/driver/tracking", params: { driverId: d.id } })}
        style={{ marginBottom: 14 }}
      />

      <Title>{tr("الطلبات النشطة (")}{active.length})</Title>
      {active.length === 0 ? <Muted>{tr("ما عنده طلبات نشطة.")}</Muted> : active.map((o) => <OrderCard key={o.id} order={o} />)}

      <View style={{ height: 20 }} />
      <Row>
        <Button label={tr("تعديل")} variant="outline" icon="create-outline" onPress={() => router.push({ pathname: "/driver/new", params: { id: d.id } })} style={{ flex: 1 }} />
        <Button
          label={tr("حذف")}
          variant="ghost"
          icon="trash-outline"
          style={{ flex: 1 }}
          onPress={() =>
            confirm(tr("حذف السائق"), tr("تبي تحذف {0}؟ طلباته النشطة بترجع \"جديد\".", d.name), async () => {
              await removeDriver(d.id);
              router.back();
            }, tr("حذف"))
          }
        />
      </Row>
    </ScrollView>
  );
}
