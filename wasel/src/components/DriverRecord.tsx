import { useMemo, useState } from "react";
import { Share, Text, View } from "react-native";
import { usePermissions } from "../auth";
import { useCash } from "../cash";
import { CashSummary, SettleModal, SettlementRow } from "./CashParts";
import { confirm } from "../confirm";
import { violationType } from "../insights";
import { useStore } from "../store";
import { colors, formatDate, formatMoney, startOfDay } from "../theme";
import { formatDuration } from "../utils";
import { OrderCard } from "./OrderCard";
import { Badge, Button, Card, Divider, Field, Muted, Row, s, Segmented, Stars, Title } from "./ui";

type Period = "1" | "7" | "30";
const DAY = 86400000;

/** سجل السائق: الأرباح والعمولات، التقييمات، المخالفات، الطلبات */
export function DriverRecord({ driverId }: { driverId: string }) {
  const { drivers, orders, ratings, violations, company, addViolation, removeViolation } = useStore();
  const { isManager, isAdmin } = usePermissions();
  const cash = useCash(driverId);
  const [settling, setSettling] = useState(false);
  const [period, setPeriod] = useState<Period>("7");
  const [tab, setTab] = useState<"money" | "cash" | "ratings" | "violations" | "orders">("money");
  const [vType, setVType] = useState("manual");
  const [vNote, setVNote] = useState("");
  const [vPoints, setVPoints] = useState("1");
  const d = drivers.find((x) => x.id === driverId);

  const st = useMemo(() => {
    const from = startOfDay() - (Number(period) - 1) * DAY;
    const delivered = orders.filter((o) => o.driverId === driverId && o.status === "delivered" && (o.deliveredAt ?? o.updatedAt) >= from);
    const fees = delivered.reduce((a, o) => a + o.deliveryFee, 0);
    const cash = delivered.reduce((a, o) => a + (o.cashCollected ?? 0), 0);
    const kept = delivered.reduce((a, o) => a + (o.cashKept ?? 0), 0);
    const pct = d?.commissionPct ?? company.driverSharePct;
    const times = delivered.filter((o) => o.deliveredAt).map((o) => (o.deliveredAt! - o.createdAt) / 60000);
    const onTime = times.filter((m) => m <= company.slaMinutes).length;
    const myRatings = ratings.filter((r) => r.driverId === driverId);
    const myViolations = violations.filter((v) => v.driverId === driverId);
    return {
      delivered,
      fees,
      cash,
      kept,
      pct,
      earning: (fees * pct) / 100,
      companyShare: fees - (fees * pct) / 100,
      avg: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0,
      onTimePct: times.length ? Math.round((onTime / times.length) * 100) : null,
      ratings: myRatings,
      avgStars: myRatings.length ? myRatings.reduce((a, r) => a + r.driverStars, 0) / myRatings.length : null,
      violations: myViolations,
      points: myViolations.filter((v) => v.createdAt >= from).reduce((a, v) => a + v.points, 0),
      periodViolations: myViolations.filter((v) => v.createdAt >= from).length,
    };
  }, [orders, ratings, violations, driverId, period, d, company]);

  if (!d) return null;
  const periodLabel = period === "1" ? "اليوم" : `آخر ${period} أيام`;

  const statement = [
    `📋 كشف أرباح ${d.name} — ${periodLabel}`,
    `التوصيلات: ${st.delivered.length}`,
    `رسوم التوصيل: ${formatMoney(st.fees)}`,
    `نسبة السائق: ${st.pct}%`,
    `أرباح السائق: ${formatMoney(st.earning)}`,
    `حصة الشركة: ${formatMoney(st.companyShare)}`,
    `النقد المحصّل من العملاء: ${formatMoney(st.cash)}`,
    `المطلوب تسليمه للشركة من كاش الفترة: ${formatMoney(st.cash - st.kept)}`,
    `الكاش اللي معه الحين (كل الفترات): ${formatMoney(Math.max(0, cash.byDriver.get(driverId)?.due ?? 0))}`,
    st.points ? `نقاط المخالفات: ${st.points}` : "",
    "",
    ...st.delivered.map((o) => `#${o.number} — رسوم ${formatMoney(o.deliveryFee)} — ${formatDate(o.deliveredAt ?? o.updatedAt)}`),
  ]
    .filter((x) => x !== "")
    .join("\n");

  return (
    <View>
      <Segmented
        options={[
          { value: "1", label: "اليوم" },
          { value: "7", label: "7 أيام" },
          { value: "30", label: "30 يوم" },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, marginBottom: 6 }}>
        <Mini label="توصيلات" value={String(st.delivered.length)} />
        <Mini label="متوسط الوقت" value={st.avg ? formatDuration(st.avg) : "-"} />
        <Mini label="بالوقت" value={st.onTimePct != null ? `${st.onTimePct}%` : "-"} />
        <Mini label="التقييم" value={st.avgStars != null ? `${st.avgStars.toFixed(1)}★` : "-"} />
      </View>

      <Segmented
        options={[
          { value: "money", label: "💰 الأرباح" },
          { value: "cash", label: "💵 الكاش" },
          { value: "ratings", label: `⭐ التقييمات (${st.ratings.length})` },
          { value: "violations", label: `⚠️ المخالفات (${st.violations.length})` },
          { value: "orders", label: "📦 الطلبات" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ height: 10 }} />

      {tab === "money" && (
        <Card style={{ borderColor: colors.success }}>
          <Title>كشف الأرباح والعمولات — {periodLabel}</Title>
          <Line label="رسوم التوصيل" value={formatMoney(st.fees)} />
          <Line label={`نسبة السائق`} value={`${st.pct}%`} />
          <Line label="أرباح السائق" value={formatMoney(st.earning)} strong color={colors.success} />
          <Line label="حصة الشركة من الرسوم" value={formatMoney(st.companyShare)} />
          <Divider />
          <Line label="الكاش المحصّل من العملاء" value={formatMoney(st.cash)} />
          {st.kept > 0 && <Line label="نصيبه المخصوم من الكاش" value={formatMoney(st.kept)} />}
          <Line label="المطلوب تسليمه من كاش الفترة" value={formatMoney(st.cash - st.kept)} strong />
          <Muted style={{ marginTop: 6 }}>الرصيد الفعلي وعمليات الاستلام في تبويب «الكاش».</Muted>
          {st.points > 0 && <Line label="نقاط المخالفات" value={String(st.points)} color={colors.danger} />}
          <Button label="مشاركة الكشف" variant="outline" icon="share-outline" onPress={() => Share.share({ message: statement })} style={{ marginTop: 10 }} />
        </Card>
      )}

      {tab === "cash" && (
        <>
          <CashSummary balance={cash.byDriver.get(driverId)} limit={company.cashLimit} onSettle={isManager ? () => setSettling(true) : undefined} />
          <Title>سجل التسليم للمكتب</Title>
          {cash.settlements.length === 0 && <Muted>ما فيه عمليات تسليم للحين.</Muted>}
          {cash.settlements.map((x) => (
            <SettlementRow
              key={x.id}
              item={x}
              onDelete={isAdmin ? () => confirm("حذف الاستلام", `تحذف استلام ${formatMoney(x.amount)}؟`, () => cash.removeSettlement(x.id)) : undefined}
            />
          ))}
          <SettleModal
            visible={settling}
            driverName={d.name}
            due={cash.byDriver.get(driverId)?.due ?? 0}
            onSubmit={(amount, note) => cash.settle(driverId, amount, note)}
            onClose={() => setSettling(false)}
          />
        </>
      )}

      {tab === "ratings" &&
        (st.ratings.length === 0 ? (
          <Muted>ما فيه تقييمات للحين.</Muted>
        ) : (
          [...st.ratings]
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, 50)
            .map((r) => {
              const o = orders.find((x) => x.id === r.orderId);
              return (
                <Card key={r.orderId}>
                  <Row>
                    <Stars value={r.driverStars} size={18} />
                    <Muted>
                      {o ? `#${o.number} · ` : ""}
                      {formatDate(r.createdAt)}
                    </Muted>
                  </Row>
                  {r.comment ? <Text style={[s.text, { marginTop: 6 }]}>«{r.comment}»</Text> : null}
                </Card>
              );
            })
        ))}

      {tab === "violations" && (
        <>
          {isManager && (
            <Card>
              <Title>تسجيل مخالفة</Title>
              <Segmented
                options={Object.entries(violationType)
                  .filter(([k]) => k !== "rejected")
                  .map(([value, label]) => ({ value, label }))}
                value={vType}
                onChange={setVType}
              />
              <View style={{ height: 10 }} />
              <Field label="التفاصيل" value={vNote} onChangeText={setVNote} />
              <Field label="النقاط" value={vPoints} onChangeText={setVPoints} keyboardType="number-pad" />
              <Button
                label="تسجيل"
                icon="alert-circle-outline"
                variant="danger"
                onPress={async () => {
                  if (!vNote.trim()) return;
                  if (await addViolation(d.id, vType, vNote.trim(), Math.max(0, parseInt(vPoints) || 0))) setVNote("");
                }}
              />
            </Card>
          )}
          {st.violations.length === 0 && <Muted>ما فيه مخالفات 👌</Muted>}
          {st.violations.map((v) => {
            const o = orders.find((x) => x.id === v.orderId);
            return (
              <Card key={v.id}>
                <Row>
                  <Badge label={violationType[v.type] ?? v.type} color={v.points ? colors.danger : colors.muted} />
                  <Muted>{formatDate(v.createdAt)}</Muted>
                </Row>
                <Text style={[s.text, { marginTop: 6 }]}>
                  {v.note || "-"}
                  {o ? ` · طلب #${o.number}` : ""}
                </Text>
                <Row style={{ marginTop: 4 }}>
                  <Muted>{v.points} نقطة</Muted>
                  {isManager && (
                    <Button label="حذف" variant="ghost" onPress={() => confirm("حذف المخالفة", "متأكد؟", () => removeViolation(v.id), "حذف")} />
                  )}
                </Row>
              </Card>
            );
          })}
        </>
      )}

      {tab === "orders" &&
        (st.delivered.length === 0 ? (
          <Muted>ما فيه طلبات مسلّمة {periodLabel}.</Muted>
        ) : (
          [...st.delivered]
            .sort((a, b) => (b.deliveredAt ?? 0) - (a.deliveredAt ?? 0))
            .slice(0, 40)
            .map((o) => <OrderCard key={o.id} order={o} />)
        ))}
    </View>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <View style={[s.card, { flex: 1, minWidth: "22%", padding: 10, marginBottom: 0 }]}>
      <Text style={[s.bold, { fontSize: 16 }]}>{value}</Text>
      <Text style={[s.muted, { fontSize: 11 }]}>{label}</Text>
    </View>
  );
}

function Line({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <Row style={{ marginTop: 6 }}>
      <Text style={strong ? s.bold : s.muted}>{label}</Text>
      <Text style={[strong ? s.bold : s.text, color ? { color } : null]}>{value}</Text>
    </Row>
  );
}
