import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Card, Muted, s } from "../components/ui";
import type { MapMarker } from "../leaflet";
import { MiniMap } from "./MiniMap";
import { supabase } from "../supabase";
import { colors, formatTime, orderStatusColor, timeAgo } from "../theme";
import type { OrderStatus } from "../types";

// صفحة تتبع للعميل — تفتح بدون تسجيل دخول عن طريق رابط فيه رمز سري
type Tracking = {
  number: number;
  status: OrderStatus;
  created_at: string;
  delivered_at: string | null;
  restaurant: string | null;
  restaurant_lat: number | null;
  restaurant_lng: number | null;
  driver: string | null;
  driver_lat: number | null;
  driver_lng: number | null;
  driver_seen: string | null;
};

const steps: { key: OrderStatus; label: string; icon: string }[] = [
  { key: "new", label: "استلمنا طلبك", icon: "📝" },
  { key: "assigned", label: "السائق متجه للمطعم", icon: "🛵" },
  { key: "picked", label: "طلبك في الطريق", icon: "🚀" },
  { key: "delivered", label: "تم التسليم", icon: "✅" },
];

export function TrackOrder({ token }: { token: string }) {
  const [data, setData] = useState<Tracking | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  const load = useCallback(async () => {
    const { data: res, error } = await supabase.rpc("track_order", { p_token: token });
    if (error || !res) return setState((st) => (st === "ok" ? st : "missing"));
    setData(res as Tracking);
    setState("ok");
  }, [token]);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // تحديث كل 15 ثانية
    return () => clearInterval(t);
  }, [load]);

  const markers = useMemo<MapMarker[]>(() => {
    if (!data) return [];
    const list: MapMarker[] = [];
    if (data.restaurant && data.restaurant_lat != null && data.restaurant_lng != null)
      list.push({ lat: data.restaurant_lat, lng: data.restaurant_lng, title: data.restaurant, sub: "المطعم", color: colors.primary, emoji: "🍽️" });
    if (data.driver_lat != null && data.driver_lng != null)
      list.push({ lat: data.driver_lat, lng: data.driver_lng, title: data.driver ?? "السائق", sub: "موقع السائق", color: colors.warning, emoji: "🛵" });
    return list;
    // نحدّث الخريطة بس لما يتغير الموقع فعلاً
  }, [data?.driver_lat, data?.driver_lng, data?.restaurant_lat, data?.restaurant_lng]); // eslint-disable-line react-hooks/exhaustive-deps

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

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { maxWidth: 520, width: "100%", alignSelf: "center" }]}>
      <Text style={[s.muted, { textAlign: "center", marginTop: 6 }]}>طلب رقم #{data.number}</Text>

      <View style={{ alignItems: "center", marginVertical: 18 }}>
        <Text style={{ fontSize: 54 }}>{cancelled ? "❌" : steps[Math.max(idx, 0)].icon}</Text>
        <Text style={{ fontSize: 22, fontWeight: "800", color: cancelled ? colors.danger : colors.text, marginTop: 8 }}>
          {cancelled ? "تم إلغاء الطلب" : steps[Math.max(idx, 0)].label}
        </Text>
        {data.restaurant && <Muted style={{ marginTop: 4 }}>من {data.restaurant}</Muted>}
      </View>

      {!cancelled && (
        <Card>
          {steps.map((st, i) => {
            const done = i <= idx;
            return (
              <View key={st.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: done ? orderStatusColor[st.key] : colors.border,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#fff", fontWeight: "800" }}>{done ? "✓" : i + 1}</Text>
                </View>
                <Text style={[s.text, { fontWeight: i === idx ? "800" : "400", color: done ? colors.text : colors.muted }]}>{st.label}</Text>
              </View>
            );
          })}
          <Muted style={{ marginTop: 8 }}>
            وقت الطلب {formatTime(new Date(data.created_at).getTime())}
            {data.delivered_at ? ` · التسليم ${formatTime(new Date(data.delivered_at).getTime())}` : ""}
          </Muted>
        </Card>
      )}

      {data.driver_lat != null && <MiniMap markers={markers} />}

      {data.driver && (
        <Card>
          <Text style={s.bold}>السائق: {data.driver}</Text>
          {data.driver_lat != null && data.driver_lng != null && (
            <>
              <Muted style={{ marginTop: 4 }}>آخر تحديث للموقع {timeAgo(new Date(data.driver_seen ?? data.created_at).getTime())}</Muted>
              <Pressable
                onPress={() => Linking.openURL(`https://www.google.com/maps?q=${data.driver_lat},${data.driver_lng}`)}
                style={{ marginTop: 12, backgroundColor: colors.primary, padding: 12, borderRadius: 12, alignItems: "center" }}
              >
                <Text style={{ color: "#fff", fontWeight: "700" }}>📍 شوف مكان السائق على الخريطة</Text>
              </Pressable>
            </>
          )}
        </Card>
      )}

      <Muted style={{ textAlign: "center", marginTop: 12 }}>الصفحة تتحدث تلقائياً · واصل للتوصيل</Muted>
    </ScrollView>
  );
}
