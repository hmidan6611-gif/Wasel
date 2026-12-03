import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { SignaturePad } from "../../src/components/SignaturePad";
import { AddressView } from "../../src/components/AddressView";
import { Badge, Button, Card, Empty, Field, Muted, Row, s, Title } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { t } from "../../src/i18n";
import { useStore } from "../../src/store";
import { colors, F, formatDate, formatMoney } from "../../src/theme";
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
        if (!perm.granted) return setPosError(t("loc_denied"));
        const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        setPos({ lat: p.coords.latitude, lng: p.coords.longitude });
      } catch {
        setPosError(t("loc_fail_short"));
      }
    })();
  }, []);

  if (!order) return <Empty text={t("order_not_found")} />;
  if (order.status === "delivered") {
    return (
      <View style={[s.screen, { alignItems: "center", justifyContent: "center", padding: 24 }]}>
        <Text style={{ fontSize: 60 }}>✅</Text>
        <Title style={{ marginTop: 10 }}>{t("delivered_title", { n: order.number })}</Title>
        <Button label={t("back")} onPress={() => router.back()} style={{ alignSelf: "stretch", marginTop: 16 }} />
      </View>
    );
  }

  const takePhoto = async () => {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.45, base64: true, exif: false };
    let res: ImagePicker.ImagePickerResult;
    if (Platform.OS === "web") res = await ImagePicker.launchImageLibraryAsync(opts);
    else {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return notify(t("camera"), t("camera_perm"));
      res = await ImagePicker.launchCameraAsync(opts);
    }
    const a = res.assets?.[0];
    if (!res.canceled && a?.base64) setPhoto({ uri: a.uri, base64: a.base64 });
  };

  const submit = async () => {
    const otp = digitsOnly(code);
    if (company.requireOtp && otp.length !== 4) return notify(t("otp_title"), t("otp_need"));
    if (company.requirePhoto && !photo) return notify(t("photo"), t("photo_need"));
    const due = order.amount + order.deliveryFee;
    let cash: number | undefined;
    if (order.paymentMethod === "cash") {
      if (!cashMode) return notify(t("cash_title"), t("cash_confirm_need", { x: formatMoney(due) }));
      cash = cashMode === "full" ? due : parseAmount(cashOther);
      if (cashMode === "other" && !(cash >= 0 && cashOther.trim())) return notify(t("cash_title"), t("cash_other_need"));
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
      notify(t("delivered_ok_title"), t("delivered_ok", { n: order.number }));
      router.back();
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t("deliver_title", { n: order.number }) }} />
      <Card>
        <Row>
          <Text style={s.bold}>{customer?.name ?? t("customer")}</Text>
          <Text style={[s.bold, { color: colors.primary }]}>{formatMoney(order.amount + order.deliveryFee)}</Text>
        </Row>
        <View style={{ marginTop: 6 }}>
          <AddressView address={order.address} />
        </View>
        <Muted style={{ marginTop: 6 }}>{order.items}</Muted>
      </Card>

      {order.paymentMethod === "cash" ? (
        <Card style={{ borderColor: colors.success, borderWidth: 1.5, backgroundColor: colors.successBg }}>
          <Title style={{ marginBottom: 4 }}>{t("collect_from_customer")}</Title>
          <Text style={{ fontSize: 30, fontFamily: F.bold, color: colors.success, textAlign: "center", marginVertical: 6 }}>
            {formatMoney(order.amount + order.deliveryFee)}
          </Text>
          <Muted style={{ textAlign: "center", marginBottom: 8 }}>
            {t("order_plus_fee", { a: formatMoney(order.amount), b: formatMoney(order.deliveryFee) })}
          </Muted>
          <Row style={{ gap: 8 }}>
            <Button label={t("got_full")} variant={cashMode === "full" ? "primary" : "outline"} onPress={() => setCashMode("full")} style={{ flex: 1 }} />
            <Button label={t("other_amount")} variant={cashMode === "other" ? "danger" : "ghost"} onPress={() => setCashMode("other")} style={{ flex: 1 }} />
          </Row>
          {cashMode === "other" && (
            <View style={{ marginTop: 10 }}>
              <Field label={t("amount_received_label")} value={cashOther} onChangeText={setCashOther} keyboardType="decimal-pad" placeholder="0.000" />
              <Muted>{t("diff_alert")}</Muted>
            </View>
          )}
        </Card>
      ) : (
        <Card style={{ backgroundColor: colors.infoBg, borderColor: colors.infoBorder }}>
          <Text style={[s.bold, { color: colors.info }]}>{t("prepaid_note")}</Text>
        </Card>
      )}

      <Card>
        <Row>
          <Title style={{ marginBottom: 0 }}>{t("otp_card")}</Title>
          {company.requireOtp ? <Badge label={t("required")} color={colors.danger} /> : <Badge label={t("optional")} color={colors.muted} />}
        </Row>
        <Muted style={{ marginVertical: 6 }}>{t("otp_hint")}</Muted>
        <TextInput
          value={code}
          onChangeText={(t) => setCode(digitsOnly(t).slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="● ● ● ●"
          placeholderTextColor={colors.placeholder}
          style={[s.input, { fontSize: 30, letterSpacing: 14, textAlign: "center", fontFamily: F.bold }]}
        />
      </Card>

      <Card>
        <Row>
          <Title style={{ marginBottom: 0 }}>{t("photo_card")}</Title>
          {company.requirePhoto ? <Badge label={t("required")} color={colors.danger} /> : <Badge label={t("optional")} color={colors.muted} />}
        </Row>
        {photo ? (
          <Image source={{ uri: photo.uri }} style={{ width: "100%", height: 200, borderRadius: 12, marginTop: 10 }} resizeMode="cover" />
        ) : null}
        <Button label={photo ? t("retake") : t("take_photo")} variant="outline" icon="camera-outline" onPress={takePhoto} style={{ marginTop: 10 }} />
      </Card>

      <Card>
        <Title>{t("sign_card")}</Title>
        <SignaturePad onChange={setSignature} />
      </Card>

      <Card>
        <Row style={{ justifyContent: "flex-start" }}>
          <Ionicons name={pos ? "location" : "location-outline"} size={20} color={pos ? colors.success : colors.muted} />
          <Text style={s.text}>{pos ? t("loc_label", { x: `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` }) : posError || t("locating")}</Text>
        </Row>
        <Row style={{ justifyContent: "flex-start", marginTop: 6 }}>
          <Ionicons name="time-outline" size={20} color={colors.success} />
          <Text style={s.text}>{t("time_label", { x: formatDate(now) })}</Text>
        </Row>
      </Card>

      <Button label={busy ? t("saving") : t("confirm_delivery")} icon="checkmark-done-circle-outline" onPress={submit} disabled={busy} />
    </ScrollView>
  );
}
