import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Button, Field, Muted, s } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";

export default function NewPartner() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const isRestaurant = type === "restaurant";
  const { addCustomer, addRestaurant } = useStore();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");

  const save = async () => {
    if (!name.trim() || !phone.trim() || !address.trim()) return notify("ناقص", "عبّ الاسم والهاتف والعنوان.");
    if (isRestaurant) {
      const la = parseFloat(lat);
      const ln = parseFloat(lng);
      await addRestaurant({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        // إذا ما انكتبت الإحداثيات نحط موقع وسط مدينة الكويت
        lat: isNaN(la) ? 29.3759 : la,
        lng: isNaN(ln) ? 47.9774 : ln,
      });
    } else {
      await addCustomer({ name: name.trim(), phone: phone.trim(), address: address.trim() });
    }
    router.back();
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isRestaurant ? "إضافة مطعم" : "إضافة عميل" }} />
      <Field label={isRestaurant ? "اسم المطعم" : "اسم العميل"} value={name} onChangeText={setName} />
      <Field label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label="العنوان" value={address} onChangeText={setAddress} placeholder="المنطقة، القطعة، الشارع، المبنى" />
      {isRestaurant && (
        <>
          <Muted style={{ marginBottom: 8 }}>موقع المطعم على الخريطة (اختياري): انسخه من خرائط Google.</Muted>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label="خط العرض" value={lat} onChangeText={setLat} keyboardType="numbers-and-punctuation" placeholder="29.3375" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="خط الطول" value={lng} onChangeText={setLng} keyboardType="numbers-and-punctuation" placeholder="48.0763" />
            </View>
          </View>
        </>
      )}
      <Button label="حفظ" icon="checkmark" onPress={save} style={{ marginTop: 10 }} />
    </ScrollView>
  );
}
