import { router, Stack } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { usePermissions } from "../src/auth";
import { useCash } from "../src/cash";
import { SettleModal, SettlementRow } from "../src/components/CashParts";
import { Badge, Button, Card, Muted, Row, s, Segmented, StatCard, Title } from "../src/components/ui";
import { confirm } from "../src/confirm";
import { useStore } from "../src/store";
import { colors, formatMoney, startOfDay } from "../src/theme";
import type { Driver } from "../src/types";
import { formatDuration, minutesSince } from "../src/utils";

/** تحصيل الكاش: كم مع كل سائق، استلام الكاش، وسجل التسليمات */
export default function CashScreen() {
  const { drivers, orders, company } = useStore();
  const { isAdmin } = usePermissions();
  const { byDriver, settlements, loading, reload, settle, removeSettlement } = useCash();
  const [settling, setSettling] = useState<Driver | null>(null);
  const [tab, setTab] = useState<"drivers" | "history">("drivers");

  const limit = company.cashLimit;
  const rows = useMemo(
    () =>
      drivers
        .map((d) => ({ driver: d, b: byDriver.get(d.id) }))
        .sort((a, b) => (b.b?.due ?? 0) - (a.b?.due ?? 0)),
    [drivers, byDriver]
  );
  const totalDue = rows.reduce((a, r) => a + Math.max(0, r.b?.due ?? 0), 0);
  const overLimit = rows.filter((r) => limit > 0 && (r.b?.due ?? 0) >= limit).length;
  const today = startOfDay();
  const cashToday = orders.filter((o) => o.cashCollected != null && (o.deliveredAt ?? 0) >= today).reduce((a, o) => a + (o.cashCollected ?? 0), 0);
  const settledToday = settlements.filter((x) => x.createdAt >= today).reduce((a, x) => a + x.amount, 0);
  const shortOrders = orders.filter((o) => o.cashCollected != null && o.cashCollected + 0.0005 < o.amount + o.deliveryFee && (o.deliveredAt ?? 0) >= today - 6 * 864e5);
  const name = (id: string) => drivers.find((d) => d.id === id)?.name ?? "سائق محذوف";

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}>
      <Stack.Screen options={{ title: "تحصيل الكاش" }} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <StatCard label="كاش عند السائقين" value={formatMoney(totalDue)} icon="cash-outline" color={totalDue > 0 ? colors.warning : colors.success} />
        <StatCard label="سائقين تجاوزوا الحد" value={overLimit} icon="alert-circle-outline" color={overLimit ? colors.danger : colors.muted} />
        <StatCard label="كاش محصّل اليوم" value={formatMoney(cashToday)} icon="trending-up-outline" color={colors.primary} />
        <StatCard label="مستلم بالمكتب اليوم" value={formatMoney(settledToday)} icon="business-outline" color={colors.success} />
      </View>

      {shortOrders.length > 0 && (
        <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerBg }}>
          <Text style={[s.bold, { color: colors.danger, marginBottom: 4 }]}>⚠️ فرق كاش في {shortOrders.length} طلب (آخر 7 أيام)</Text>
          {shortOrders.slice(0, 5).map((o) => (
            <Text key={o.id} style={[s.text, { marginBottom: 2 }]} onPress={() => router.push(`/order/${o.id}`)}>
              #{o.number} · {o.driverId ? name(o.driverId) : "-"}: المطلوب {formatMoney(o.amount + o.deliveryFee)} والمستلم {formatMoney(o.cashCollected!)}
            </Text>
          ))}
        </Card>
      )}

      <Segmented
        options={[
          { value: "drivers", label: "السائقين" },
          { value: "history", label: "سجل الاستلام" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ height: 8 }} />

      {tab === "drivers" &&
        rows.map(({ driver, b }) => {
          const due = b?.due ?? 0;
          const over = limit > 0 && due >= limit;
          const color = due <= 0.0005 ? colors.success : over ? colors.danger : colors.warning;
          return (
            <Card key={driver.id} onPress={() => router.push(`/driver/${driver.id}`)} style={over ? { borderColor: colors.danger, borderWidth: 1.5 } : undefined}>
              <Row>
                <Text style={[s.bold, { flex: 1 }]}>{driver.name}</Text>
                {over && <Badge label="تجاوز الحد" color={colors.danger} />}
                <Text style={[s.bold, { color, fontSize: 18 }]}>{formatMoney(Math.max(0, due))}</Text>
              </Row>
              <Muted style={{ marginTop: 4 }}>
                {b?.sinceLast ?? 0} طلب كاش من آخر تسليم
                {b?.oldestUnsettledAt ? ` · أقدمها من ${formatDuration(minutesSince(b.oldestUnsettledAt))}` : ""}
                {b?.lastSettlementAt ? ` · آخر تسليم قبل ${formatDuration(minutesSince(b.lastSettlementAt))}` : " · ما سلّم للحين"}
              </Muted>
              {due > 0.0005 && <Button label="استلام كاش" icon="cash-outline" variant="outline" onPress={() => setSettling(driver)} style={{ marginTop: 8 }} />}
            </Card>
          );
        })}
      {tab === "drivers" && rows.length === 0 && <Muted>ما فيه سائقين.</Muted>}

      {tab === "history" && (
        <>
          {settlements.length === 0 && <Muted>ما فيه عمليات استلام للحين.</Muted>}
          {settlements.map((x) => (
            <SettlementRow
              key={x.id}
              item={x}
              driverName={name(x.driverId)}
              onDelete={isAdmin ? () => confirm("حذف الاستلام", `تحذف استلام ${formatMoney(x.amount)}؟ راح يرجع المبلغ على السائق.`, () => removeSettlement(x.id)) : undefined}
            />
          ))}
        </>
      )}

      <Title style={{ marginTop: 12 }}>⚙️ الإعدادات</Title>
      <Muted>
        حد الكاش لكل سائق: {limit > 0 ? formatMoney(limit) : "بدون حد"} · {company.cashDeductShare ? "السائق يخصم نصيبه من الكاش" : "السائق يسلّم الكاش كامل"}
      </Muted>
      {isAdmin && <Button label="تغيير الإعدادات" variant="ghost" onPress={() => router.push("/company")} />}

      <SettleModal
        visible={!!settling}
        driverName={settling?.name ?? ""}
        due={settling ? (byDriver.get(settling.id)?.due ?? 0) : 0}
        onSubmit={(amount, note) => settle(settling!.id, amount, note)}
        onClose={() => setSettling(null)}
      />
    </ScrollView>
  );
}
