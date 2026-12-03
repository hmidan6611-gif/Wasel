import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { useStore } from "../store";
import { colors, formatMoney, orderStatusColor, orderStatusLabel, timeAgo } from "../theme";
import type { Order } from "../types";
import { Badge, Card, Row, s } from "./ui";

export function OrderCard({ order }: { order: Order }) {
  const { customers, restaurants, drivers } = useStore();
  const customer = customers.find((c) => c.id === order.customerId);
  const restaurant = restaurants.find((r) => r.id === order.restaurantId);
  const driver = drivers.find((d) => d.id === order.driverId);

  return (
    <Card onPress={() => router.push(`/order/${order.id}`)}>
      <Row>
        <Text style={s.bold}>طلب #{order.number}</Text>
        <Badge label={orderStatusLabel[order.status]} color={orderStatusColor[order.status]} />
      </Row>
      <View style={{ marginTop: 8, gap: 4 }}>
        <Line icon="restaurant-outline" text={restaurant?.name ?? "مطعم محذوف"} />
        <Line icon="person-outline" text={customer?.name ?? "عميل محذوف"} />
        <Line icon="bicycle-outline" text={driver ? driver.name : "بدون سائق"} muted={!driver} />
      </View>
      <Row style={{ marginTop: 10 }}>
        <Text style={[s.bold, { color: colors.primary }]}>{formatMoney(order.amount + order.deliveryFee)}</Text>
        <Text style={s.muted}>{timeAgo(order.createdAt)}</Text>
      </Row>
    </Card>
  );
}

function Line({ icon, text, muted }: { icon: keyof typeof Ionicons.glyphMap; text: string; muted?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons name={icon} size={15} color={colors.muted} />
      <Text style={muted ? s.muted : s.text}>{text}</Text>
    </View>
  );
}
