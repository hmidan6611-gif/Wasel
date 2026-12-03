import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams } from "expo-router";
import Constants from "expo-constants";
import { Linking, Pressable, ScrollView, Share, Text, View } from "react-native";
import { Badge, Button, Card, Empty, Muted, Row, s, Title } from "../../src/components/ui";
import { confirm } from "../../src/confirm";
import { useStore } from "../../src/store";
import { colors, driverStatusColor, driverStatusLabel, formatDate, formatMoney, orderStatusColor, orderStatusLabel } from "../../src/theme";
import type { OrderStatus } from "../../src/types";

const steps: OrderStatus[] = ["new", "assigned", "picked", "delivered"];
const nextAction: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  assigned: { to: "picked", label: "تم الاستلام من المطعم" },
  picked: { to: "delivered", label: "تم التسليم للعميل" },
};

export default function OrderDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, customers, restaurants, drivers, setOrderStatus, assignDriver } = useStore();
  const order = orders.find((o) => o.id === id);
  if (!order) return <Empty text="الطلب غير موجود" />;

  const customer = customers.find((c) => c.id === order.customerId);
  const restaurant = restaurants.find((r) => r.id === order.restaurantId);
  const driver = drivers.find((d) => d.id === order.driverId);
  const closed = order.status === "delivered" || order.status === "cancelled";
  const action = nextAction[order.status];
  const stepIndex = steps.indexOf(order.status);
  const candidates = drivers.filter((d) => d.status !== "offline" && d.id !== order.driverId);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: `طلب #${order.number}` }} />

      <Card>
        <Row>
          <Text style={s.bold}>الحالة</Text>
          <Badge label={orderStatusLabel[order.status]} color={orderStatusColor[order.status]} />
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
        {order.deliveredAt && <Muted>سُلّم {formatDate(order.deliveredAt)}</Muted>}
      </Card>

      {action && <Button label={action.label} icon="arrow-back-circle-outline" onPress={() => setOrderStatus(order.id, action.to)} style={{ marginBottom: 12 }} />}

      <Card>
        <Title>تفاصيل الطلب</Title>
        <Text style={s.text}>{order.items}</Text>
        {order.notes && <Muted style={{ marginTop: 6 }}>ملاحظات: {order.notes}</Muted>}
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 10 }} />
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

      <Contact icon="restaurant-outline" title="المطعم" name={restaurant?.name} sub={restaurant?.address} phone={restaurant?.phone} />
      <Contact icon="person-outline" title="العميل" name={customer?.name} sub={order.address} phone={customer?.phone} />

      <Card>
        <Title>السائق</Title>
        {driver ? (
          <Row>
            <View>
              <Text style={s.bold}>{driver.name}</Text>
              <Muted>{driver.vehicle}</Muted>
            </View>
            <Row>
              <Badge label={driverStatusLabel[driver.status]} color={driverStatusColor[driver.status]} />
              <CallBtn phone={driver.phone} />
            </Row>
          </Row>
        ) : (
          <Muted>ما تم تعيين سائق.</Muted>
        )}
        {!closed && (
          <>
            <Text style={[s.muted, { marginTop: 12, marginBottom: 6 }]}>{driver ? "تغيير السائق:" : "اختر سائق:"}</Text>
            {candidates.length === 0 && <Muted>ما فيه سائقين متصلين.</Muted>}
            {candidates.map((d) => (
              <Pressable
                key={d.id}
                onPress={() => assignDriver(order.id, d.id)}
                style={({ pressed }) => [
                  { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Text style={s.text}>{d.name}</Text>
                <Badge label={driverStatusLabel[d.status]} color={driverStatusColor[d.status]} />
              </Pressable>
            ))}
          </>
        )}
      </Card>

      <Button
        label="إرسال حالة الطلب للعميل"
        variant="outline"
        icon="share-social-outline"
        onPress={() => {
          const base = (Constants.expoConfig?.extra?.trackBaseUrl as string | undefined) ?? "";
          const link = base && order.trackingToken ? `\nتابع طلبك من هنا: ${base.replace(/\/$/, "")}/?track=${order.trackingToken}` : "";
          const message = `مرحباً ${customer?.name ?? ""} 👋\nطلبك رقم #${order.number} من ${restaurant?.name ?? "المطعم"}\nالحالة: ${orderStatusLabel[order.status]}${link}\n— واصل للتوصيل`;
          if (customer?.phone) {
            const phone = customer.phone.replace(/\D/g, "");
            const intl = phone.length === 8 ? `965${phone}` : phone; // أرقام الكويت 8 خانات
            Linking.openURL(`https://wa.me/${intl}?text=${encodeURIComponent(message)}`).catch(() => Share.share({ message }));
          } else {
            Share.share({ message });
          }
        }}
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
    </ScrollView>
  );
}

function CallBtn({ phone }: { phone?: string }) {
  if (!phone) return null;
  return (
    <Pressable onPress={() => Linking.openURL(`tel:${phone}`)} style={{ backgroundColor: colors.primaryLight, padding: 8, borderRadius: 20 }}>
      <Ionicons name="call" size={18} color={colors.primary} />
    </Pressable>
  );
}

function Contact({ icon, title, name, sub, phone }: { icon: keyof typeof Ionicons.glyphMap; title: string; name?: string; sub?: string; phone?: string }) {
  return (
    <Card>
      <Row>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center", flex: 1 }}>
          <Ionicons name={icon} size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Muted>{title}</Muted>
            <Text style={s.bold}>{name ?? "محذوف"}</Text>
            {sub && <Muted>{sub}</Muted>}
          </View>
        </View>
        <CallBtn phone={phone} />
      </Row>
    </Card>
  );
}
