import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { t, tr } from "../i18n";
import { colors, F, formatDate, formatMoney } from "../theme";
import type { CashBalance, CashSettlement } from "../types";
import { formatDuration, minutesSince, parseAmount } from "../utils";
import { Badge, Button, Card, Field, Muted, Row, s } from "./ui";

/** نافذة استلام كاش من سائق */
export function SettleModal({
  visible,
  driverName,
  due,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  driverName: string;
  due: number;
  onSubmit: (amount: number, note: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) {
      setAmount(due > 0 ? due.toFixed(3) : "");
      setNote("");
    }
  }, [visible, due]);
  const value = parseAmount(amount);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={[s.card, { width: "92%", maxWidth: 460, padding: 18 }]} onPress={() => {}}>
          <Text style={s.title}>{tr("💵 استلام كاش من")}{" "}{driverName}</Text>
          <Muted style={{ marginBottom: 10 }}>{tr("المستحق عليه الحين:")}{" "}{formatMoney(due)}</Muted>
          <Field label={tr("المبلغ المستلم (د.ك)")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.000" />
          <Field label={tr("ملاحظة (اختياري)")} value={note} onChangeText={setNote} placeholder={tr("مثلاً: تسليم نهاية الدوام")} />
          {value > due + 0.0005 && due >= 0 && <Muted style={{ color: colors.warning, marginBottom: 8 }}>{tr("المبلغ أكبر من المستحق، والفرق ينحسب رصيد للسائق.")}</Muted>}
          <View style={s.row}>
            <Button label={tr("رجوع")} variant="ghost" onPress={onClose} style={{ flex: 1 }} />
            <Button
              label={busy ? tr("جاري الحفظ...") : tr("تأكيد الاستلام")}
              disabled={busy || !(value > 0)}
              onPress={async () => {
                setBusy(true);
                const ok = await onSubmit(value, note.trim());
                setBusy(false);
                if (ok) onClose();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** ملخص كاش سائق واحد */
export function CashSummary({ balance, limit, onSettle }: { balance?: CashBalance; limit: number; onSettle?: () => void }) {
  const due = balance?.due ?? 0;
  const over = limit > 0 && due >= limit;
  const color = due <= 0.0005 ? colors.success : over ? colors.danger : colors.warning;
  return (
    <Card style={{ borderColor: color, borderWidth: 1.5 }}>
      <Row>
        <Text style={s.bold}>{t("cs_title")}</Text>
        {over && <Badge label={t("over_limit")} color={colors.danger} />}
      </Row>
      <Text style={{ fontSize: 28, fontFamily: F.bold, color, marginVertical: 6, textAlign: "left" }}>{formatMoney(Math.max(0, due))}</Text>
      {due < -0.0005 && <Muted>{t("driver_credit", { x: formatMoney(-due) })}</Muted>}
      {balance && (
        <>
          <Row style={{ marginTop: 4 }}>
            <Text style={s.muted}>{t("collected_from_customers")}</Text>
            <Text style={s.text}>{formatMoney(balance.collected)}</Text>
          </Row>
          {balance.kept > 0 && (
            <Row style={{ marginTop: 4 }}>
              <Text style={s.muted}>{t("kept_share")}</Text>
              <Text style={s.text}>- {formatMoney(balance.kept)}</Text>
            </Row>
          )}
          <Row style={{ marginTop: 4 }}>
            <Text style={s.muted}>{t("handed_to_office")}</Text>
            <Text style={s.text}>- {formatMoney(balance.settled)}</Text>
          </Row>
          <Muted style={{ marginTop: 6 }}>
            {t("since_last", { n: balance.sinceLast })}
            {balance.oldestUnsettledAt ? t("oldest_x", { x: formatDuration(minutesSince(balance.oldestUnsettledAt)) }) : ""}
            {limit > 0 ? t("limit_x", { x: formatMoney(limit) }) : ""}
          </Muted>
        </>
      )}
      {onSettle && <Button label={tr("استلام كاش من السائق")} icon="cash-outline" onPress={onSettle} style={{ marginTop: 10 }} />}
    </Card>
  );
}

export function SettlementRow({ item, driverName, onDelete }: { item: CashSettlement; driverName?: string; onDelete?: () => void }) {
  return (
    <Card>
      <Row>
        <Text style={s.bold}>
          {driverName ? `${driverName} · ` : ""}
          {formatMoney(item.amount)}
        </Text>
        <Text style={s.muted}>{formatDate(item.createdAt)}</Text>
      </Row>
      {item.note && <Muted style={{ marginTop: 4 }}>{item.note}</Muted>}
      {onDelete && <Button label={tr("حذف (تصحيح خطأ)")} variant="ghost" onPress={onDelete} style={{ marginTop: 4, paddingVertical: 6 }} />}
    </Card>
  );
}
