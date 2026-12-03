import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Button, Empty, Field, PickList, s, Segmented, Title } from "../../src/components/ui";
import { formatMoney } from "../../src/theme";
import type { PaymentMethod } from "../../src/types";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";
import { parseAmount } from "../../src/utils";

export default function EditOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, restaurants, editOrder } = useStore();
  const order = orders.find((o) => o.id === id);

  const [restaurantId, setRestaurantId] = useState(order?.restaurantId ?? "");
  const [items, setItems] = useState(order?.items ?? "");
  const [amount, setAmount] = useState(order ? String(order.amount) : "");
  const [fee, setFee] = useState(order ? String(order.deliveryFee) : "");
  const [address, setAddress] = useState(order?.address ?? "");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [payment, setPayment] = useState<PaymentMethod>(order?.paymentMethod ?? "cash");
  const [saving, setSaving] = useState(false);

  if (!order) return <Empty text="الطلب غير موجود" />;

  const save = async () => {
    if (!items.trim()) return notify("ناقص", "اكتب محتوى الطلب.");
    if (!(parseAmount(amount) > 0)) return notify("ناقص", "اكتب قيمة الطلب.");
    if (!address.trim()) return notify("ناقص", "اكتب عنوان التوصيل.");
    setSaving(true);
    const ok = await editOrder(order.id, {
      restaurantId,
      items: items.trim(),
      amount: parseAmount(amount),
      deliveryFee: parseAmount(fee),
      address: address.trim(),
      notes: notes.trim(),
      ...(order.status !== "delivered" ? { paymentMethod: payment } : {}),
    });
    setSaving(false);
    if (ok) router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: `تعديل طلب #${order.number}` }} />
        <Title>المطعم</Title>
        <PickList
          options={restaurants.map((r) => ({ value: r.id, label: r.name, sub: r.address }))}
          value={restaurantId}
          onChange={setRestaurantId}
          placeholder="ابحث عن مطعم"
        />
        <View style={{ height: 16 }} />
        <Field label="عنوان التوصيل" value={address} onChangeText={setAddress} />
        <Field label="محتوى الطلب" value={items} onChangeText={setItems} multiline />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="قيمة الطلب (د.ك)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="رسوم التوصيل (د.ك)" value={fee} onChangeText={setFee} keyboardType="decimal-pad" />
          </View>
        </View>
        <Field label="ملاحظات" value={notes} onChangeText={setNotes} />
        {order.status !== "delivered" && (
          <>
            <Title>طريقة الدفع</Title>
            <Segmented
              options={[
                { value: "cash", label: `💵 كاش عند الاستلام${parseAmount(amount) > 0 ? ` (${formatMoney(parseAmount(amount) + parseAmount(fee))})` : ""}` },
                { value: "paid", label: "💳 مدفوع مسبقاً" },
              ]}
              value={payment}
              onChange={setPayment}
            />
            <View style={{ height: 12 }} />
          </>
        )}
        <Button label={saving ? "جاري الحفظ..." : "حفظ التعديلات"} icon="checkmark" onPress={save} disabled={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
