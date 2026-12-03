import { tr } from "../../src/i18n";
import { useMemo, useState } from "react";
import { Platform, ScrollView, Share, Text, View } from "react-native";
import { Button, Card, Divider, Loading, Muted, Row, s, Segmented, StatCard, Title } from "../../src/components/ui";
import { ProGate } from "../../src/components/ProGate";
import { useStore } from "../../src/store";
import { colors, F, formatDate, formatMoney, orderStatusLabel, startOfDay } from "../../src/theme";
import type { Order } from "../../src/types";
import { formatDuration, toCsv } from "../../src/utils";
import { earnings } from "../../src/insights";

type Period = "1" | "7" | "30" | "90";
const DAY = 24 * 3600000;

const summarize = (list: Order[]) => {
  const delivered = list.filter((o) => o.status === "delivered");
  const sales = delivered.reduce((a, o) => a + o.amount, 0);
  const fees = delivered.reduce((a, o) => a + o.deliveryFee, 0);
  const times = delivered.filter((o) => o.deliveredAt).map((o) => (o.deliveredAt! - o.createdAt) / 60000);
  const avgTime = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
  return { delivered, sales, fees, avgTime, cancelled: list.filter((o) => o.status === "cancelled") };
};

function Change({ now, before }: { now: number; before: number }) {
  if (!before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  if (!pct) return null;
  return <Text style={{ color: pct > 0 ? colors.success : colors.danger, fontSize: 12, fontFamily: F.bold }}>{pct > 0 ? `▲ ${pct}%` : `▼ ${-pct}%`}</Text>;
}

export default function Reports() {
  const store = useStore();
  const { ready, orders, drivers, restaurants, customers, ratings, complaints, company } = store;
  const [period, setPeriod] = useState<Period>("7");

  const r = useMemo(() => {
    const days = Number(period);
    const from = startOfDay() - (days - 1) * DAY;
    const prevFrom = from - days * DAY;
    const inRange = orders.filter((o) => o.createdAt >= from);
    const prev = orders.filter((o) => o.createdAt >= prevFrom && o.createdAt < from);
    const cur = summarize(inRange);
    const before = summarize(prev);

    const chartDays = Math.min(Math.max(days, 7), 14);
    const chart = Array.from({ length: chartDays }, (_, i) => {
      const dayStart = startOfDay() - (chartDays - 1 - i) * DAY;
      const count = orders.filter((o) => o.createdAt >= dayStart && o.createdAt < dayStart + DAY && o.status !== "cancelled").length;
      const d = new Date(dayStart);
      return { label: `${d.getDate()}/${d.getMonth() + 1}`, count };
    });

    // ساعات الذروة
    const hours = Array.from({ length: 24 }, () => 0);
    inRange.filter((o) => o.status !== "cancelled").forEach((o) => hours[new Date(o.createdAt).getHours()]++);
    const peak = hours.indexOf(Math.max(...hours));

    const byDriver = drivers
      .map((d) => {
        const list = cur.delivered.filter((o) => o.driverId === d.id);
        return {
          id: d.id,
          name: d.name,
          count: list.length,
          fees: list.reduce((a, o) => a + o.deliveryFee, 0),
          cash: list.reduce((a, o) => a + o.amount + o.deliveryFee, 0),
        };
      })
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);

    const byRestaurant = restaurants
      .map((x) => {
        const list = cur.delivered.filter((o) => o.restaurantId === x.id);
        return { name: x.name, count: list.length, total: list.reduce((a, o) => a + o.amount, 0) };
      })
      .filter((x) => x.count > 0)
      .sort((a, b) => b.total - a.total);

    const byCustomer = customers
      .map((c) => {
        const list = cur.delivered.filter((o) => o.customerId === c.id);
        return { name: c.name, count: list.length, total: list.reduce((a, o) => a + o.amount + o.deliveryFee, 0) };
      })
      .filter((x) => x.count > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    return { inRange, prev, cur, before, chart, hours, peak, byDriver, byRestaurant, byCustomer };
  }, [orders, drivers, restaurants, customers, period]);

  const extra = useMemo(() => {
    const from = startOfDay() - (Number(period) - 1) * DAY;
    const e = earnings(store, company, from);
    const rs = ratings.filter((x) => x.createdAt >= from);
    const avg = (f: (x: (typeof rs)[number]) => number) => (rs.length ? rs.reduce((a, x) => a + f(x), 0) / rs.length : null);
    const reasons = new Map<string, number>();
    orders
      .filter((o) => o.status === "cancelled" && o.createdAt >= from)
      .forEach((o) => reasons.set(o.cancelReason || tr("بدون سبب"), (reasons.get(o.cancelReason || tr("بدون سبب")) ?? 0) + 1));
    const comp = complaints.filter((c) => c.createdAt >= from);
    return { e, driverStars: avg((x) => x.driverStars), serviceStars: avg((x) => x.serviceStars), ratingsCount: rs.length, reasons: [...reasons].sort((a, b) => b[1] - a[1]), comp };
  }, [store, company, period, ratings, orders, complaints]);

  if (!ready) return <Loading />;

  const max = Math.max(1, ...r.chart.map((c) => c.count));
  const maxHour = Math.max(1, ...r.hours);
  const successRate = r.inRange.length ? Math.round((r.cur.delivered.length / r.inRange.length) * 100) : 0;
  const avgOrder = r.cur.delivered.length ? r.cur.sales / r.cur.delivered.length : 0;

  const exportCsv = async () => {
    const name = (list: { id: string; name: string }[], id?: string) => list.find((x) => x.id === id)?.name ?? "";
    const rows: (string | number)[][] = [
      [tr("رقم الطلب"), tr("التاريخ"), tr("الحالة"), tr("المطعم"), tr("العميل"), tr("السائق"), tr("العنوان"), tr("المحتوى"), tr("قيمة الطلب"), tr("رسوم التوصيل"), tr("الإجمالي"), tr("وقت التوصيل (د)")],
      ...[...r.inRange]
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((o) => [
          o.number,
          formatDate(o.createdAt),
          orderStatusLabel[o.status],
          name(restaurants, o.restaurantId),
          name(customers, o.customerId),
          name(drivers, o.driverId),
          o.address,
          o.items,
          o.amount.toFixed(3),
          o.deliveryFee.toFixed(3),
          (o.amount + o.deliveryFee).toFixed(3),
          o.deliveredAt ? Math.round((o.deliveredAt - o.createdAt) / 60000) : "",
        ]),
    ];
    const csv = toCsv(rows);
    const fileName = `wasel-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    if (Platform.OS === "web") {
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      await Share.share({ title: fileName, message: csv });
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Segmented
        options={[
          { value: "1", label: tr("اليوم") },
          { value: "7", label: tr("7 أيام") },
          { value: "30", label: tr("30 يوم") },
          { value: "90", label: tr("90 يوم") },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <Muted style={{ marginTop: 6 }}>{tr("الأسهم تقارن مع الفترة اللي قبلها بنفس الطول.")}</Muted>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
        <StatCard label={tr("إجمالي الطلبات")} value={r.inRange.length} icon="receipt-outline" />
        <StatCard label={tr("نسبة التسليم")} value={`${successRate}%`} icon="checkmark-circle-outline" color={colors.success} />
        <StatCard label={tr("ملغية")} value={r.cur.cancelled.length} icon="close-circle-outline" color={colors.danger} />
        <StatCard label={tr("متوسط وقت التوصيل")} value={r.cur.avgTime ? formatDuration(r.cur.avgTime) : "-"} icon="timer-outline" color={colors.warning} />
      </View>
      <Row style={{ marginBottom: 12, justifyContent: "flex-start" }}>
        <Muted>{tr("الطلبات مقارنة بالفترة السابقة (")}{r.prev.length}):</Muted>
        <Change now={r.inRange.length} before={r.prev.length} />
      </Row>

      <Card>
        <Row>
          <Text style={s.muted}>{tr("المبيعات")}</Text>
          <Row>
            <Change now={r.cur.sales} before={r.before.sales} />
            <Text style={s.bold}>{formatMoney(r.cur.sales)}</Text>
          </Row>
        </Row>
        <Row style={{ marginTop: 8 }}>
          <Text style={s.muted}>{tr("رسوم التوصيل (دخل الشركة)")}</Text>
          <Row>
            <Change now={r.cur.fees} before={r.before.fees} />
            <Text style={s.bold}>{formatMoney(r.cur.fees)}</Text>
          </Row>
        </Row>
        <Row style={{ marginTop: 8 }}>
          <Text style={s.muted}>{tr("متوسط قيمة الطلب")}</Text>
          <Text style={s.bold}>{formatMoney(avgOrder)}</Text>
        </Row>
        <Divider />
        <Row>
          <Text style={s.bold}>{tr("الإجمالي")}</Text>
          <Text style={[s.bold, { color: colors.primary, fontSize: 18 }]}>{formatMoney(r.cur.sales + r.cur.fees)}</Text>
        </Row>
      </Card>

      <ProGate feature={tr("تقارير الأرباح والعمولات")} compact>
      <Card style={{ borderColor: colors.success }}>
        <Title>{tr("💰 الأرباح والعمولات")}</Title>
        <Row><Text style={s.muted}>{tr("رسوم التوصيل")}</Text><Text style={s.text}>{formatMoney(extra.e.totalFees)}</Text></Row>
        <Row style={{ marginTop: 4 }}><Text style={s.muted}>{tr("نصيب السائقين")}</Text><Text style={s.text}>{formatMoney(extra.e.totalDriver)}</Text></Row>
        <Row style={{ marginTop: 4 }}><Text style={s.muted}>{tr("حصة الشركة من الرسوم")}</Text><Text style={s.text}>{formatMoney(extra.e.companyFromFees)}</Text></Row>
        <Row style={{ marginTop: 4 }}><Text style={s.muted}>{tr("عمولة المطاعم")}</Text><Text style={s.text}>{formatMoney(extra.e.restaurantCommission)}</Text></Row>
        <Divider />
        <Row><Text style={s.bold}>{tr("صافي الشركة")}</Text><Text style={[s.bold, { color: colors.success }]}>{formatMoney(extra.e.companyNet)}</Text></Row>
        {extra.e.byRestaurant.filter((x) => x.commission > 0).slice(0, 6).map((x) => (
          <Muted key={x.restaurant.id} style={{ marginTop: 4 }}>
            {x.restaurant.name}{tr(": مبيعات")}{" "}{formatMoney(x.sales)} × {x.pct}% = {formatMoney(x.commission)}
          </Muted>
        ))}
      </Card>
      </ProGate>

      <Card>
        <Title>{tr("⭐ رضا العملاء")}</Title>
        <Text style={s.text}>
          {tr("تقييم السائقين")}{" "}{extra.driverStars != null ? extra.driverStars.toFixed(1) : "-"}{" "}{tr("· الخدمة")}{" "}{extra.serviceStars != null ? extra.serviceStars.toFixed(1) : "-"} ({extra.ratingsCount}{" "}{tr("تقييم)")}
        </Text>
        <Text style={[s.text, { marginTop: 4 }]}>
          {tr("الشكاوى:")}{" "}{extra.comp.length} ({extra.comp.filter((c) => c.status !== "resolved").length}{" "}{tr("مفتوحة)")}
        </Text>
        {extra.reasons.length > 0 && (
          <>
            <Divider />
            <Text style={s.bold}>{tr("أسباب الإلغاء")}</Text>
            {extra.reasons.slice(0, 6).map(([k, v]) => (
              <Muted key={k} style={{ marginTop: 2 }}>• {k}: {v}</Muted>
            ))}
          </>
        )}
      </Card>

      <Card>
        <Title>{tr("الطلبات اليومية")}</Title>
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
        <Title>{tr("ساعات الذروة")}</Title>
        {r.hours[r.peak] > 0 ? (
          <>
            <Muted style={{ marginBottom: 8 }}>
              {tr("أكثر ساعة طلبات:")}{" "}{r.peak}:00 – {(r.peak + 1) % 24}:00 ({r.hours[r.peak]}{" "}{tr("طلب)")}
            </Muted>
            <View style={{ flexDirection: "row", alignItems: "flex-end", height: 80, gap: 1 }}>
              {r.hours.map((h, i) => (
                <View key={i} style={{ flex: 1, alignItems: "center" }}>
                  <View
                    style={{
                      width: "80%",
                      height: Math.max(2, (h / maxHour) * 64),
                      backgroundColor: i === r.peak ? colors.warning : colors.warning + "55",
                      borderRadius: 2,
                    }}
                  />
                  {i % 6 === 0 && <Text style={{ fontSize: 9, color: colors.muted, marginTop: 2 }}>{i}</Text>}
                </View>
              ))}
            </View>
          </>
        ) : (
          <Text style={s.muted}>{tr("ما فيه بيانات")}</Text>
        )}
      </Card>

      <Card>
        <Title>{tr("السائقين والتسوية")}</Title>
        {r.byDriver.length === 0 && <Text style={s.muted}>{tr("ما فيه بيانات")}</Text>}
        {r.byDriver.map((d, i) => (
          <View key={d.id} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
            <Row>
              <Text style={s.bold}>
                {i + 1}. {d.name}
              </Text>
              <Text style={s.text}>{d.count}{" "}{tr("توصيلة")}</Text>
            </Row>
            <Row style={{ marginTop: 2 }}>
              <Muted>{tr("رسوم:")}{" "}{formatMoney(d.fees)}</Muted>
              <Muted>{tr("محصّل:")}{" "}{formatMoney(d.cash)}</Muted>
            </Row>
          </View>
        ))}
      </Card>

      <Card>
        <Title>{tr("المطاعم حسب المبيعات")}</Title>
        {r.byRestaurant.length === 0 && <Text style={s.muted}>{tr("ما فيه بيانات")}</Text>}
        {r.byRestaurant.map((x) => (
          <Row key={x.name} style={{ paddingVertical: 6 }}>
            <Text style={s.text}>
              {x.name} ({x.count})
            </Text>
            <Text style={s.bold}>{formatMoney(x.total)}</Text>
          </Row>
        ))}
      </Card>

      <Card>
        <Title>{tr("أفضل العملاء")}</Title>
        {r.byCustomer.length === 0 && <Text style={s.muted}>{tr("ما فيه بيانات")}</Text>}
        {r.byCustomer.map((x, i) => (
          <Row key={x.name + i} style={{ paddingVertical: 6 }}>
            <Text style={s.text}>
              {i + 1}. {x.name} ({x.count})
            </Text>
            <Text style={s.bold}>{formatMoney(x.total)}</Text>
          </Row>
        ))}
      </Card>

      <Button label={tr("تصدير الطلبات (Excel / CSV)")} icon="download-outline" variant="outline" onPress={exportCsv} />
    </ScrollView>
  );
}
