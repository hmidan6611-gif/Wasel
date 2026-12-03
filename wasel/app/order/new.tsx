import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Button, Field, Muted, s, Segmented, Title } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";
import { formatMoney } from "../../src/theme";

export default function NewOrder() {
  const { customers, restaurants, drivers, addOrder, addCustomer } = useStore();
  const [restaurantId, setRestaurantId] = useState(restaurants[0]?.id ?? "");
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [newCustomer, setNewCustomer] = useState(customers.length === 0);
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [address, setAddress] = useState(customers[0]?.address ?? "");
  const [items, setItems] = useState("");
  const [amount, setAmount] = useState("");
  const [fee, setFee] = useState("1");
  const [notes, setNotes] = useState("");
  const [driverId, setDriverId] = useState("none");
  const [saving, setSaving] = useState(false);

  const available = drivers.filter((d) => d.status === "available");
  const total = (parseFloat(amount) || 0) + (parseFloat(fee) || 0);

  const pickCustomer = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) setAddress(c.address);
  };

  const save = async () => {
    if (saving) return;
    if (!restaurantId) return notify("ناقص", "أضف مطعم أول من تبويب العملاء والمطاعم.");
    if (!items.trim()) return notify("ناقص", "اكتب محتوى الطلب.");
    if (!(parseFloat(amount) > 0)) return notify("ناقص", "اكتب قيمة الطلب.");
    if (!address.trim()) return notify("ناقص", "اكتب عنوان التوصيل.");

    if (newCustomer && (!cName.trim() || !cPhone.trim())) return notify("ناقص", "اكتب اسم العميل ورقم هاتفه.");
    if (!newCustomer && !customerId) return notify("ناقص", "اختر العميل.");
    setSaving(true);
    let cid = customerId;
    if (newCustomer) {
      const c = await addCustomer({ name: cName.trim(), phone: cPhone.trim(), address: address.trim() });
      if (!c) return setSaving(false);
      cid = c.id;
    }

    const order = await addOrder({
      customerId: cid,
      restaurantId,
      driverId: driverId === "none" ? undefined : driverId,
      items: items.trim(),
      amount: parseFloat(amount),
      deliveryFee: parseFloat(fee) || 0,
      address: address.trim(),
      notes: notes.trim() || undefined,
    });
    setSaving(false);
    if (order) router.replace(`/order/${order.id}`);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Title>المطعم</Title>
        {restaurants.length === 0 ? (
          <Muted>ما فيه مطاعم. أضف مطعم أول.</Muted>
        ) : (
          <Segmented options={restaurants.map((r) => ({ value: r.id, label: r.name }))} value={restaurantId} onChange={setRestaurantId} />
        )}

        <View style={{ height: 16 }} />
        <Title>العميل</Title>
        <Segmented
          options={[
            ...(customers.length ? [{ value: "existing", label: "عميل موجود" }] : []),
            { value: "new", label: "عميل جديد" },
          ]}
          value={newCustomer ? "new" : "existing"}
          onChange={(v) => setNewCustomer(v === "new")}
        />
        <View style={{ height: 10 }} />
        {newCustomer ? (
          <>
            <Field label="اسم العميل" value={cName} onChangeText={setCName} />
            <Field label="رقم الهاتف" value={cPhone} onChangeText={setCPhone} keyboardType="phone-pad" />
          </>
        ) : (
          <Segmented options={customers.map((c) => ({ value: c.id, label: c.name }))} value={customerId} onChange={pickCustomer} />
        )}

        <View style={{ height: 16 }} />
        <Field label="عنوان التوصيل" value={address} onChangeText={setAddress} placeholder="المنطقة، القطعة، الشارع، المنزل" />
        <Field label="محتوى الطلب" value={items} onChangeText={setItems} multiline placeholder="مثال: 2 شاورما + بطاطا" />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="قيمة الطلب (د.ك)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.000" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="رسوم التوصيل (د.ك)" value={fee} onChangeText={setFee} keyboardType="decimal-pad" />
          </View>
        </View>
        <Field label="ملاحظات (اختياري)" value={notes} onChangeText={setNotes} />

        <Title>السائق</Title>
        <Segmented
          options={[{ value: "none", label: "لاحقاً" }, ...available.map((d) => ({ value: d.id, label: d.name }))]}
          value={driverId}
          onChange={setDriverId}
        />
        {available.length === 0 && <Muted style={{ marginTop: 6 }}>ما فيه سائق متاح الحين.</Muted>}

        <View style={[s.card, { marginTop: 20 }]}>
          <Text style={s.muted}>الإجمالي</Text>
          <Text style={[s.bold, { fontSize: 22 }]}>{formatMoney(total)}</Text>
        </View>
        <Button label={saving ? "جاري الحفظ..." : "حفظ الطلب"} icon="checkmark" onPress={save} disabled={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
