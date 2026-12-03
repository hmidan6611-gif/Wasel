import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Badge, Button, Card, Muted, Row, s, Segmented, Title } from "../../src/components/ui";
import { notify } from "../../src/confirm";
import { setupNotifications } from "../../src/notifications";
import { useStore } from "../../src/store";
import { colors, timeAgo } from "../../src/theme";

// وضع السائق: السائق يفتح هذه الشاشة على جواله، يختار اسمه، ويشارك موقعه
export default function Tracking() {
  const params = useLocalSearchParams<{ driverId?: string }>();
  const { drivers, orders, restaurants, customers, updateDriverLocation, setDriverStatus, setOrderStatus, myDriverId, setMyDriverId } = useStore();
  const [driverId, setDriverId] = useState(params.driverId ?? myDriverId ?? drivers[0]?.id ?? "");

  // اربط هذا الجهاز بالسائق المختار عشان توصله تنبيهات طلباته
  useEffect(() => {
    if (!params.driverId && myDriverId) setDriverId(myDriverId);
  }, [myDriverId]);

  const chooseDriver = (id: string) => {
    setDriverId(id);
    setMyDriverId(id);
    setupNotifications();
  };
  const [sharing, setSharing] = useState(false);
  const sub = useRef<Location.LocationSubscription | null>(null);

  const driver = drivers.find((d) => d.id === driverId);
  const myOrders = orders.filter((o) => o.driverId === driverId && (o.status === "assigned" || o.status === "picked"));

  const stop = () => {
    sub.current?.remove();
    sub.current = null;
    setSharing(false);
  };

  useEffect(() => stop, []);

  const start = async () => {
    if (!driver) return;
    chooseDriver(driver.id);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return notify("الموقع", "لازم تسمح للتطبيق باستخدام الموقع عشان يشتغل التتبع.");
    const first = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    updateDriverLocation(driver.id, first.coords.latitude, first.coords.longitude);
    sub.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 20 },
      (pos) => updateDriverLocation(driver.id, pos.coords.latitude, pos.coords.longitude)
    );
    setSharing(true);
  };

  if (drivers.length === 0)
    return (
      <View style={[s.screen, s.content]}>
        <Muted>ما فيه سائقين. أضف سائق أول.</Muted>
        <Button label="إضافة سائق" onPress={() => router.replace("/driver/new")} style={{ marginTop: 12 }} />
      </View>
    );

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Title>أنا السائق:</Title>
      <Segmented
        options={drivers.map((d) => ({ value: d.id, label: d.name }))}
        value={driverId}
        onChange={(v) => {
          stop();
          chooseDriver(v);
        }}
      />

      {driver && (
        <Card style={{ marginTop: 14, alignItems: "center", paddingVertical: 24 }}>
          <Text style={{ fontSize: 46 }}>{sharing ? "📡" : "📍"}</Text>
          <Text style={[s.bold, { marginTop: 8 }]}>{sharing ? "موقعك يُشارَك الآن" : "مشاركة الموقع متوقفة"}</Text>
          <Muted style={{ marginTop: 4 }}>آخر تحديث {timeAgo(driver.lastSeen)}</Muted>
          <View style={{ marginTop: 10 }}>
            <Badge label={sharing ? "متصل" : "غير مشارك"} color={sharing ? colors.success : colors.muted} />
          </View>
          <Button
            label={sharing ? "إيقاف المشاركة" : "ابدأ مشاركة موقعي"}
            variant={sharing ? "danger" : "primary"}
            icon={sharing ? "stop-circle-outline" : "navigate"}
            onPress={sharing ? stop : start}
            style={{ marginTop: 16, alignSelf: "stretch" }}
          />
          {sharing && (
            <Button
              label="إنهاء الدوام"
              variant="ghost"
              onPress={() => {
                stop();
                setDriverStatus(driver.id, "offline");
              }}
            />
          )}
        </Card>
      )}

      <Card style={{ backgroundColor: colors.primaryLight, borderColor: colors.primaryLight }}>
        <Text style={s.bold}>{myDriverId === driverId ? "🔔 التنبيهات مفعّلة لهذا السائق" : "🔕 اختر اسمك عشان توصلك التنبيهات"}</Text>
        <Muted style={{ marginTop: 4 }}>بيوصلك تنبيه أول ما المدير يعيّن لك طلب جديد، والتطبيق مفتوح أو بالخلفية.</Muted>
      </Card>

      <Title>طلباتي ({myOrders.length})</Title>
      {myOrders.length === 0 && <Muted>ما عندك طلبات حالياً.</Muted>}
      {myOrders.map((o) => {
        const r = restaurants.find((x) => x.id === o.restaurantId);
        const c = customers.find((x) => x.id === o.customerId);
        // قبل الاستلام: الملاحة للمطعم. بعد الاستلام: لعنوان العميل
        const navUrl =
          o.status === "assigned" && r
            ? `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.address)}`;
        const callPhone = o.status === "assigned" ? r?.phone : c?.phone;
        return (
          <View key={o.id}>
            <OrderCard order={o} />
            <Row style={{ marginTop: -4, marginBottom: 8 }}>
              <Button
                label={o.status === "assigned" ? "الطريق للمطعم" : "الطريق للعميل"}
                icon="navigate-outline"
                variant="outline"
                onPress={() => Linking.openURL(navUrl)}
                style={{ flex: 1 }}
              />
              {callPhone ? (
                <Button
                  label={o.status === "assigned" ? "اتصل بالمطعم" : "اتصل بالعميل"}
                  icon="call-outline"
                  variant="outline"
                  onPress={() => Linking.openURL(`tel:${callPhone}`)}
                  style={{ flex: 1 }}
                />
              ) : null}
            </Row>
            <Button
              label={o.status === "assigned" ? "استلمت الطلب من المطعم" : "سلّمت الطلب للعميل"}
              icon="checkmark-circle-outline"
              onPress={() => setOrderStatus(o.id, o.status === "assigned" ? "picked" : "delivered")}
              style={{ marginBottom: 16 }}
            />
          </View>
        );
      })}

      <Muted style={{ marginTop: 10 }}>
        ملاحظة: مشاركة الموقع تشتغل والتطبيق مفتوح على هذه الشاشة. المدير يشوف موقعك مباشرة على خريطة السائقين.
      </Muted>
    </ScrollView>
  );
}
