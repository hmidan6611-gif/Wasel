import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { SignaturePad } from "../../src/components/SignaturePad";
import { Badge, Button, Card, Empty, Field, Muted, Row, s, Title } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { useStore } from "../../src/store";
import { colors, formatDate, formatMoney } from "../../src/theme";
import { digitsOnly, parseAmount } from "../../src/utils";

/**
 * إثبات التسليم لمنع النزاعات: رمز العميل (OTP) + صورة الطلب + توقيع + الموقع والوقت.
 * السيرفر يتحقق من الرمز ويسجّل كل شي.
 */
export default function DeliverScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, customers, company, confirmDelivery } = useStore();
  const order = orders.find((o) => o.id === id);
  const customer = customers.find((c) => c.id === order?.customerId);
  const [code, setCode] = useState("");
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [posError, setPosError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now] = useState(Date.now());
  const [cashMode, setCashMode] = useState<"full" | "other" | null>(null);
  const [cashOther, setCashOther] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) return setPosError("ما سمحت بالموقع");
        const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        setPos({ lat: p.coords.latitude, lng: p.coords.longitude });
      } catch {
        setPosError("ما قدرنا نحدد الموقع");
      }
    })();
  }, []);

  if (!order) return <Empty text="الطلب غير موجود" />;
  if (order.status === "delivered") {
    return (
      <View style={[s.screen, { alignItems: "center", justifyContent: "center", padding: 24 }]}>
        <Text style={{ fontSize: 60 }}>✅</Text>
        <Title style={{ marginTop: 10 }}>تم تسليم طلب #{order.number}</Title>
        <Button label="رجوع" onPress={() => router.back()} style={{ alignSelf: "stretch", marginTop: 16 }} />
      </View>
    );
  }

  const takePhoto = async () => {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.45, base64: true, exif: false };
    let res: ImagePicker.ImagePickerResult;
    if (Platform.OS === "web") res = await ImagePicker.launchImageLibraryAsync(opts);
    else {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return notify("الكاميرا", "اسمح للتطبيق باستخدام الكاميرا من الإعدادات.");
      res = await ImagePicker.launchCameraAsync(opts);
    }
    const a = res.assets?.[0];
    if (!res.canceled && a?.base64) setPhoto({ uri: a.uri, base64: a.base64 });
  };

  const submit = async () => {
    const otp = digitsOnly(code);
    if (company.requireOtp && otp.length !== 4) return notify("رمز التسليم", "اطلب من العميل رمز التسليم (4 أرقام) من رابط التتبع واكتبه.");
    if (company.requirePhoto && !photo) return notify("الصورة", "صوّر الطلب عند التسليم.");
    const due = order.amount + order.deliveryFee;
    let cash: number | undefined;
    if (order.paymentMethod === "cash") {
      if (!cashMode) return notify("الكاش", `أكّد إنك استلمت ${formatMoney(due)} من العميل.`);
      cash = cashMode === "full" ? due : parseAmount(cashOther);
      if (cashMode === "other" && !(cash >= 0 && cashOther.trim())) return notify("الكاش", "اكتب المبلغ اللي استلمته فعلاً.");
    }
    setBusy(true);
    const ok = await confirmDelivery({
      orderId: order.id,
      code: otp || undefined,
      photoBase64: photo?.base64,
      signature: signature ?? undefined,
      lat: pos?.lat,
      lng: pos?.lng,
      cash,
    });
    setBusy(false);
    if (ok) {
      notify("تم التسليم ✅", `طلب #${order.number} انسجّل مع إثبات التسليم.`);
      router.back();
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: `تسليم طلب #${order.number}` }} />
      <Card>
        <Row>
          <Text style={s.bold}>{customer?.name ?? "العميل"}</Text>
          <Text style={[s.bold, { color: colors.primary }]}>{formatMoney(order.amount + order.deliveryFee)}</Text>
        </Row>
        <Muted style={{ marginTop: 4 }}>{order.address}</Muted>
        <Muted>{order.items}</Muted>
      </Card>

      {order.paymentMethod === "cash" ? (
        <Card style={{ borderColor: colors.success, borderWidth: 1.5, backgroundColor: "#F0FDF4" }}>
          <Title style={{ marginBottom: 4 }}>💵 حصّل من العميل</Title>
          <Text style={{ fontSize: 30, fontWeight: "800", color: colors.success, textAlign: "center", marginVertical: 6 }}>
            {formatMoney(order.amount + order.deliveryFee)}
          </Text>
          <Muted style={{ textAlign: "center", marginBottom: 8 }}>
            الطلب {formatMoney(order.amount)} + التوصيل {formatMoney(order.deliveryFee)}
          </Muted>
          <Row style={{ gap: 8 }}>
            <Button label="✓ استلمت المبلغ كامل" variant={cashMode === "full" ? "primary" : "outline"} onPress={() => setCashMode("full")} style={{ flex: 1 }} />
            <Button label="مبلغ مختلف" variant={cashMode === "other" ? "danger" : "ghost"} onPress={() => setCashMode("other")} style={{ flex: 1 }} />
          </Row>
          {cashMode === "other" && (
            <View style={{ marginTop: 10 }}>
              <Field label="المبلغ اللي استلمته (د.ك)" value={cashOther} onChangeText={setCashOther} keyboardType="decimal-pad" placeholder="0.000" />
              <Muted>راح يوصل تنبيه للإدارة بالفرق.</Muted>
            </View>
          )}
        </Card>
      ) : (
        <Card style={{ backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }}>
          <Text style={[s.bold, { color: colors.info }]}>💳 الطلب مدفوع مسبقاً، لا تستلم أي مبلغ من العميل.</Text>
        </Card>
      )}

      <Card>
        <Row>
          <Title style={{ marginBottom: 0 }}>🔐 رمز التسليم</Title>
          {company.requireOtp ? <Badge label="إلزامي" color={colors.danger} /> : <Badge label="اختياري" color={colors.muted} />}
        </Row>
        <Muted style={{ marginVertical: 6 }}>العميل يلقى الرمز في رابط التتبع أو رسالة الطلب.</Muted>
        <TextInput
          value={code}
          onChangeText={(t) => setCode(digitsOnly(t).slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="● ● ● ●"
          placeholderTextColor="#94A3B8"
          style={[s.input, { fontSize: 30, letterSpacing: 14, textAlign: "center", fontWeight: "800" }]}
        />
      </Card>

      <Card>
        <Row>
          <Title style={{ marginBottom: 0 }}>📷 صورة الطلب</Title>
          {company.requirePhoto ? <Badge label="إلزامي" color={colors.danger} /> : <Badge label="اختياري" color={colors.muted} />}
        </Row>
        {photo ? (
          <Image source={{ uri: photo.uri }} style={{ width: "100%", height: 200, borderRadius: 12, marginTop: 10 }} resizeMode="cover" />
        ) : null}
        <Button label={photo ? "إعادة التصوير" : "صوّر الطلب عند الباب"} variant="outline" icon="camera-outline" onPress={takePhoto} style={{ marginTop: 10 }} />
      </Card>

      <Card>
        <Title>✍️ توقيع العميل (اختياري)</Title>
        <SignaturePad onChange={setSignature} />
      </Card>

      <Card>
        <Row style={{ justifyContent: "flex-start" }}>
          <Ionicons name={pos ? "location" : "location-outline"} size={20} color={pos ? colors.success : colors.muted} />
          <Text style={s.text}>{pos ? `الموقع: ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : posError || "جاري تحديد الموقع..."}</Text>
        </Row>
        <Row style={{ justifyContent: "flex-start", marginTop: 6 }}>
          <Ionicons name="time-outline" size={20} color={colors.success} />
          <Text style={s.text}>الوقت: {formatDate(now)}</Text>
        </Row>
      </Card>

      <Button label={busy ? "جاري التسجيل..." : "تأكيد التسليم"} icon="checkmark-done-circle-outline" onPress={submit} disabled={busy} />
    </ScrollView>
  );
}
