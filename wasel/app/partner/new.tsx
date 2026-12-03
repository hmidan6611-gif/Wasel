import * as Location from "expo-location";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Button, Field, Muted, s } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";
import { colors } from "../../src/theme";
import { parseAmount, parseLatLng, samePhone } from "../../src/utils";

// إضافة أو تعديل عميل/مطعم. id موجود = تعديل
export default function PartnerForm() {
  const { type, id } = useLocalSearchParams<{ type?: string; id?: string }>();
  const isRestaurant = type === "restaurant";
  const { customers, restaurants, company, addCustomer, addRestaurant, editCustomer, editRestaurant } = useStore();
  const existing = id ? (isRestaurant ? restaurants : customers).find((x) => x.id === id) : undefined;
  const existingRestaurant = isRestaurant ? restaurants.find((x) => x.id === id) : undefined;

  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [address, setAddress] = useState(existing?.address ?? "");
  const existingCustomer = !isRestaurant ? customers.find((x) => x.id === id) : undefined;
  const [coords, setCoords] = useState(
    existingRestaurant ? `${existingRestaurant.lat}, ${existingRestaurant.lng}` : existingCustomer?.lat != null ? `${existingCustomer.lat}, ${existingCustomer.lng}` : ""
  );
  const [pct, setPct] = useState(existingRestaurant?.commissionPct != null ? String(existingRestaurant.commissionPct) : "");
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const parsed = parseLatLng(coords);
  const duplicate =
    !isRestaurant && phone.trim().length >= 8 ? customers.find((c) => c.id !== id && samePhone(c.phone, phone)) : undefined;

  const locateMe = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return notify("الموقع", "لازم تسمح باستخدام الموقع.");
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords(`${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`);
    } catch {
      notify("الموقع", "ما قدرنا نحدد موقعك. جرّب مرة ثانية أو الصق رابط من خرائط Google.");
    } finally {
      setLocating(false);
    }
  };

  const save = async () => {
    if (!name.trim() || !phone.trim() || !address.trim()) return notify("ناقص", "عبّ الاسم والهاتف والعنوان.");
    if (coords.trim() && !parsed) return notify("الموقع", "ما فهمنا الإحداثيات. الصق رابط خرائط Google أو اكتبها بالشكل 29.33, 48.07");
    setSaving(true);
    const base = { name: name.trim(), phone: phone.trim(), address: address.trim() };
    let ok = true;
    if (isRestaurant) {
      // إذا ما انكتبت الإحداثيات نحط موقع وسط مدينة الكويت
      const loc = parsed ?? (existingRestaurant ? { lat: existingRestaurant.lat, lng: existingRestaurant.lng } : { lat: 29.3759, lng: 47.9774 });
      const commissionPct = pct.trim() ? parseAmount(pct) : undefined;
      if (existing) ok = await editRestaurant(existing.id, { ...base, ...loc, commissionPct });
      else await addRestaurant({ ...base, ...loc, commissionPct });
    } else {
      const loc = parsed ? { lat: parsed.lat, lng: parsed.lng } : {};
      if (existing) ok = await editCustomer(existing.id, { ...base, ...loc });
      else ok = !!(await addCustomer({ ...base, ...loc }));
    }
    setSaving(false);
    if (ok) router.back();
  };

  const title = `${existing ? "تعديل" : "إضافة"} ${isRestaurant ? "مطعم" : "عميل"}`;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title }} />
        <Field label={isRestaurant ? "اسم المطعم" : "اسم العميل"} value={name} onChangeText={setName} />
        <Field label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        {duplicate && (
          <Text style={{ color: colors.warning, marginTop: -8, marginBottom: 12, textAlign: "left" }}>⚠️ الرقم مسجّل باسم «{duplicate.name}»</Text>
        )}
        <Field label="العنوان" value={address} onChangeText={setAddress} placeholder="المنطقة، القطعة، الشارع، المبنى" />
        {isRestaurant && (
          <Field label={`عمولة الشركة من طلبات المطعم % (فاضي = ${company.restaurantCommissionPct}%)`} value={pct} onChangeText={setPct} keyboardType="decimal-pad" />
        )}
        {(
          <>
            <Field
              label={isRestaurant ? "موقع المطعم على الخريطة" : "موقع العميل (اختياري)"}
              value={coords}
              onChangeText={setCoords}
              placeholder="الصق رابط خرائط Google أو 29.3375, 48.0763"
              autoCapitalize="none"
            />
            {coords.trim() !== "" && (
              <Muted style={{ marginTop: -8, marginBottom: 10, color: parsed ? colors.success : colors.danger }}>
                {parsed ? `✓ ${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}` : "✗ ما قدرنا نقرأ الموقع"}
              </Muted>
            )}
            <Button
              label={locating ? "جاري تحديد الموقع..." : "استخدم موقعي الحالي"}
              icon="locate-outline"
              variant="outline"
              onPress={locateMe}
              disabled={locating}
              style={{ marginBottom: 6 }}
            />
            <Muted style={{ marginBottom: 8 }}>{isRestaurant ? "الموقع يساعد التطبيق يقترح أقرب سائق للمطعم." : "الموقع يحسّن الوقت المتوقع وتتبع العميل وأفضل مسار للسائق."}</Muted>
          </>
        )}
        <View style={{ height: 10 }} />
        <Button label={saving ? "جاري الحفظ..." : "حفظ"} icon="checkmark" onPress={save} disabled={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
