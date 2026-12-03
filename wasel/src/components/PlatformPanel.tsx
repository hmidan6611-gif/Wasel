import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { confirm, notify } from "../confirm";
import { supabase } from "../supabase";
import { colors, formatDate, formatMoney } from "../theme";
import { cycleLabel, planLabel, stateLabel, type SubState } from "../billing";
import type { BillingCycle, Plan } from "../types";
import { Badge, Button, Card, Field, Muted, Row, s, Segmented, StatCard, Title } from "./ui";

const stateColor: Record<SubState, string> = { trialing: colors.info, active: colors.success, grace: colors.warning, expired: colors.danger };

type CompanyRow = {
  id: string;
  name: string;
  active: boolean;
  invite_code: string;
  support_phone: string;
  created_at: string;
  staff: number;
  drivers: number;
  orders_30d: number;
  fees_30d: number;
  rating: number | null;
  open_complaints: number;
  owner_email: string | null;
  plan: Plan;
  billing_cycle: BillingCycle;
  trial_ends_at: string;
  paid_until: string | null;
  custom_price: number | null;
  state: SubState;
  revenue: number;
  pending_invoice: { id: string; number: number; plan: Plan; cycle: BillingCycle; amount: number; method: "gateway" | "manual"; created_at: string } | null;
};

/** إدارة اشتراك شركة: الباقة، السعر الخاص، تمديد التجربة، تأكيد التحويل البنكي */
function BillingAdmin({ c, onDone }: { c: CompanyRow; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<Plan>(c.plan);
  const [price, setPrice] = useState(c.custom_price != null ? String(c.custom_price) : "");
  const call = async (args: Record<string, unknown>) => {
    const { error } = await supabase.rpc("platform_set_plan", { p_company: c.id, p_plan: null, p_custom_price: null, p_trial_days: null, p_paid_until: null, ...args });
    if (error) notify("خطأ", error.message);
    onDone();
  };
  const inv = c.pending_invoice;
  return (
    <View style={{ marginTop: 8 }}>
      {inv && (
        <View style={{ backgroundColor: colors.warningBg, borderRadius: 10, padding: 10, marginBottom: 8 }}>
          <Text style={s.bold}>
            🧾 فاتورة #{inv.number} معلقة: {formatMoney(Number(inv.amount))}
          </Text>
          <Muted>
            {planLabel[inv.plan]} · {cycleLabel[inv.cycle]} · {inv.method === "manual" ? "تحويل بنكي" : "بوابة دفع"} · {formatDate(new Date(inv.created_at).getTime())}
          </Muted>
          <Button
            label="تأكيد استلام الدفع وتفعيل الاشتراك"
            icon="checkmark-circle-outline"
            onPress={() =>
              confirm("تأكيد الدفع", `تأكد إنك استلمت ${formatMoney(Number(inv.amount))} من «${c.name}»؟`, async () => {
                const { error } = await supabase.rpc("billing_mark_paid", { p_invoice: inv.id, p_payment_ref: "manual" });
                if (error) notify("خطأ", error.message);
                onDone();
              })
            }
            style={{ marginTop: 8 }}
          />
        </View>
      )}
      {!open ? (
        <Button label="إدارة الاشتراك" variant="ghost" icon="card-outline" onPress={() => setOpen(true)} />
      ) : (
        <View style={{ gap: 8 }}>
          <Segmented
            options={(["trial", "basic", "pro", "enterprise"] as Plan[]).map((p) => ({ value: p, label: planLabel[p] }))}
            value={plan}
            onChange={setPlan}
          />
          <Field label="سعر المؤسسات الشهري (د.ك)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="مثلاً 150" />
          <Button
            label="حفظ الباقة والسعر"
            onPress={() => {
              const n = price.trim() ? Number(price) : null;
              if (n != null && (!isFinite(n) || n < 0)) return notify("تنبيه", "السعر غير صحيح");
              if (plan === "enterprise" && n == null) return notify("تنبيه", "باقة المؤسسات تحتاج سعر خاص");
              call({ p_plan: plan, p_custom_price: n });
            }}
          />
          <Row style={{ gap: 8 }}>
            <Button label="+14 يوم تجربة" variant="outline" style={{ flex: 1 }} onPress={() => call({ p_plan: "trial", p_trial_days: 14 })} />
            <Button label="+30 يوم تجربة" variant="outline" style={{ flex: 1 }} onPress={() => call({ p_plan: "trial", p_trial_days: 30 })} />
          </Row>
          <Button label="إغلاق" variant="ghost" onPress={() => setOpen(false)} />
        </View>
      )}
    </View>
  );
}

/** لوحة إدارة منصة واصل: كل الشركات وأداءها */
export function PlatformPanel({ onClose }: { onClose?: () => void }) {
  const [rows, setRows] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc("platform_overview");
    if (error) notify("خطأ", error.message);
    setRows((data as CompanyRow[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (c: CompanyRow) =>
    confirm(c.active ? "إيقاف الشركة" : "تفعيل الشركة", `${c.active ? "توقف" : "تفعّل"} «${c.name}»؟`, async () => {
      const { error } = await supabase.rpc("platform_set_company_active", { p_company: c.id, p_active: !c.active });
      if (error) notify("خطأ", error.message);
      load();
    });

  const totals = rows.reduce(
    (a, c) => ({ orders: a.orders + Number(c.orders_30d), fees: a.fees + Number(c.fees_30d), drivers: a.drivers + Number(c.drivers) }),
    { orders: 0, fees: 0, drivers: 0 }
  );
  const revenue = rows.reduce((a, c) => a + Number(c.revenue ?? 0), 0);
  const pendingCount = rows.filter((c) => c.pending_invoice).length;
  const paying = rows.filter((c) => c.state === "active" || c.state === "grace").length;

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: 50 }]} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Row style={{ marginBottom: 12 }}>
        <Title>🛡️ منصة واصل</Title>
        {onClose && <Button label="رجوع" variant="ghost" onPress={onClose} />}
      </Row>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <StatCard label="الشركات" value={rows.length} icon="business-outline" />
        <StatCard label="شركات نشطة" value={rows.filter((c) => c.active).length} icon="checkmark-circle-outline" color={colors.success} />
        <StatCard label="طلبات 30 يوم" value={totals.orders} icon="receipt-outline" color={colors.warning} />
        <StatCard label="السائقين" value={totals.drivers} icon="bicycle-outline" color={colors.purple} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <StatCard label="شركات مشتركة" value={paying} icon="card-outline" color={colors.success} />
        <StatCard label="إيرادات الاشتراكات" value={formatMoney(revenue)} icon="cash-outline" color={colors.primary} />
        <StatCard label="فواتير معلقة" value={pendingCount} icon="hourglass-outline" color={pendingCount ? colors.warning : colors.muted} />
      </View>
      <Muted style={{ marginBottom: 12 }}>رسوم توصيل كل الشركات (30 يوم): {formatMoney(totals.fees)}</Muted>

      {rows.length === 0 && !loading && <Muted>ما فيه شركات للحين.</Muted>}
      {rows.map((c) => (
        <Card key={c.id} style={!c.active ? { opacity: 0.6 } : undefined}>
          <Row>
            <Text style={[s.bold, { flex: 1 }]}>{c.name}</Text>
            <Badge label={c.active ? "نشطة" : "موقوفة"} color={c.active ? colors.success : colors.danger} />
          </Row>
          <Row style={{ marginTop: 6, justifyContent: "flex-start", gap: 8, flexWrap: "wrap" }}>
            <Badge label={planLabel[c.plan] + (c.plan !== "trial" ? " · " + cycleLabel[c.billing_cycle] : "")} color={colors.purple} />
            <Badge label={stateLabel[c.state]} color={stateColor[c.state]} />
            <Muted>
              {c.state === "trialing"
                ? `التجربة لين ${formatDate(new Date(c.trial_ends_at).getTime())}`
                : c.paid_until
                  ? `مدفوع لين ${formatDate(new Date(c.paid_until).getTime())}`
                  : ""}
              {c.custom_price != null ? ` · سعر خاص ${formatMoney(Number(c.custom_price))}` : ""}
            </Muted>
          </Row>
          <Muted style={{ marginTop: 4 }}>
            {c.owner_email ?? "-"} · رمز الدعوة {c.invite_code} · منذ {formatDate(new Date(c.created_at).getTime())}
          </Muted>
          <Row style={{ marginTop: 8, justifyContent: "flex-start", gap: 14, flexWrap: "wrap" }}>
            <Text style={s.text}>👥 {c.staff}</Text>
            <Text style={s.text}>🛵 {c.drivers}</Text>
            <Text style={s.text}>📦 {c.orders_30d}</Text>
            <Text style={s.text}>💰 {formatMoney(Number(c.fees_30d))}</Text>
            <Text style={s.text}>⭐ {c.rating ?? "-"}</Text>
            {c.open_complaints > 0 && <Text style={{ color: colors.danger }}>📣 {c.open_complaints}</Text>}
          </Row>
          <BillingAdmin c={c} onDone={load} />
          <Button label={c.active ? "إيقاف الشركة" : "تفعيل الشركة"} variant={c.active ? "ghost" : "outline"} onPress={() => toggle(c)} style={{ marginTop: 8 }} />
        </Card>
      ))}
    </ScrollView>
  );
}
