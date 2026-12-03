import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { DriversMap } from "../../src/components/DriversMap";
import { Badge, Button, Card, Empty, Loading, Row, s, Title } from "../../src/components/ui";
import { useStore } from "../../src/store";
import { driverStatusColor, driverStatusLabel, timeAgo } from "../../src/theme";

export default function Drivers() {
  const { ready, drivers, restaurants, orders } = useStore();
  if (!ready) return <Loading />;

  const order = { available: 0, busy: 1, offline: 2 } as const;
  const sorted = [...drivers].sort((a, b) => order[a.status] - order[b.status]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <DriversMap drivers={drivers} restaurants={restaurants} />
      <Row style={{ marginVertical: 14 }}>
        <Button label="إضافة سائق" icon="person-add-outline" onPress={() => router.push("/driver/new")} style={{ flex: 1 }} />
        <Button label="وضع السائق" icon="navigate-outline" variant="outline" onPress={() => router.push("/driver/tracking")} style={{ flex: 1 }} />
      </Row>

      <Title>السائقين ({drivers.length})</Title>
      {sorted.length === 0 && <Empty text="ما فيه سائقين، أضف أول سائق" icon="bicycle-outline" />}
      {sorted.map((d) => {
        const activeCount = orders.filter((o) => o.driverId === d.id && (o.status === "assigned" || o.status === "picked")).length;
        return (
          <Card key={d.id} onPress={() => router.push(`/driver/${d.id}`)}>
            <Row>
              <Text style={s.bold}>{d.name}</Text>
              <Badge label={driverStatusLabel[d.status]} color={driverStatusColor[d.status]} />
            </Row>
            <Row style={{ marginTop: 6 }}>
              <Text style={s.muted}>
                {d.vehicle} · {d.phone}
              </Text>
              <Text style={s.muted}>آخر ظهور {timeAgo(d.lastSeen)}</Text>
            </Row>
            {activeCount > 0 && (
              <View style={{ marginTop: 6 }}>
                <Text style={s.text}>معه {activeCount} طلب نشط</Text>
              </View>
            )}
          </Card>
        );
      })}
    </ScrollView>
  );
}
