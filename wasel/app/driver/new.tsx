import { tr } from "../../src/i18n";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Button, Field, s, Segmented, Title } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";
import { parseAmount } from "../../src/utils";

// قيم تنحفظ بالعربي، والعرض يترجم
const vehicles = ["دراجة نارية", "سيارة", "دراجة هوائية"];

// إضافة أو تعديل سائق. id موجود = تعديل
export default function DriverForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { drivers, company, addDriver, editDriver } = useStore();
  const existing = drivers.find((d) => d.id === id);
  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [vehicle, setVehicle] = useState(existing?.vehicle || vehicles[0]);
  const [pct, setPct] = useState(existing?.commissionPct != null ? String(existing.commissionPct) : "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim() || !phone.trim()) return notify(tr("ناقص"), tr("اكتب اسم السائق ورقم هاتفه."));
    const n = pct.trim() ? parseAmount(pct) : undefined;
    if (n != null && n > 100) return notify(tr("النسبة"), tr("النسبة من 0 إلى 100."));
    setSaving(true);
    const data = { name: name.trim(), phone: phone.trim(), vehicle, commissionPct: n };
    const ok = existing ? await editDriver(existing.id, data) : (await addDriver(data), true);
    setSaving(false);
    if (ok) router.back();
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: existing ? tr("تعديل السائق") : tr("إضافة سائق") }} />
      <Field label={tr("اسم السائق")} value={name} onChangeText={setName} />
      <Field label={tr("رقم الهاتف")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Title>{tr("نوع المركبة")}</Title>
      <Segmented
        options={[...new Set([...vehicles, vehicle])].map((v) => ({ value: v, label: tr(v) }))}
        value={vehicle}
        onChange={setVehicle}
      />
      <View style={{ height: 16 }} />
      <Field label={tr("نسبة السائق من رسوم التوصيل % (فاضي = نسبة الشركة {0}%)", company.driverSharePct)} value={pct} onChangeText={setPct} keyboardType="decimal-pad" />
      <View style={{ height: 8 }} />
      <Button label={saving ? tr("جاري الحفظ...") : tr("حفظ السائق")} icon="checkmark" onPress={save} disabled={saving} />
    </ScrollView>
  );
}
