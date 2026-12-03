import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { Linking, Pressable, ScrollView, Share, Text, View } from "react-native";
import { Badge, Button, Card, Divider, Empty, IconButton, Muted, Row, s, Title } from "../../src/components/ui";
import { confirm, notify } from "../../src/confirm";
import { useStore } from "../../src/store";
import { colors, driverStatusColor, driverStatusLabel, formatDate, formatMoney, orderStatusColor, orderStatusLabel } from "../../src/theme";
import type { OrderStatus } from "../../src/types";
import { etaMinutes, formatDuration, formatKm, isLate, minutesSince, rankDrivers, trackingLink, whatsappUrl } from "../../src/utils";

const steps: OrderStatus[] = ["new", "assigned", "picked", "delivered"];
const nextAction: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  assigned: { to: "picked", label: "تم الاستلام من المطعم" },
  picked: { to: "delivered", label: "تم التسليم للعميل" },
};

export default function OrderDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, customers, restaurants, drivers, setOrderStatus, assignDriver, unassignDriver } = useStore();
  const order = orders.find((o) => o.id === id);
  const restaurant = restaurants.find((r) => r.id === order?.restaurantId);
  const ranked = useMemo(
    () => (order ? rankDrivers(drivers, orders, restaurant, order.driverId) : []),
    [drivers, orders, restaurant, order]
  );

  if (!order) return <Empty text="الطلب غير موجود" />;

  const customer = customers.find((c) => c.id === order.customerId);
  const driver = drivers.find((d) => d.id === order.driverId);
  const closed = order.status === "delivered" || order.status === "cancelled";
  const action = nextAction[order.status];
  const stepIndex = steps.indexOf(order.status);
  const late = isLate(order);
  const link = trackingLink(order.trackingToken);
  const best = ranked[0];

  const statusMessage = () =>
    `مرحباً ${customer?.name ?? ""} 👋\nطلبك رقم #${order.number} من ${restaurant?.name ?? "المطعم"}\nالحالة: ${orderStatusLabel[order.status]}${
      link ? `\nتابع طلبك من هنا: ${link}` : ""
    }\n— واصل للتوصيل`;

  const receipt = () =>
    [
      `🧾 طلب #${order.number}`,
      `المطعم: ${restaurant?.name ?? "-"}`,
      `العميل: ${customer?.name ?? "-"} ${customer?.phone ?? ""}`,
      `العنوان: ${order.address}`,
      `المحتوى: ${order.items}`,
      order.notes ? `ملاحظات: ${order.notes}` : "",
      `قيمة الطلب: ${formatMoney(order.amount)}`,
      `التوصيل: ${formatMoney(order.deliveryFee)}`,
      `الإجمالي: ${formatMoney(order.amount + order.deliveryFee)}`,
      driver ? `السائق: ${driver.name}` : "",
    ]
      .filter(Boolean)
      .join("\n");

  const sendToCustomer = () => {
    const message = statusMessage();
    if (customer?.phone) Linking.openURL(whatsappUrl(customer.phone, message)).catch(() => Share.share({ message }));
    else Share.share({ message });
  };

  const copyLink = async () => {
    if (!link) return notify("رابط التتبع", "حط رابط نسخة الويب في EXPO_PUBLIC_TRACK_BASE_URL عشان يشتغل رابط التتبع (شوف README).");
    await Clipboard.setStringAsync(link);
    notify("تم النسخ", "رابط التتبع صار في الحافظة.");
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen
        options={{
          title: `طلب #${order.number}`,
          headerRight: () =>
            !closed ? (
              <Pressable onPress={() => router.push({ pathname: "/order/edit", params: { id: order.id } })} style={{ paddingHorizontal: 12 }}>
                <Ionicons name="create-outline" size={22} color="#fff" />
              </Pressable>
            ) : null,
        }}
      />

      <Card style={late ? { borderColor: colors.danger } : undefined}>
        <Row>
          <Text style={s.bold}>الحالة</Text>
          <Row>
            {late && <Badge label={`متأخر ${formatDuration(minutesSince(order.createdAt))}`} color={colors.danger} />}
            <Badge label={orderStatusLabel[order.status]} color={orderStatusColor[order.status]} />
          </Row>
        </Row>
        {order.status !== "cancelled" && (
          <View style={{ flexDirection: "row", marginTop: 14, gap: 4 }}>
            {steps.map((st, i) => (
              <View key={st} style={{ flex: 1, alignItems: "center" }}>
                <View style={{ height: 6, alignSelf: "stretch", borderRadius: 3, backgroundColor: i <= stepIndex ? colors.primary : colors.border }} />
                <Text style={{ fontSize: 10, color: i <= stepIndex ? colors.primary : colors.muted, marginTop: 4 }}>{orderStatusLabel[st]}</Text>
              </View>
            ))}
          </View>
        )}
        <Muted style={{ marginTop: 10 }}>أُنشئ {formatDate(order.createdAt)}</Muted>
        {order.deliveredAt && (
          <Muted>
            سُلّم {formatDate(order.deliveredAt)} · خلال {formatDuration(Math.round((order.deliveredAt - order.createdAt) / 60000))}
          </Muted>
        )}
        {!closed && <Muted>مضى {formatDuration(minutesSince(order.createdAt))} على الطلب</Muted>}
      </Card>

      {action && <Button label={action.label} icon="arrow-back-circle-outline" onPress={() => setOrderStatus(order.id, action.to)} style={{ marginBottom: 12 }} />}

      <Card>
        <Title>تفاصيل الطلب</Title>
        <Text style={s.text}>{order.items}</Text>
        {order.notes && <Muted style={{ marginTop: 6 }}>ملاحظات: {order.notes}</Muted>}
        <Divider />
        <Row>
          <Text style={s.muted}>قيمة الطلب</Text>
          <Text style={s.text}>{formatMoney(order.amount)}</Text>
        </Row>
        <Row style={{ marginTop: 4 }}>
          <Text style={s.muted}>رسوم التوصيل</Text>
          <Text style={s.text}>{formatMoney(order.deliveryFee)}</Text>
        </Row>
        <Row style={{ marginTop: 6 }}>
          <Text style={s.bold}>الإجمالي</Text>
          <Text style={[s.bold, { color: colors.primary }]}>{formatMoney(order.amount + order.deliveryFee)}</Text>
        </Row>
      </Card>

      <Contact
        icon="restaurant-outline"
        title="المطعم"
        name={restaurant?.name}
        sub={restaurant?.address}
        phone={restaurant?.phone}
        mapUrl={restaurant ? `https://www.google.com/maps/dir/?api=1&destination=${restaurant.lat},${restaurant.lng}` : undefined}
      />
      <Contact
        icon="person-outline"
        title="العميل"
        name={customer?.name}
        sub={order.address}
        phone={customer?.phone}
        whatsapp
        mapUrl={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address)}`}
        onPress={customer ? () => router.push({ pathname: "/partner/[id]", params: { id: customer.id, type: "customer" } }) : undefined}
      />

      <Card>
        <Title>السائق</Title>
        {driver ? (
          <Row>
            <Pressable onPress={() => router.push(`/driver/${driver.id}`)} style={{ flex: 1 }}>
              <Text style={s.bold}>{driver.name}</Text>
              <Muted>{driver.vehicle}</Muted>
            </Pressable>
            <Row>
              <Badge label={driverStatusLabel[driver.status]} color={driverStatusColor[driver.status]} />
              <IconButton icon="logo-whatsapp" color="#16A34A" bg="#DCFCE7" onPress={() => Linking.openURL(whatsappUrl(driver.phone, receipt()))} label="واتساب السائق" />
              <IconButton icon="call" onPress={() => Linking.openURL(`tel:${driver.phone}`)} label="اتصال" />
            </Row>
          </Row>
        ) : (
          <Muted>ما تم تعيين سائق.</Muted>
        )}
        {!closed && (
          <>
            {!driver && best && (
              <Button
                label={`تعيين الأنسب: ${best.driver.name}${best.km != null ? ` (${formatKm(best.km)})` : ""}`}
                icon="flash-outline"
                onPress={() => assignDriver(order.id, best.driver.id)}
                style={{ marginTop: 12 }}
              />
            )}
            <Text style={[s.muted, { marginTop: 12, marginBottom: 6 }]}>{driver ? "تغيير السائق:" : "أو اختر سائق:"}</Text>
            {ranked.length === 0 && <Muted>ما فيه سائقين متصلين.</Muted>}
            {ranked.map((r) => (
              <Pressable
                key={r.driver.id}
                onPress={() => assignDriver(order.id, r.driver.id)}
                style={({ pressed }) => [
                  { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.text}>{r.driver.name}</Text>
                  <Muted>
                    {r.km != null ? `${formatKm(r.km)} · ~${etaMinutes(r.km)} د للمطعم` : "الموقع غير معروف"}
                    {r.activeCount ? ` · معه ${r.activeCount} طلب` : ""}
                  </Muted>
                </View>
                <Badge label={driverStatusLabel[r.driver.status]} color={driverStatusColor[r.driver.status]} />
              </Pressable>
            ))}
            {driver && order.status === "assigned" && (
              <Button
                label="إلغاء تعيين السائق"
                variant="ghost"
                icon="person-remove-outline"
                onPress={() => confirm("إلغاء التعيين", `تشيل ${driver.name} من الطلب؟ الطلب بيرجع "جديد".`, () => unassignDriver(order.id), "نعم")}
              />
            )}
          </>
        )}
      </Card>

      <Button label="إرسال حالة الطلب للعميل" variant="outline" icon="logo-whatsapp" onPress={sendToCustomer} style={{ marginBottom: 10 }} />
      <Row style={{ marginBottom: 10 }}>
        <Button label="نسخ رابط التتبع" variant="outline" icon="link-outline" onPress={copyLink} style={{ flex: 1 }} />
        <Button label="مشاركة الفاتورة" variant="outline" icon="document-text-outline" onPress={() => Share.share({ message: receipt() })} style={{ flex: 1 }} />
      </Row>
      <Button
        label="إعادة نفس الطلب"
        variant="outline"
        icon="repeat-outline"
        onPress={() => router.push({ pathname: "/order/new", params: { from: order.id } })}
        style={{ marginBottom: 12 }}
      />

      {!closed && (
        <Button
          label="إلغاء الطلب"
          variant="danger"
          icon="close-circle-outline"
          onPress={() => confirm("إلغاء الطلب", `تبي تلغي طلب #${order.number}؟`, () => setOrderStatus(order.id, "cancelled"), "إلغاء الطلب")}
        />
      )}
      {order.status === "cancelled" && (
        <Button label="إرجاع الطلب (إلغاء الإلغاء)" variant="ghost" icon="arrow-undo-outline" onPress={() => setOrderStatus(order.id, order.driverId ? "assigned" : "new")} />
      )}
    </ScrollView>
  );
}

function Contact({
  icon,
  title,
  name,
  sub,
  phone,
  whatsapp,
  mapUrl,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  name?: string;
  sub?: string;
  phone?: string;
  whatsapp?: boolean;
  mapUrl?: string;
  onPress?: () => void;
}) {
  return (
    <Card onPress={onPress}>
      <Row>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center", flex: 1 }}>
          <Ionicons name={icon} size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Muted>{title}</Muted>
            <Text style={s.bold}>{name ?? "محذوف"}</Text>
            {sub && <Muted>{sub}</Muted>}
          </View>
        </View>
        <Row>
          {mapUrl && <IconButton icon="navigate" onPress={() => Linking.openURL(mapUrl)} label="الخريطة" />}
          {phone && whatsapp && (
            <IconButton icon="logo-whatsapp" color="#16A34A" bg="#DCFCE7" onPress={() => Linking.openURL(whatsappUrl(phone))} label="واتساب" />
          )}
          {phone && <IconButton icon="call" onPress={() => Linking.openURL(`tel:${phone}`)} label="اتصال" />}
        </Row>
      </Row>
    </Card>
  );
}
