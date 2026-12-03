import { Redirect, router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth, usePermissions } from "../../src/auth";
import { daysLeft, hasPro, subscriptionState } from "../../src/billing";
import { useCash } from "../../src/cash";
import { atRiskOrders, companyHealth, managementInsights } from "../../src/insights";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Button, Card, Empty, HeroCard, Loading, Muted, OfflineBanner, Row, s, StatCard, Title } from "../../src/components/ui";
import { isActive, useStore } from "../../src/store";
import { colors, F, formatMoney, startOfDay } from "../../src/theme";
import { formatDuration, formatKm, isLate, minutesSince, rankDrivers } from "../../src/utils";

export default function Dashboard() {
  const store = useStore();
  const { ready, online, orders, drivers, restaurants, ratings, complaints, company, reload, assignDriver } = store;
  const { isDriver, isAdmin } = usePermissions();
  const authCompany = useAuth().company ?? company;
  const pro = hasPro(authCompany);
  const subState = subscriptionState(authCompany);
  const subDays = daysLeft(authCompany);
  const [refreshing, setRefreshing] = useState(false);
  // نعيد الرسم كل دقيقة عشان تتحدث الأوقات والتأخير
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 60000);
    return () => clearInterval(t);
  }, []);

  const health = useMemo(() => companyHealth(store, company), [store, company]);
  const insights = useMemo(() => managementInsights(store, company).slice(0, 3), [store, company]);
  const { balances } = useCash();
  const cashDue = balances.reduce((a, b) => a + Math.max(0, b.due), 0);
  const cashOver = balances.filter((b) => company.cashLimit > 0 && b.due >= company.cashLimit).length;
  const risk = useMemo(() => atRiskOrders(store, company.slaMinutes).filter((r) => r.level === "high"), [store, company]);

  if (isDriver) return <Redirect href="/my" />;
  if (!ready) return <Loading />;

  const today = startOfDay();
  const yesterday = today - 86400000;
  const todays = orders.filter((o) => o.createdAt >= today);
  const yesterdays = orders.filter((o) => o.createdAt >= yesterday && o.createdAt < today);
  const delivered = todays.filter((o) => o.status === "delivered");
  const active = orders.filter(isActive);
  const revenue = delivered.reduce((sum, o) => sum + o.amount + o.deliveryFee, 0);
  const fees = delivered.reduce((sum, o) => sum + o.deliveryFee, 0);
  const available = drivers.filter((d) => d.status === "available").length;
  const online_ = drivers.filter((d) => d.status !== "offline").length;
  const waiting = orders.filter((o) => o.status === "new").sort((a, b) => a.createdAt - b.createdAt);
  const late = active.filter((o) => isLate(o, company.slaMinutes)).sort((a, b) => a.createdAt - b.createdAt);
  const recent = [...orders].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const times = delivered.filter((o) => o.deliveredAt).map((o) => (o.deliveredAt! - o.createdAt) / 60000);
  const avgTime = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
  const diff = todays.length - yesterdays.length;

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
      {(subState === "expired" || subState === "grace" || (subState === "trialing" && subDays <= 7) || (subState === "active" && subDays <= 5)) && (
        <Card
          onPress={isAdmin ? () => router.push("/billing") : undefined}
          style={{ borderColor: subState === "expired" ? colors.danger : colors.warning, backgroundColor: subState === "expired" ? colors.dangerBg : colors.warningBg }}
        >
          <Text style={[s.bold, { color: subState === "expired" ? colors.danger : colors.warning }]}>
            {subState === "expired"
              ? "⛔ انتهى اشتراك الشركة: ما تقدر تضيف طلبات جديدة"
              : subState === "grace"
                ? `⚠️ انتهى الاشتراك. باقي ${subDays} يوم مهلة قبل إيقاف الطلبات الجديدة`
                : subState === "trialing"
                  ? `⏳ باقي ${subDays} يوم على نهاية التجربة المجانية`
                  : `⏳ باقي ${subDays} يوم على تجديد الاشتراك`}
          </Text>
          <Muted style={{ marginTop: 4 }}>{isAdmin ? "اضغط هنا للاشتراك أو التجديد" : "بلّغ مدير الشركة يجدد الاشتراك"}</Muted>
        </Card>
      )}

      <HeroCard>
        <Row>
          <Text style={{ color: "#fff", fontFamily: F.semibold, fontSize: 15, opacity: 0.9 }}>{greeting()} 👋</Text>
          <View style={{ backgroundColor: "#ffffff22", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 }}>
            <Text style={{ color: "#fff", fontFamily: F.medium, fontSize: 12 }}>{todayLabel()}</Text>
          </View>
        </Row>
        <Text style={{ color: "#D7EFEC", fontFamily: F.regular, fontSize: 13, marginTop: 14, textAlign: "left" }}>إيرادات اليوم (الطلبات المسلّمة)</Text>
        <Text style={{ color: "#fff", fontSize: 34, fontFamily: F.bold, marginTop: 2, textAlign: "left" }}>{formatMoney(revenue)}</Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          <View style={heroPill}>
            <Text style={heroPillText}>🚚 رسوم توصيل {formatMoney(fees)}</Text>
          </View>
          {avgTime ? (
            <View style={heroPill}>
              <Text style={heroPillText}>⏱ متوسط {formatDuration(avgTime)}</Text>
            </View>
          ) : null}
        </View>
      </HeroCard>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <StatCard label={`طلبات اليوم${diff ? ` (${diff > 0 ? "+" : ""}${diff} عن أمس)` : ""}`} value={todays.length} icon="receipt-outline" />
        <StatCard label="طلبات نشطة" value={active.length} icon="time-outline" color={colors.warning} />
        <StatCard label="تم تسليمها اليوم" value={delivered.length} icon="checkmark-done-outline" color={colors.success} />
        <StatCard label={`سائقين متاحين (${online_} متصل)`} value={`${available}/${drivers.length}`} icon="bicycle-outline" color={colors.purple} />
      </View>

      {pro && (
      <Card onPress={() => router.push("/ops")} style={{ borderColor: health.color }}>
        <Row>
          <View style={{ flex: 1 }}>
            <Muted>❤️ مؤشر صحة الشركة (7 أيام)</Muted>
            <Text style={[s.bold, { fontSize: 22, color: health.color }]}>
              {health.score ? `${health.score}/100` : "-"} <Text style={{ fontSize: 15 }}>{health.grade}</Text>
            </Text>
          </View>
          <Button label="غرفة العمليات" icon="pulse-outline" variant="outline" onPress={() => router.push("/ops")} style={{ paddingVertical: 8 }} />
        </Row>
      </Card>
      )}

      {pro && insights.length > 0 && (
        <Card onPress={() => router.push("/assistant")} style={{ backgroundColor: colors.purpleBg, borderColor: colors.purpleBorder }}>
          <Text style={[s.bold, { color: colors.purple, marginBottom: 6 }]}>✨ المساعد الذكي</Text>
          {insights.map((i, k) => (
            <Text key={k} style={[s.text, { marginBottom: 4 }]}>
              {i.icon} {i.text}
            </Text>
          ))}
        </Card>
      )}

      {cashDue > 0.0005 && (
        <Card onPress={() => router.push("/cash")} style={{ borderColor: cashOver ? colors.danger : colors.success, backgroundColor: cashOver ? colors.dangerBg : colors.successBg }}>
          <Row>
            <View style={{ flex: 1 }}>
              <Muted>💵 كاش عند السائقين</Muted>
              <Text style={[s.bold, { fontSize: 20, color: cashOver ? colors.danger : colors.success }]}>{formatMoney(cashDue)}</Text>
            </View>
            {cashOver > 0 && <Text style={[s.bold, { color: colors.danger }]}>{cashOver} تجاوز الحد</Text>}
          </Row>
        </Card>
      )}

      {complaints.some((c) => c.status === "open") && (
        <Card onPress={() => router.push("/complaints")} style={{ borderColor: colors.warning, backgroundColor: colors.warningBg }}>
          <Text style={[s.bold, { color: colors.warning }]}>📣 {complaints.filter((c) => c.status === "open").length} شكوى جديدة تحتاج رد</Text>
        </Card>
      )}

      <Row style={{ marginBottom: 16 }}>
        <Button label="طلب جديد" icon="add-circle-outline" onPress={() => router.push("/order/new")} style={{ flex: 1 }} />
        <Button label="وضع السائق" icon="navigate-outline" variant="outline" onPress={() => router.push("/driver/tracking")} style={{ flex: 1 }} />
      </Row>

      {late.length > 0 && (
        <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerBg }}>
          <Text style={[s.bold, { color: colors.danger }]}>🚨 {late.length} طلب متأخر</Text>
          {late.slice(0, 4).map((o) => (
            <Pressable key={o.id} onPress={() => router.push(`/order/${o.id}`)} style={{ paddingVertical: 6 }}>
              <Text style={s.text}>
                طلب #{o.number} — مضى {formatDuration(minutesSince(o.createdAt))}
              </Text>
            </Pressable>
          ))}
        </Card>
      )}

      {risk.length > 0 && (
        <Card style={{ borderColor: colors.warning, backgroundColor: colors.warningBg }}>
          <Text style={[s.bold, { color: colors.warning }]}>⏳ {risk.length} طلب متوقع يتأخر</Text>
          {risk.slice(0, 4).map((r) => (
            <Pressable key={r.order.id} onPress={() => router.push(`/order/${r.order.id}`)} style={{ paddingVertical: 6 }}>
              <Text style={s.text}>
                #{r.order.number} — متوقع {r.expectedTotal} د من {company.slaMinutes} · {r.reason}
              </Text>
            </Pressable>
          ))}
        </Card>
      )}

      {waiting.length > 0 && (
        <Card style={{ borderColor: colors.info, backgroundColor: colors.infoBg }}>
          <Text style={[s.bold, { color: colors.info }]}>⚠️ {waiting.length} طلب بانتظار تعيين سائق</Text>
          {waiting.slice(0, 5).map((o) => {
            const best = rankDrivers(drivers, orders, restaurants.find((r) => r.id === o.restaurantId), undefined, ratings)[0];
            return (
              <Row key={o.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: colors.infoBorder }}>
                <Pressable onPress={() => router.push(`/order/${o.id}`)} style={{ flex: 1 }}>
                  <Text style={s.text}>طلب #{o.number}</Text>
                  <Muted>{restaurants.find((r) => r.id === o.restaurantId)?.name ?? ""} · قبل {formatDuration(minutesSince(o.createdAt))}</Muted>
                </Pressable>
                {best ? (
                  <Button
                    label={`${best.driver.name.split(" ")[0]}${best.km != null ? ` · ${formatKm(best.km)}` : ""}`}
                    icon="flash-outline"
                    onPress={() => assignDriver(o.id, best.driver.id)}
                    style={{ paddingVertical: 8, paddingHorizontal: 10 }}
                  />
                ) : (
                  <Muted>ما فيه سائق</Muted>
                )}
              </Row>
            );
          })}
          <Muted style={{ marginTop: 6 }}>⚡ يعيّن أنسب سائق حسب المسافة وضغط العمل ونوع المركبة والسرعة والتقييم.</Muted>
        </Card>
      )}

      <Title>آخر الطلبات</Title>
      {recent.length === 0 ? <Empty text="ما فيه طلبات للحين" /> : recent.map((o) => <OrderCard key={o.id} order={o} />)}
    </ScrollView>
  );
}

const heroPill = { backgroundColor: "#ffffff1F", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 };
const heroPillText = { color: "#fff", fontFamily: F.medium, fontSize: 12 };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "صباح الخير" : "مساء الخير";
}

function todayLabel() {
  const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const d = new Date();
  return `${days[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}
