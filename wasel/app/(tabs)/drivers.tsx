import { tr } from "../../src/i18n";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, RefreshControl, ScrollView, Text, View } from "react-native";
import { DriversMap } from "../../src/components/DriversMap";
import { Badge, Button, Card, Empty, IconButton, Loading, Muted, OfflineBanner, Row, s, Title } from "../../src/components/ui";
import { useStore } from "../../src/store";
import { colors, driverStatusColor, driverStatusLabel, F, startOfDay, timeAgo } from "../../src/theme";
import { STALE_LOCATION_MS } from "../../src/utils";

export default function Drivers() {
  const { ready, online, drivers, restaurants, orders, reload } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  if (!ready) return <Loading />;

  const rank = { available: 0, busy: 1, offline: 2 } as const;
  const sorted = [...drivers].sort((a, b) => rank[a.status] - rank[b.status] || b.lastSeen - a.lastSeen);
  const today = startOfDay();
  const counts = { available: 0, busy: 0, offline: 0 };
  drivers.forEach((d) => counts[d.status]++);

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
      <DriversMap drivers={drivers} restaurants={restaurants} />
      <Row style={{ marginTop: 10, justifyContent: "flex-start" }}>
        {(["available", "busy", "offline"] as const).map((st) => (
          <Badge key={st} label={`${driverStatusLabel[st]} ${counts[st]}`} color={driverStatusColor[st]} />
        ))}
      </Row>
      <Row style={{ marginVertical: 14 }}>
        <Button label={tr("إضافة سائق")} icon="person-add-outline" onPress={() => router.push("/driver/new")} style={{ flex: 1 }} />
        <Button label={tr("وضع السائق")} icon="navigate-outline" variant="outline" onPress={() => router.push("/driver/tracking")} style={{ flex: 1 }} />
      </Row>

      <Title>{tr("السائقين (")}{drivers.length})</Title>
      {sorted.length === 0 && <Empty text={tr("ما فيه سائقين، أضف أول سائق")} icon="bicycle-outline" />}
      {sorted.map((d) => {
        const mine = orders.filter((o) => o.driverId === d.id);
        const activeCount = mine.filter((o) => o.status === "assigned" || o.status === "picked").length;
        const doneToday = mine.filter((o) => o.status === "delivered" && (o.deliveredAt ?? 0) >= today).length;
        const stale = d.status !== "offline" && Date.now() - d.lastSeen > STALE_LOCATION_MS;
        return (
          <Card key={d.id} onPress={() => router.push(`/driver/${d.id}`)}>
            <Row>
              <View style={{ flex: 1 }}>
                <Text style={s.bold}>{d.name}</Text>
                <Muted>
                  {tr(d.vehicle)}{" "}{tr("· آخر ظهور")}{" "}{timeAgo(d.lastSeen)}
                </Muted>
              </View>
              <Row>
                <Badge label={driverStatusLabel[d.status]} color={driverStatusColor[d.status]} />
                <IconButton icon="call" onPress={() => Linking.openURL(`tel:${d.phone}`)} label={tr("اتصال")} />
              </Row>
            </Row>
            <Row style={{ marginTop: 8, justifyContent: "flex-start", gap: 14 }}>
              <Text style={s.text}>🛵 {activeCount}{" "}{tr("نشط")}</Text>
              <Text style={s.text}>✅ {doneToday}{" "}{tr("اليوم")}</Text>
              {stale && <Text style={{ color: colors.warning, fontFamily: F.semibold }}>{tr("⚠️ الموقع قديم")}</Text>}
            </Row>
          </Card>
        );
      })}
    </ScrollView>
  );
}
