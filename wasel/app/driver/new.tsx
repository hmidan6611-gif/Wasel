import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Button, Field, s, Segmented, Title } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";

export default function NewDriver() {
  const { addDriver } = useStore();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicle, setVehicle] = useState("دراجة نارية");

  const save = async () => {
    if (!name.trim() || !phone.trim()) return notify("ناقص", "اكتب اسم السائق ورقم هاتفه.");
    await addDriver({ name: name.trim(), phone: phone.trim(), vehicle });
    router.back();
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Field label="اسم السائق" value={name} onChangeText={setName} />
      <Field label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Title>نوع المركبة</Title>
      <Segmented
        options={["دراجة نارية", "سيارة", "دراجة هوائية"].map((v) => ({ value: v, label: v }))}
        value={vehicle}
        onChange={setVehicle}
      />
      <View style={{ height: 24 }} />
      <Button label="حفظ السائق" icon="checkmark" onPress={save} />
    </ScrollView>
  );
}
