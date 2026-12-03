import { trDeep, tr } from "../src/i18n";
import { Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { useAuth, usePermissions } from "../src/auth";
import { cycleLabel, daysLeft, planFeatures, planLabel, type Prices, stateLabel, subscriptionState } from "../src/billing";
import { Badge, Button, Card, Muted, Row, s, Segmented, Title } from "../src/components/ui";
import { notify } from "../src/confirm";
import { supabase } from "../src/supabase";
import { colors, F, formatDate, formatMoney } from "../src/theme";
import type { BillingCycle, Invoice, Plan } from "../src/types";

const stateColor = { trialing: colors.info, active: colors.success, grace: colors.warning, expired: colors.danger };
const invoiceStatus = trDeep({ pending: ["بانتظار الدفع", colors.warning], paid: ["مدفوعة", colors.success], failed: ["فشل الدفع", colors.danger], cancelled: ["ملغية", colors.muted] } as const);

const toInvoice = (r: any): Invoice => ({
  id: r.id,
  number: r.number,
  companyId: r.company_id,
  plan: r.plan,
  cycle: r.cycle,
  drivers: r.drivers,
  amount: Number(r.amount),
  status: r.status,
  method: r.method,
  paymentUrl: r.payment_url ?? undefined,
  periodEnd: r.period_end ?? undefined,
  createdAt: r.created_at,
  paidAt: r.paid_at ?? undefined,
});

type PaidPlan = Exclude<Plan, "trial">;

/** الاشتراك والفواتير: يشوفها مالك ومدير الشركة */
export default function Billing() {
  const { company, refresh } = useAuth();
  const { isAdmin } = usePermissions();
  const params = useLocalSearchParams<{ status?: string }>();
  const [prices, setPrices] = useState<Prices | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [cycle, setCycle] = useState<BillingCycle>(company?.billingCycle ?? "monthly");
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [p, inv] = await Promise.all([
      supabase.rpc("billing_prices"),
      supabase.from("invoices").select("*").order("created_at", { ascending: false }).limit(30),
    ]);
    if (p.data) setPrices(p.data as Prices);
    setInvoices((inv.data ?? []).map(toInvoice));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // رجوع من بوابة الدفع (wasel://billing?status=paid)
  useEffect(() => {
    if (params.status === "paid") {
      notify(tr("✅ تم الدفع"), tr("شكراً لك! تم تفعيل اشتراكك."));
      refresh();
      load();
    } else if (params.status === "failed" || params.status === "error") notify(tr("ما تم الدفع"), tr("العملية ما اكتملت. تقدر تحاول مرة ثانية."));
  }, [params.status, refresh, load]);

  const verify = async (invoiceId: string, quiet = false) => {
    setBusy("verify-" + invoiceId);
    const { data, error } = await supabase.functions.invoke("billing", { body: { action: "verify", invoice: invoiceId } });
    setBusy(null);
    if (error) {
      if (!quiet) notify(tr("خطأ"), tr("ما قدرنا نتحقق من الدفع الحين. حاول بعد شوي."));
      return;
    }
    if (data?.status === "paid") {
      notify(tr("✅ تم الدفع"), tr("تم تفعيل اشتراكك."));
      await refresh();
    } else if (!quiet) notify(tr("ما وصل الدفع"), tr("الفاتورة للحين ما انْدفعت."));
    load();
  };

  const manualInvoice = async (plan: PaidPlan) => {
    const { data, error } = await supabase.rpc("billing_create_invoice", { p_plan: plan, p_cycle: cycle, p_method: "manual" });
    if (error) return notify(tr("خطأ"), error.message.includes("plan not available") ? tr("باقة المؤسسات تحتاج سعر خاص من فريق واصل.") : error.message);
    if (!data) return load();
    notify(
      tr("🧾 تم إصدار الفاتورة"),
      tr("فاتورة رقم {0} بمبلغ {1}.\nحوّل المبلغ واكتب رقم الفاتورة في ملاحظة التحويل، وراح يتفعّل اشتراكك أول ما يتأكد فريق واصل من الدفع.", data.number, formatMoney(Number(data.amount)))
    );
    load();
  };

  const pay = async (plan: PaidPlan) => {
    setBusy(plan);
    const { data, error } = await supabase.functions.invoke("billing", { body: { action: "checkout", plan, cycle } });
    if (error || !data?.url) {
      setBusy(null);
      // بوابة الدفع مو مفعّلة للحين ← فاتورة تحويل بنكي
      const body = await (error as any)?.context?.json?.().catch(() => null);
      if (body?.error === "not_configured") return manualInvoice(plan);
      return notify(tr("ما نجح"), body?.error?.includes?.("plan not available") ? tr("باقة المؤسسات تحتاج سعر خاص من فريق واصل.") : tr("ما قدرنا نفتح صفحة الدفع. حاول مرة ثانية."));
    }
    if (Platform.OS === "web") {
      window.open(data.url, "_blank");
      setBusy(null);
      notify(tr("صفحة الدفع"), tr("كمّل الدفع في الصفحة الجديدة، وبعدها اضغط «تحقق من الدفع» على الفاتورة."));
      load();
      return;
    }
    await WebBrowser.openAuthSessionAsync(data.url, "wasel://billing");
    setBusy(null);
    await verify(data.invoice, true);
  };

  if (!company) return null;
  if (!isAdmin)
    return (
      <View style={[s.screen, s.content]}>
        <Muted>{tr("الاشتراك والفواتير لمالك الشركة ومديرها فقط.")}</Muted>
      </View>
    );

  const st = subscriptionState(company);
  const left = daysLeft(company);
  const price = (plan: PaidPlan) => (prices ? prices[`${plan}_${cycle}`] : null);
  const pending = invoices.find((i) => i.status === "pending");

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Stack.Screen options={{ title: tr("الاشتراك والفواتير") }} />

      <Card style={{ borderColor: stateColor[st], borderWidth: 1.5 }}>
        <Row>
          <Title style={{ marginBottom: 0 }}>{tr("باقتك:")}{" "}{planLabel[company.plan]}</Title>
          <Badge label={stateLabel[st]} color={stateColor[st]} />
        </Row>
        <Text style={[s.text, { marginTop: 8 }]}>
          {st === "trialing" && tr("باقي {0} يوم على نهاية التجربة المجانية (حد أقصى 5 سائقين، وكل المزايا مفتوحة).", left)}
          {st === "active" && tr("اشتراك {0} فعّال لين {1} (باقي {2} يوم).", cycleLabel[company.billingCycle], formatDate(new Date(company.paidUntil!).getTime()), left)}
          {st === "grace" && tr("انتهى اشتراكك! باقي {0} يوم مهلة قبل ما يتوقف استقبال الطلبات الجديدة.", left)}
          {st === "expired" && tr("الاشتراك منتهي: تقدر تشوف بياناتك بس ما تقدر تضيف طلبات جديدة لين تجدّد.")}
        </Text>
        {prices && <Muted style={{ marginTop: 4 }}>{tr("عدد السائقين الحالي:")}{" "}{prices.drivers}</Muted>}
      </Card>

      {pending && (
        <Card style={{ backgroundColor: colors.warningBg, borderColor: colors.warningBorder }}>
          <Text style={s.bold}>
            {tr("🧾 فاتورة #")}{pending.number}{" "}{tr("بانتظار الدفع:")}{" "}{formatMoney(pending.amount)}
          </Text>
          <Muted style={{ marginTop: 4 }}>
            {planLabel[pending.plan]} · {cycleLabel[pending.cycle]} · {pending.method === "manual" ? tr("تحويل بنكي (يتأكد منه فريق واصل)") : tr("دفع إلكتروني")}
          </Muted>
          <Row style={{ gap: 8, marginTop: 8 }}>
            {pending.method === "gateway" && pending.paymentUrl && (
              <Button
                label={tr("كمّل الدفع")}
                icon="card-outline"
                style={{ flex: 1 }}
                onPress={async () => {
                  if (Platform.OS === "web") window.open(pending.paymentUrl, "_blank");
                  else {
                    await WebBrowser.openAuthSessionAsync(pending.paymentUrl!, "wasel://billing");
                    verify(pending.id, true);
                  }
                }}
              />
            )}
            {pending.method === "gateway" && (
              <Button label={tr("تحقق من الدفع")} variant="outline" style={{ flex: 1 }} disabled={busy === "verify-" + pending.id} onPress={() => verify(pending.id)} />
            )}
          </Row>
        </Card>
      )}

      <Segmented
        options={[
          { value: "monthly", label: tr("شهري") },
          { value: "yearly", label: tr("سنوي (شهرين مجاناً)") },
        ]}
        value={cycle}
        onChange={setCycle}
      />

      {(["basic", "pro", "enterprise"] as PaidPlan[]).map((plan) => {
        const p = price(plan);
        const current = company.plan === plan && (st === "active" || st === "grace");
        return (
          <Card key={plan} style={plan === "pro" ? { borderColor: colors.primary, borderWidth: 1.5 } : undefined}>
            <Row>
              <Title style={{ marginBottom: 0 }}>
                {planLabel[plan]} {plan === "pro" && "⭐"}
              </Title>
              {current && <Badge label={tr("باقتك")} color={colors.success} />}
            </Row>
            <Text style={{ fontSize: 22, fontFamily: F.bold, color: colors.primary, marginVertical: 6, textAlign: "right" }}>
              {p != null ? tr("{0} / {1}", formatMoney(p), cycle === "monthly" ? tr("شهر") : tr("سنة")) : tr("سعر خاص")}
            </Text>
            <Muted style={{ marginBottom: 6 }}>
              {plan === "basic" && tr("12 د.ك حتى 10 سائقين + 1 د.ك لكل سائق إضافي")}
              {plan === "pro" && tr("2 د.ك لكل سائق (أقل شي 25 د.ك)")}
              {plan === "enterprise" && tr("للشركات الكبيرة: تواصل معنا لسعر خاص")}
            </Muted>
            {planFeatures[plan].map((f) => (
              <Text key={f} style={[s.text, { marginBottom: 2 }]}>
                ✓ {f}
              </Text>
            ))}
            {p != null ? (
              <View style={{ gap: 8, marginTop: 10 }}>
                <Button
                  label={busy === plan ? tr("جاري فتح صفحة الدفع...") : current ? tr("تجديد / تمديد") : tr("اشترك وادفع (كي نت / بطاقة)")}
                  icon="card-outline"
                  disabled={!!busy}
                  onPress={() => pay(plan)}
                />
                <Button label={tr("فاتورة تحويل بنكي")} variant="ghost" disabled={!!busy} onPress={() => manualInvoice(plan)} />
              </View>
            ) : (
              <Muted style={{ marginTop: 8 }}>{tr("كلّم فريق واصل وراح نحدد لك سعر يناسب حجم شركتك.")}</Muted>
            )}
          </Card>
        );
      })}

      <Title style={{ marginTop: 8 }}>{tr("الفواتير")}</Title>
      {invoices.length === 0 && <Muted>{tr("ما فيه فواتير للحين.")}</Muted>}
      {invoices.map((i) => (
        <Card key={i.id}>
          <Row>
            <Text style={s.bold}>
              #{i.number} · {formatMoney(i.amount)}
            </Text>
            <Badge label={invoiceStatus[i.status][0]} color={invoiceStatus[i.status][1]} />
          </Row>
          <Muted style={{ marginTop: 4 }}>
            {planLabel[i.plan]} · {cycleLabel[i.cycle]} · {i.drivers}{" "}{tr("سائق ·")}{" "}{formatDate(new Date(i.createdAt).getTime())}
            {i.periodEnd ? tr(" · لين {0}", formatDate(new Date(i.periodEnd).getTime())) : ""}
          </Muted>
        </Card>
      ))}
    </ScrollView>
  );
}
