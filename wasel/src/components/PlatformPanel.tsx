import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { confirm, notify } from "../confirm";
import { supabase } from "../supabase";
import { colors, formatDate, formatMoney } from "../theme";
import { Badge, Button, Card, Muted, Row, s, StatCard, Title } from "./ui";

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
};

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
      <Muted style={{ marginBottom: 12 }}>رسوم توصيل كل الشركات (30 يوم): {formatMoney(totals.fees)}</Muted>

      {rows.length === 0 && !loading && <Muted>ما فيه شركات للحين.</Muted>}
      {rows.map((c) => (
        <Card key={c.id} style={!c.active ? { opacity: 0.6 } : undefined}>
          <Row>
            <Text style={[s.bold, { flex: 1 }]}>{c.name}</Text>
            <Badge label={c.active ? "نشطة" : "موقوفة"} color={c.active ? colors.success : colors.danger} />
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
          <Button label={c.active ? "إيقاف الشركة" : "تفعيل الشركة"} variant={c.active ? "ghost" : "outline"} onPress={() => toggle(c)} style={{ marginTop: 8 }} />
        </Card>
      ))}
    </ScrollView>
  );
}
