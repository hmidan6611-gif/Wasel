import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { memo } from "react";
import { Text, View } from "react-native";
import { getLang, t } from "../i18n";
import { addressLine } from "./AddressView";
import { useStore } from "../store";
import { colors, formatMoney, orderStatusColor, orderStatusLabel, timeAgo } from "../theme";
import type { Order } from "../types";
import { formatDuration, isLate, minutesSince } from "../utils";
import { Badge, Card, Row, s } from "./ui";

export const OrderCard = memo(function OrderCard({ order }: { order: Order }) {
  const { customers, restaurants, drivers, company } = useStore();
  const customer = customers.find((c) => c.id === order.customerId);
  const restaurant = restaurants.find((r) => r.id === order.restaurantId);
  const driver = drivers.find((d) => d.id === order.driverId);
  const late = isLate(order, company.slaMinutes);

  return (
    <Card onPress={() => router.push(`/order/${order.id}`)} style={late ? { borderColor: colors.danger, borderWidth: 1.5 } : undefined}>
      <Row>
        <Text style={s.bold}>{t("order_n", { n: order.number })}</Text>
        <Row>
          {order.status === "assigned" && !order.acceptedAt && <Badge label={t("waiting_accept")} color={colors.purple} />}
          {late && <Badge label={t("late_x", { x: formatDuration(minutesSince(order.createdAt)) })} color={colors.danger} />}
          <Badge label={orderStatusLabel[order.status]} color={orderStatusColor[order.status]} />
        </Row>
      </Row>
      <View style={{ marginTop: 8, gap: 4 }}>
        <Line icon="restaurant-outline" text={restaurant?.name ?? t("deleted_restaurant")} />
        <Line icon="person-outline" text={customer ? `${customer.name} · ${addressLine(order.address, getLang())}` : addressLine(order.address, getLang()) || t("deleted_customer")} />
        <Line icon="bicycle-outline" text={driver ? driver.name : t("no_driver")} muted={!driver} />
      </View>
      <Row style={{ marginTop: 10 }}>
        <Text style={[s.bold, { color: colors.primary }]}>
          {formatMoney(order.amount + order.deliveryFee)} <Text style={[s.muted, { fontWeight: "600" }]}>{order.paymentMethod === "cash" ? t("cash_short") : t("paid_short")}</Text>
        </Text>
        <Text style={s.muted}>{timeAgo(order.createdAt)}</Text>
      </Row>
    </Card>
  );
});

function Line({ icon, text, muted }: { icon: keyof typeof Ionicons.glyphMap; text: string; muted?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons name={icon} size={15} color={colors.muted} />
      <Text style={[muted ? s.muted : s.text, { flex: 1 }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}
