import { tr , trDeep } from "../src/i18n";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Badge, Button, Card, Empty, Field, Muted, Row, s, Segmented, Title } from "../src/components/ui";
import { complaintCategory } from "../src/insights";
import { useStore } from "../src/store";
import { colors, formatDate } from "../src/theme";
import type { ComplaintStatus } from "../src/types";

const statusLabel: Record<ComplaintStatus, string> = trDeep({ open: "جديدة", in_progress: "قيد المتابعة", resolved: "تم الحل" });
const statusColor: Record<ComplaintStatus, string> = { open: colors.danger, in_progress: colors.warning, resolved: colors.success };

/** سجل الشكاوى ومتابعتها */
export default function Complaints() {
  const { complaints, orders, customers, drivers, updateComplaint, addComplaint, addViolation } = useStore();
  const [filter, setFilter] = useState<ComplaintStatus | "all">("open");
  const [open, setOpen] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState("");
  const [cat, setCat] = useState("other");

  const list = complaints.filter((c) => filter === "all" || c.status === filter).sort((a, b) => b.createdAt - a.createdAt);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: tr("الشكاوى") }} />
      <Segmented
        options={[
          { value: "open", label: tr("جديدة ({0})", complaints.filter((c) => c.status === "open").length) },
          { value: "in_progress", label: tr("قيد المتابعة") },
          { value: "resolved", label: tr("تم الحل") },
          { value: "all", label: tr("الكل") },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <Button label={adding ? tr("إخفاء") : tr("تسجيل شكوى (اتصال هاتفي)")} variant="ghost" icon="add-circle-outline" onPress={() => setAdding(!adding)} />
      {adding && (
        <Card>
          <Segmented options={Object.entries(complaintCategory).map(([value, label]) => ({ value, label }))} value={cat} onChange={setCat} />
          <View style={{ height: 10 }} />
          <Field label={tr("نص الشكوى")} value={msg} onChangeText={setMsg} multiline />
          <Button
            label={tr("حفظ")}
            onPress={async () => {
              if (!msg.trim()) return;
              if (await addComplaint({ message: msg.trim(), category: cat })) {
                setMsg("");
                setAdding(false);
              }
            }}
          />
        </Card>
      )}

      {list.length === 0 && <Empty text={tr("ما فيه شكاوى هنا 👌")} icon="happy-outline" />}
      {list.map((c) => {
        const o = orders.find((x) => x.id === c.orderId);
        const cust = customers.find((x) => x.id === (c.customerId ?? o?.customerId));
        const drv = drivers.find((x) => x.id === (c.driverId ?? o?.driverId));
        const expanded = open === c.id;
        return (
          <Card key={c.id} onPress={() => { setOpen(expanded ? null : c.id); setReply(c.resolution ?? ""); }} style={c.status === "open" ? { borderColor: colors.danger } : undefined}>
            <Row>
              <Row style={{ justifyContent: "flex-start" }}>
                <Badge label={complaintCategory[c.category] ?? c.category} color={colors.info} />
                <Badge label={statusLabel[c.status]} color={statusColor[c.status]} />
              </Row>
              <Muted>{formatDate(c.createdAt)}</Muted>
            </Row>
            <Text style={[s.text, { marginTop: 8 }]}>{c.message}</Text>
            <Muted style={{ marginTop: 6 }}>
              {c.source === "customer" ? tr("📱 من العميل") : tr("☎️ سجلها موظف")}
              {o ? tr(" · طلب #{0}", o.number) : ""}
              {cust ? ` · ${cust.name}` : ""}
              {drv ? tr(" · السائق {0}", drv.name) : ""}
            </Muted>
            {c.resolution && !expanded ? <Muted style={{ marginTop: 4, color: colors.success }}>✅ {c.resolution}</Muted> : null}
            {expanded && (
              <View style={{ marginTop: 10 }}>
                <Field label={tr("الإجراء / الرد")} value={reply} onChangeText={setReply} multiline />
                <Row>
                  {c.status !== "in_progress" && c.status !== "resolved" && (
                    <Button label={tr("قيد المتابعة")} variant="outline" onPress={() => updateComplaint(c.id, "in_progress", reply || undefined)} style={{ flex: 1 }} />
                  )}
                  {c.status !== "resolved" ? (
                    <Button label={tr("تم الحل")} onPress={() => updateComplaint(c.id, "resolved", reply || undefined)} style={{ flex: 1 }} />
                  ) : (
                    <Button label={tr("إعادة فتح")} variant="outline" onPress={() => updateComplaint(c.id, "open", reply || undefined)} style={{ flex: 1 }} />
                  )}
                </Row>
                <Row style={{ marginTop: 8 }}>
                  {o && <Button label={tr("فتح الطلب")} variant="ghost" onPress={() => router.push(`/order/${o.id}`)} style={{ flex: 1 }} />}
                  {drv && (
                    <Button
                      label={tr("مخالفة للسائق")}
                      variant="ghost"
                      icon="alert-circle-outline"
                      onPress={() => addViolation(drv.id, "complaint", c.message.slice(0, 120), 1, o?.id)}
                      style={{ flex: 1 }}
                    />
                  )}
                </Row>
              </View>
            )}
          </Card>
        );
      })}
      <Title style={{ marginTop: 8, fontSize: 13, color: colors.muted }}>{tr("العملاء يقدرون يرفعون شكوى من رابط تتبع الطلب.")}</Title>
    </ScrollView>
  );
}
