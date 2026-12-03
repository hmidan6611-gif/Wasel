import { tr } from "../../src/i18n";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { AddressForm, addressError, finalAddress, initAddress } from "../../src/components/AddressForm";
import { Button, Empty, Field, PickList, s, Segmented, Title } from "../../src/components/ui";
import { formatMoney } from "../../src/theme";
import type { PaymentMethod } from "../../src/types";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";
import { parseAmount, parseLatLng } from "../../src/utils";

export default function EditOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, restaurants, editOrder } = useStore();
  const order = orders.find((o) => o.id === id);

  const [restaurantId, setRestaurantId] = useState(order?.restaurantId ?? "");
  const [items, setItems] = useState(order?.items ?? "");
  const [amount, setAmount] = useState(order ? String(order.amount) : "");
  const [fee, setFee] = useState(order ? String(order.deliveryFee) : "");
  const [init0] = useState(() => initAddress(order?.address, order?.lat, order?.lng));
  const [addr, setAddr] = useState(init0.addr);
  const [loc, setLoc] = useState(init0.loc);
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [payment, setPayment] = useState<PaymentMethod>(order?.paymentMethod ?? "cash");
  const [saving, setSaving] = useState(false);

  if (!order) return <Empty text={tr("الطلب غير موجود")} />;

  const save = async () => {
    if (!items.trim()) return notify(tr("ناقص"), tr("اكتب محتوى الطلب."));
    if (!(parseAmount(amount) > 0)) return notify(tr("ناقص"), tr("اكتب قيمة الطلب."));
    const addrErr = addressError(addr, loc);
    if (addrErr) return notify(tr("العنوان ناقص"), addrErr);
    const point = parseLatLng(loc);
    setSaving(true);
    const ok = await editOrder(order.id, {
      restaurantId,
      items: items.trim(),
      amount: parseAmount(amount),
      deliveryFee: parseAmount(fee),
      address: finalAddress(addr, loc),
      lat: point?.lat,
      lng: point?.lng,
      notes: notes.trim(),
      ...(order.status !== "delivered" ? { paymentMethod: payment } : {}),
    });
    setSaving(false);
    if (ok) router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: tr("تعديل طلب #{0}", order.number) }} />
        <Title>{tr("المطعم")}</Title>
        <PickList
          options={restaurants.map((r) => ({ value: r.id, label: r.name, sub: r.address }))}
          value={restaurantId}
          onChange={setRestaurantId}
          placeholder={tr("ابحث عن مطعم")}
        />
        <View style={{ height: 16 }} />
        <Title>{tr("عنوان التوصيل")}</Title>
        <AddressForm value={addr} onChange={setAddr} loc={loc} onLoc={setLoc} />
        <Field label={tr("محتوى الطلب")} value={items} onChangeText={setItems} multiline />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label={tr("قيمة الطلب (د.ك)")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={tr("رسوم التوصيل (د.ك)")} value={fee} onChangeText={setFee} keyboardType="decimal-pad" />
          </View>
        </View>
        <Field label={tr("ملاحظات")} value={notes} onChangeText={setNotes} />
        {order.status !== "delivered" && (
          <>
            <Title>{tr("طريقة الدفع")}</Title>
            <Segmented
              options={[
                { value: "cash", label: tr("💵 كاش عند الاستلام") + (parseAmount(amount) > 0 ? ` (${formatMoney(parseAmount(amount) + parseAmount(fee))})` : "") },
                { value: "paid", label: tr("💳 مدفوع مسبقاً") },
              ]}
              value={payment}
              onChange={setPayment}
            />
            <View style={{ height: 12 }} />
          </>
        )}
        <Button label={saving ? tr("جاري الحفظ...") : tr("حفظ التعديلات")} icon="checkmark" onPress={save} disabled={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
