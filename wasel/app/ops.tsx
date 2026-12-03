import { trDeep, tr } from "../src/i18n";
import { router, Stack } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { ProGate } from "../src/components/ProGate";
import { DriversMap } from "../src/components/DriversMap";
import { Badge, Bar, Button, Card, Muted, Row, s, StatCard, Title } from "../src/components/ui";
import { notify } from "../src/confirm";
import { atRiskOrders, companyHealth, detectAnomalies } from "../src/insights";
import { useStore } from "../src/store";
import { colors, driverStatusColor, driverStatusLabel, F, orderStatusColor, orderStatusLabel, startOfDay } from "../src/theme";
import type { Order, OrderStatus } from "../src/types";
import { formatDuration, minutesSince, rankDrivers } from "../src/utils";

const columns: OrderStatus[] = ["new", "assigned", "picked"];
const levelColor = { late: colors.danger, high: colors.warning, medium: "#CA8A04", ok: colors.success };
const levelLabel = trDeep({ late: "متأخر", high: "متوقع يتأخر", medium: "انتبه", ok: "" });

/** غرفة العمليات المباشرة: كل شي يتحدث لحظياً */
export default function OpsRoomGate() {
  return (
    <ProGate feature={tr("غرفة العمليات المباشرة")}>
      <OpsRoom />
    </ProGate>
  );
}

function OpsRoom() {
  const store = useStore();
  const { orders, drivers, restaurants, customers, ratings, company, reload, assignDriver, autoAssignAll } = store;
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const health = useMemo(() => companyHealth(store, company), [store, company]);
  const risks = useMemo(() => atRiskOrders(store, company.slaMinutes), [store, company]);
  const anomalies = useMemo(() => detectAnomalies(store, company), [store, company]);
  const riskOf = new Map(risks.map((r) => [r.order.id, r]));
  const active = orders.filter((o) => columns.includes(o.status));
  const today = orders.filter((o) => o.createdAt >= startOfDay());
  const doneToday = today.filter((o) => o.status === "delivered" && o.deliveredAt);
  const avgToday = doneToday.length ? Math.round(doneToday.reduce((a, o) => a + (o.deliveredAt! - o.createdAt) / 60000, 0) / doneToday.length) : 0;
  const idle = drivers.filter((d) => d.status === "available" && !active.some((o) => o.driverId === d.id));
  const waiting = active.filter((o) => o.status === "new");

  const dispatchAll = async () => {
    setBusy(true);
    const n = await autoAssignAll();
    setBusy(false);
    notify(tr("التوزيع الذكي"), n ? tr("تم توزيع {0} طلب على أنسب السائقين.", n) : tr("ما فيه طلبات أو سائقين متاحين."));
  };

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
      <Stack.Screen options={{ title: tr("غرفة العمليات") }} />

      <Card style={{ borderColor: health.color, borderWidth: 2 }}>
        <Row>
          <Title style={{ marginBottom: 0 }}>{tr("❤️ مؤشر صحة الشركة")}</Title>
          <Text style={{ fontSize: 26, fontFamily: F.bold, color: health.color }}>{health.score || "-"}</Text>
        </Row>
        <Muted style={{ marginBottom: 8 }}>{health.grade}{" "}{tr("· آخر 7 أيام")}</Muted>
        {health.parts.map((p) => (
          <View key={p.key} style={{ marginTop: 6 }}>
            <Row>
              <Text style={s.text}>{p.label}</Text>
              <Text style={s.muted}>{p.value}</Text>
            </Row>
            <Row style={{ marginTop: 3 }}>
              <Bar value={p.score} color={p.score >= 0.8 ? colors.success : p.score >= 0.5 ? colors.warning : colors.danger} />
            </Row>
          </View>
        ))}
        {health.tips.map((t, i) => (
          <Muted key={i} style={{ marginTop: 8 }}>
            💡 {t}
          </Muted>
        ))}
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <StatCard label={tr("طلبات نشطة")} value={active.length} icon="flash-outline" />
        <StatCard label={tr("متأخرة / متوقع تتأخر")} value={`${risks.filter((r) => r.level === "late").length} / ${risks.filter((r) => r.level === "high").length}`} icon="alarm-outline" color={colors.danger} />
        <StatCard label={tr("سائقين فاضين")} value={`${idle.length}/${drivers.filter((d) => d.status !== "offline").length}`} icon="bicycle-outline" color={colors.purple} />
        <StatCard label={tr("متوسط التوصيل اليوم")} value={avgToday ? formatDuration(avgToday) : "-"} icon="speedometer-outline" color={colors.success} />
      </View>

      {waiting.length > 0 && (
        <Button
          label={busy ? tr("جاري التوزيع...") : tr("⚡ وزّع {0} طلب منتظر تلقائياً", waiting.length)}
          onPress={dispatchAll}
          disabled={busy}
          style={{ marginBottom: 12 }}
        />
      )}

      {anomalies.length > 0 && (
        <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerBg }}>
          <Title>{tr("🚨 تنبيهات الأداء")}</Title>
          {anomalies.map((a, i) => (
            <Pressable key={i} disabled={!a.driverId} onPress={() => a.driverId && router.push(`/driver/${a.driverId}`)} style={{ paddingVertical: 5 }}>
              <Text style={[s.bold, { color: a.severity === "high" ? colors.danger : colors.warning }]}>{a.title}</Text>
              <Muted>{a.detail}</Muted>
            </Pressable>
          ))}
        </Card>
      )}

      {risks.length > 0 && (
        <Card>
          <Title>{tr("⏳ توقع التأخير")}</Title>
          {risks.slice(0, 10).map((r) => {
            const best = r.order.status === "new" ? rankDrivers(drivers, orders, restaurants.find((x) => x.id === r.order.restaurantId), undefined, ratings)[0] : undefined;
            return (
              <Row key={r.order.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: colors.border }}>
                <Pressable onPress={() => router.push(`/order/${r.order.id}`)} style={{ flex: 1 }}>
                  <Row style={{ justifyContent: "flex-start" }}>
                    <Text style={s.bold}>#{r.order.number}</Text>
                    <Badge label={levelLabel[r.level]} color={levelColor[r.level]} />
                  </Row>
                  <Muted>
                    {tr("مضى")}{" "}{r.elapsed}{" "}{tr("د · المتوقع")}{" "}{r.expectedTotal}{" "}{tr("د (الحد")}{" "}{company.slaMinutes}) · {r.reason}
                  </Muted>
                </Pressable>
                {best && <Button label={best.driver.name.split(" ")[0]} icon="flash-outline" onPress={() => assignDriver(r.order.id, best.driver.id)} style={{ paddingVertical: 8, paddingHorizontal: 10 }} />}
              </Row>
            );
          })}
        </Card>
      )}

      <Title>{tr("🗺️ الخريطة المباشرة")}</Title>
      <DriversMap drivers={drivers} restaurants={restaurants} height={300} />
      <View style={{ height: 14 }} />

      <Title>{tr("📋 لوحة الطلبات")}</Title>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {columns.map((st) => {
          const list = active.filter((o) => o.status === st).sort((a, b) => a.createdAt - b.createdAt);
          return (
            <View key={st} style={{ width: 250, backgroundColor: orderStatusColor[st] + "12", borderRadius: 14, padding: 10 }}>
              <Row style={{ marginBottom: 8 }}>
                <Text style={[s.bold, { color: orderStatusColor[st] }]}>{orderStatusLabel[st]}</Text>
                <Badge label={String(list.length)} color={orderStatusColor[st]} />
              </Row>
              {list.length === 0 && <Muted>—</Muted>}
              {list.map((o) => (
                <MiniOrder key={o.id} o={o} risk={riskOf.get(o.id)?.level} driverName={drivers.find((d) => d.id === o.driverId)?.name} place={restaurants.find((r) => r.id === o.restaurantId)?.name} customer={customers.find((c) => c.id === o.customerId)?.name} />
              ))}
            </View>
          );
        })}
      </ScrollView>

      <Title style={{ marginTop: 16 }}>{tr("🛵 السائقين")}</Title>
      {drivers
        .filter((d) => d.status !== "offline")
        .map((d) => {
          const load = active.filter((o) => o.driverId === d.id).length;
          return (
            <Card key={d.id} onPress={() => router.push(`/driver/${d.id}`)}>
              <Row>
                <Text style={s.bold}>{d.name}</Text>
                <Row>
                  <Muted>{load}{" "}{tr("طلب")}</Muted>
                  <Badge label={driverStatusLabel[d.status]} color={driverStatusColor[d.status]} />
                </Row>
              </Row>
              <Muted style={{ marginTop: 2 }}>
                {tr(d.vehicle)}{" "}{tr("· آخر موقع قبل")}{" "}{formatDuration(minutesSince(d.lastSeen))}
              </Muted>
            </Card>
          );
        })}
      {drivers.every((d) => d.status === "offline") && <Muted>{tr("ما فيه سائق متصل.")}</Muted>}
    </ScrollView>
  );
}

function MiniOrder({ o, risk, driverName, place, customer }: { o: Order; risk?: keyof typeof levelColor; driverName?: string; place?: string; customer?: string }) {
  return (
    <Pressable
      onPress={() => router.push(`/order/${o.id}`)}
      style={({ pressed }) => [
        { backgroundColor: colors.card, borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: risk ? 1.5 : 1, borderColor: risk ? levelColor[risk] : colors.border },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Row>
        <Text style={s.bold}>#{o.number}</Text>
        <Text style={[s.muted, risk ? { color: levelColor[risk], fontFamily: F.bold } : null]}>{formatDuration(minutesSince(o.createdAt))}</Text>
      </Row>
      <Text style={s.muted} numberOfLines={1}>
        {place ?? "-"} ← {customer ?? o.address.replace(/\s*🔗\s*\S+/g, "")}
      </Text>
      <Text style={[s.muted, { color: driverName ? colors.text : colors.danger }]} numberOfLines={1}>
        🛵 {driverName ?? tr("بدون سائق")}
        {o.status === "assigned" && !o.acceptedAt ? tr(" · ينتظر القبول") : ""}
      </Text>
    </Pressable>
  );
}
