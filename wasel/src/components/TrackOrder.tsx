import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Button, Card, Muted, Row, s, Segmented, Stars, Title } from "../components/ui";
import { complaintCategory } from "../insights";
import type { MapMarker } from "../leaflet";
import { supabase } from "../supabase";
import { colors, F, formatDate, formatMoney, formatTime, orderStatusColor, orderStatusLabel, timeAgo } from "../theme";
import type { OrderStatus } from "../types";
import { distanceKm, etaMinutes, whatsappUrl } from "../utils";
import { MiniMap } from "./MiniMap";

// صفحة العميل — تفتح بدون تسجيل دخول عن طريق رابط فيه رمز سري
type Tracking = {
  number: number;
  status: OrderStatus;
  items: string;
  total: number;
  address: string;
  created_at: string;
  assigned_at: string | null;
  picked_at: string | null;
  delivered_at: string | null;
  cancel_reason: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  restaurant: string | null;
  restaurant_lat: number | null;
  restaurant_lng: number | null;
  driver: string | null;
  driver_phone: string | null;
  vehicle: string | null;
  driver_lat: number | null;
  driver_lng: number | null;
  driver_seen: string | null;
  delivery_code: string | null;
  company: string;
  support_phone: string | null;
  sla_minutes: number;
  avg_minutes: number | null;
  avg_last_leg: number | null;
  rating: { driver: number; service: number } | null;
  can_rate: boolean;
  history: { number: number; status: OrderStatus; created_at: string; total: number; restaurant: string | null; token: string }[];
  complaints: { category: string; message: string; status: string; resolution: string | null; created_at: string }[];
};

const steps: { key: OrderStatus; label: string; icon: string }[] = [
  { key: "new", label: "استلمنا طلبك", icon: "📝" },
  { key: "assigned", label: "السائق متجه للمطعم", icon: "🛵" },
  { key: "picked", label: "طلبك في الطريق", icon: "🚀" },
  { key: "delivered", label: "تم التسليم", icon: "✅" },
];

const ms = (t: string | null) => (t ? new Date(t).getTime() : 0);

/** تقدير وقت الوصول بالدقائق من الحين */
function eta(d: Tracking): number | null {
  if (d.status === "delivered" || d.status === "cancelled") return null;
  const fresh = d.driver_seen && Date.now() - ms(d.driver_seen) < 30 * 60000;
  const hasDest = d.dest_lat != null && d.dest_lng != null;
  const hasRest = d.restaurant_lat != null && d.restaurant_lng != null;
  const trip = hasDest && hasRest ? etaMinutes(distanceKm(d.restaurant_lat!, d.restaurant_lng!, d.dest_lat!, d.dest_lng!)) : (d.avg_last_leg ?? 15);
  if (d.status === "picked") {
    if (fresh && hasDest && d.driver_lat != null) return etaMinutes(distanceKm(d.driver_lat, d.driver_lng!, d.dest_lat!, d.dest_lng!));
    return Math.max(3, (d.avg_last_leg ?? 15) - Math.floor((Date.now() - ms(d.picked_at)) / 60000));
  }
  if (d.status === "assigned") {
    const toRest = fresh && hasRest && d.driver_lat != null ? etaMinutes(distanceKm(d.driver_lat, d.driver_lng!, d.restaurant_lat!, d.restaurant_lng!)) : 10;
    return Math.max(toRest, 8) + trip;
  }
  const elapsed = Math.floor((Date.now() - ms(d.created_at)) / 60000);
  return Math.max(10, (d.avg_minutes ?? d.sla_minutes) - elapsed, 5 + 10 + trip);
}

function browserNotify(title: string, body: string) {
  if (Platform.OS !== "web" || typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "granted") new Notification(title, { body });
}

export function TrackOrder({ token }: { token: string }) {
  const [data, setData] = useState<Tracking | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const [notifyOn, setNotifyOn] = useState(Platform.OS === "web" && typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted");
  const lastStatus = useRef<OrderStatus | null>(null);

  const load = useCallback(async () => {
    const { data: res, error } = await supabase.rpc("track_order", { p_token: token });
    if (error || !res) return setState((st) => (st === "ok" ? st : "missing"));
    const d = res as Tracking;
    if (lastStatus.current && lastStatus.current !== d.status) {
      const step = steps.find((x) => x.key === d.status);
      browserNotify(`طلب #${d.number}`, d.status === "cancelled" ? "تم إلغاء الطلب" : (step?.label ?? orderStatusLabel[d.status]));
    }
    lastStatus.current = d.status;
    setData(d);
    setState("ok");
  }, [token]);

  useEffect(() => {
    load();
    const t = setInterval(load, 10000); // تحديث كل 10 ثواني
    return () => clearInterval(t);
  }, [load]);

  const markers = useMemo<MapMarker[]>(() => {
    if (!data) return [];
    const list: MapMarker[] = [];
    if (data.restaurant && data.restaurant_lat != null && data.restaurant_lng != null)
      list.push({ lat: data.restaurant_lat, lng: data.restaurant_lng, title: data.restaurant, sub: "المطعم", color: colors.primary, emoji: "🍽️" });
    if (data.dest_lat != null && data.dest_lng != null) list.push({ lat: data.dest_lat, lng: data.dest_lng, title: "موقعك", color: colors.success, emoji: "🏠" });
    if (data.driver_lat != null && data.driver_lng != null)
      list.push({ lat: data.driver_lat, lng: data.driver_lng, title: data.driver ?? "السائق", sub: "موقع السائق", color: colors.warning, emoji: "🛵" });
    return list;
  }, [data?.driver_lat, data?.driver_lng, data?.restaurant_lat, data?.dest_lat]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state === "loading")
    return (
      <View style={[s.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );

  if (state === "missing" || !data)
    return (
      <View style={[s.screen, { alignItems: "center", justifyContent: "center", padding: 24 }]}>
        <Text style={{ fontSize: 44 }}>🔍</Text>
        <Text style={[s.bold, { marginTop: 8, textAlign: "center" }]}>الرابط غير صحيح أو انتهت صلاحيته</Text>
      </View>
    );

  const idx = steps.findIndex((x) => x.key === data.status);
  const cancelled = data.status === "cancelled";
  const active = !cancelled && data.status !== "delivered";
  const minutes = eta(data);
  const arrival = minutes != null ? Date.now() + minutes * 60000 : null;

  const enableNotify = async () => {
    if (Platform.OS !== "web" || !("Notification" in window)) return;
    const p = await Notification.requestPermission();
    setNotifyOn(p === "granted");
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { maxWidth: 560, width: "100%", alignSelf: "center" }]} keyboardShouldPersistTaps="handled">
      <Text style={[s.muted, { textAlign: "center", marginTop: 6 }]}>
        {data.company} · طلب رقم #{data.number}
      </Text>

      <View style={{ alignItems: "center", marginVertical: 16 }}>
        <Text style={{ fontSize: 54 }}>{cancelled ? "❌" : steps[Math.max(idx, 0)].icon}</Text>
        <Text style={{ fontSize: 22, fontFamily: F.bold, color: cancelled ? colors.danger : colors.text, marginTop: 8 }}>
          {cancelled ? "تم إلغاء الطلب" : steps[Math.max(idx, 0)].label}
        </Text>
        {cancelled && data.cancel_reason ? <Muted style={{ marginTop: 4 }}>السبب: {data.cancel_reason}</Muted> : null}
        {data.restaurant && <Muted style={{ marginTop: 4 }}>من {data.restaurant}</Muted>}
      </View>

      {arrival && (
        <Card style={{ backgroundColor: colors.primary, borderColor: colors.primary, alignItems: "center" }}>
          <Text style={{ color: colors.primaryLight }}>الوصول المتوقع</Text>
          <Text style={{ color: "#fff", fontSize: 30, fontFamily: F.bold }}>{formatTime(arrival)}</Text>
          <Text style={{ color: colors.primaryLight }}>خلال ~{minutes} دقيقة</Text>
        </Card>
      )}

      {active && data.delivery_code && (
        <Card style={{ borderColor: colors.purple, borderWidth: 2, alignItems: "center" }}>
          <Text style={s.bold}>🔐 رمز التسليم</Text>
          <Text style={{ fontSize: 40, fontFamily: F.bold, letterSpacing: 12, color: colors.purple, marginVertical: 4 }}>{data.delivery_code}</Text>
          <Muted style={{ textAlign: "center" }}>أعطه للسائق بس لما يسلّمك الطلب. لا تشاركه قبل.</Muted>
        </Card>
      )}

      {markers.length > 0 && active && <MiniMap markers={markers} height={260} />}

      {!cancelled && (
        <Card>
          {steps.map((st, i) => {
            const done = i <= idx;
            const t = [data.created_at, data.assigned_at, data.picked_at, data.delivered_at][i];
            return (
              <View key={st.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: done ? orderStatusColor[st.key] : colors.border, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: "#fff", fontFamily: F.bold }}>{done ? "✓" : i + 1}</Text>
                </View>
                <Text style={[s.text, { flex: 1, fontWeight: i === idx ? "800" : "400", color: done ? colors.text : colors.muted }]}>{st.label}</Text>
                {done && t ? <Muted>{formatTime(ms(t))}</Muted> : null}
              </View>
            );
          })}
        </Card>
      )}

      {data.driver && active && (
        <Card>
          <Text style={s.bold}>
            السائق: {data.driver} {data.vehicle ? `· ${data.vehicle}` : ""}
          </Text>
          {data.driver_seen && <Muted style={{ marginTop: 4 }}>آخر تحديث للموقع {timeAgo(ms(data.driver_seen))}</Muted>}
          <Row style={{ marginTop: 10 }}>
            {data.driver_phone ? <Button label="اتصل بالسائق" icon="call" onPress={() => Linking.openURL(`tel:${data.driver_phone}`)} style={{ flex: 1 }} /> : null}
            {data.driver_lat != null && (
              <Button label="الخريطة" icon="map" variant="outline" onPress={() => Linking.openURL(`https://www.google.com/maps?q=${data.driver_lat},${data.driver_lng}`)} style={{ flex: 1 }} />
            )}
          </Row>
        </Card>
      )}

      <Card>
        <Title>تفاصيل الطلب</Title>
        <Text style={s.text}>{data.items}</Text>
        <Muted style={{ marginTop: 4 }}>{data.address.replace(/\s*🔗\s*\S+/g, "")}</Muted>
        <Row style={{ marginTop: 8 }}>
          <Text style={s.muted}>الإجمالي</Text>
          <Text style={[s.bold, { color: colors.primary }]}>{formatMoney(Number(data.total))}</Text>
        </Row>
      </Card>

      {data.support_phone ? (
        <Row style={{ marginBottom: 12 }}>
          <Button label="خدمة العملاء" icon="headset-outline" variant="outline" onPress={() => Linking.openURL(`tel:${data.support_phone}`)} style={{ flex: 1 }} />
          <Button
            label="واتساب"
            icon="logo-whatsapp"
            variant="outline"
            onPress={() => Linking.openURL(whatsappUrl(data.support_phone!, `استفسار عن طلب #${data.number}`))}
            style={{ flex: 1 }}
          />
        </Row>
      ) : null}

      {active && Platform.OS === "web" && !notifyOn && (
        <Button label="🔔 نبّهني بكل تحديث على الطلب" variant="ghost" onPress={enableNotify} />
      )}

      {data.can_rate && <RateForm token={token} onDone={load} />}
      {data.rating && (
        <Card>
          <Text style={s.bold}>شكراً لتقييمك 💚</Text>
          <Row style={{ marginTop: 6 }}>
            <Text style={s.text}>السائق</Text>
            <Stars value={data.rating.driver} size={18} />
          </Row>
          <Row>
            <Text style={s.text}>الخدمة</Text>
            <Stars value={data.rating.service} size={18} />
          </Row>
        </Card>
      )}

      <ComplaintForm token={token} onDone={load} />

      {data.complaints.length > 0 && (
        <Card>
          <Title>شكاواك</Title>
          {data.complaints.map((c, i) => (
            <View key={i} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
              <Row>
                <Text style={s.bold}>{complaintCategory[c.category] ?? c.category}</Text>
                <Text style={{ color: c.status === "resolved" ? colors.success : colors.warning, fontFamily: F.bold }}>
                  {c.status === "resolved" ? "تم الحل" : c.status === "in_progress" ? "قيد المتابعة" : "استلمناها"}
                </Text>
              </Row>
              <Muted>{c.message}</Muted>
              {c.resolution ? <Text style={[s.text, { color: colors.success, marginTop: 2 }]}>↩ {c.resolution}</Text> : null}
              <Muted>{formatDate(ms(c.created_at))}</Muted>
            </View>
          ))}
        </Card>
      )}

      {data.history.length > 1 && (
        <Card>
          <Title>طلباتك السابقة</Title>
          {data.history.map((h) => (
            <Pressable
              key={h.token}
              disabled={h.token === token}
              onPress={() => Platform.OS === "web" && (window.location.search = `?track=${h.token}`)}
              style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: colors.border, opacity: h.token === token ? 0.5 : 1 }}
            >
              <Row>
                <Text style={s.text}>
                  #{h.number} · {h.restaurant ?? ""}
                </Text>
                <Text style={{ color: orderStatusColor[h.status], fontFamily: F.bold }}>{orderStatusLabel[h.status]}</Text>
              </Row>
              <Muted>
                {formatDate(ms(h.created_at))} · {formatMoney(Number(h.total))}
              </Muted>
            </Pressable>
          ))}
        </Card>
      )}

      <Muted style={{ textAlign: "center", marginTop: 12 }}>الصفحة تتحدث تلقائياً · {data.company} عبر واصل</Muted>
    </ScrollView>
  );
}

function RateForm({ token, onDone }: { token: string; onDone: () => void }) {
  const [driver, setDriver] = useState(0);
  const [service, setService] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    if (!driver || !service) return setErr("اختر عدد النجوم للسائق والخدمة.");
    setBusy(true);
    const { error } = await supabase.rpc("rate_order", { p_token: token, p_driver: driver, p_service: service, p_comment: comment });
    setBusy(false);
    if (error) setErr("ما قدرنا نحفظ التقييم.");
    else onDone();
  };
  return (
    <Card style={{ borderColor: "#F59E0B" }}>
      <Title>قيّم تجربتك ⭐</Title>
      <Row>
        <Text style={s.text}>السائق</Text>
        <Stars value={driver} onChange={setDriver} size={30} />
      </Row>
      <Row style={{ marginTop: 8 }}>
        <Text style={s.text}>الخدمة</Text>
        <Stars value={service} onChange={setService} size={30} />
      </Row>
      <TextInput value={comment} onChangeText={setComment} placeholder="ملاحظاتك (اختياري)" placeholderTextColor={colors.placeholder} style={[s.input, { marginTop: 12 }]} />
      {err ? <Text style={{ color: colors.danger, marginTop: 6, textAlign: "left" }}>{err}</Text> : null}
      <Button label={busy ? "..." : "إرسال التقييم"} onPress={submit} disabled={busy} style={{ marginTop: 10 }} />
    </Card>
  );
}

function ComplaintForm({ token, onDone }: { token: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState("late");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  if (!open)
    return (
      <Button
        label={result || "عندك مشكلة؟ ارفع شكوى"}
        variant="ghost"
        icon="megaphone-outline"
        onPress={() => {
          setResult("");
          setOpen(true);
        }}
      />
    );
  const submit = async () => {
    if (!msg.trim()) return;
    setBusy(true);
    const { error } = await supabase.rpc("submit_complaint", { p_token: token, p_category: cat, p_message: msg.trim() });
    setBusy(false);
    if (error) return setResult(error.message.includes("too many") ? "وصلنا عدد كافي من الشكاوى على هذا الطلب." : "ما قدرنا نرسل الشكوى.");
    setMsg("");
    setOpen(false);
    setResult("✅ وصلت شكواك، بنتواصل معك");
    onDone();
  };
  return (
    <Card>
      <Title>رفع شكوى</Title>
      <Segmented options={Object.entries(complaintCategory).map(([value, label]) => ({ value, label }))} value={cat} onChange={setCat} />
      <TextInput
        value={msg}
        onChangeText={setMsg}
        multiline
        placeholder="اكتب المشكلة..."
        placeholderTextColor={colors.placeholder}
        style={[s.input, { marginTop: 10, minHeight: 80, textAlignVertical: "top" }]}
      />
      {result ? <Text style={{ color: colors.danger, marginTop: 6, textAlign: "left" }}>{result}</Text> : null}
      <Row style={{ marginTop: 10 }}>
        <Button label="رجوع" variant="ghost" onPress={() => setOpen(false)} style={{ flex: 1 }} />
        <Button label={busy ? "..." : "إرسال"} onPress={submit} disabled={busy} style={{ flex: 1 }} />
      </Row>
    </Card>
  );
}
