import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Button, Field, s, Segmented, Title } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";

const vehicles = ["دراجة نارية", "سيارة", "دراجة هوائية"];

// إضافة أو تعديل سائق. id موجود = تعديل
export default function DriverForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { drivers, addDriver, editDriver } = useStore();
  const existing = drivers.find((d) => d.id === id);
  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [vehicle, setVehicle] = useState(existing?.vehicle || vehicles[0]);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim() || !phone.trim()) return notify("ناقص", "اكتب اسم السائق ورقم هاتفه.");
    setSaving(true);
    const data = { name: name.trim(), phone: phone.trim(), vehicle };
    const ok = existing ? await editDriver(existing.id, data) : (await addDriver(data), true);
    setSaving(false);
    if (ok) router.back();
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: existing ? "تعديل السائق" : "إضافة سائق" }} />
      <Field label="اسم السائق" value={name} onChangeText={setName} />
      <Field label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Title>نوع المركبة</Title>
      <Segmented
        options={[...new Set([...vehicles, vehicle])].map((v) => ({ value: v, label: v }))}
        value={vehicle}
        onChange={setVehicle}
      />
      <View style={{ height: 24 }} />
      <Button label={saving ? "جاري الحفظ..." : "حفظ السائق"} icon="checkmark" onPress={save} disabled={saving} />
    </ScrollView>
  );
}
