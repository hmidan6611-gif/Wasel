import { tr } from "../../src/i18n";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Linking, ScrollView, Text, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Button, Card, Empty, IconButton, Muted, Row, s, Title } from "../../src/components/ui";
import { confirm } from "../../src/confirm";
import { useStore } from "../../src/store";
import { colors, formatDate, formatMoney } from "../../src/theme";
import { whatsappUrl } from "../../src/utils";

// صفحة العميل أو المطعم: الإحصائيات وسجل الطلبات
export default function PartnerDetails() {
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();
  const isRestaurant = type === "restaurant";
  const { customers, restaurants, orders, removeCustomer, removeRestaurant } = useStore();
  const p = (isRestaurant ? restaurants : customers).find((x) => x.id === id);
  if (!p) return <Empty text={tr("غير موجود")} />;

  const list = orders
    .filter((o) => (isRestaurant ? o.restaurantId : o.customerId) === p.id)
    .sort((a, b) => b.createdAt - a.createdAt);
  const delivered = list.filter((o) => o.status === "delivered");
  const total = delivered.reduce((a, o) => a + o.amount + (isRestaurant ? 0 : o.deliveryFee), 0);
  const avg = delivered.length ? total / delivered.length : 0;
  const last = list[0];

  // أكثر الأصناف طلباً (من نص محتوى الطلب)
  const favorite = (() => {
    const counts = new Map<string, number>();
    list.forEach((o) => counts.set(o.items, (counts.get(o.items) ?? 0) + 1));
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return top && top[1] > 1 ? top[0] : null;
  })();

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: p.name }} />
      <Card>
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={[s.bold, { fontSize: 18 }]}>{p.name}</Text>
            <Muted>{p.phone}</Muted>
            <Muted>{p.address}</Muted>
          </View>
          <Row>
            <IconButton icon="logo-whatsapp" color="#16A34A" bg={colors.successBg} onPress={() => Linking.openURL(whatsappUrl(p.phone))} label={tr("واتساب")} />
            <IconButton icon="call" onPress={() => Linking.openURL(`tel:${p.phone}`)} label={tr("اتصال")} />
          </Row>
        </Row>
      </Card>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <Card style={{ flex: 1 }}>
          <Muted>{tr("الطلبات")}</Muted>
          <Text style={[s.bold, { fontSize: 20 }]}>{list.length}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Muted>{isRestaurant ? tr("المبيعات") : tr("إجمالي المشتريات")}</Muted>
          <Text style={[s.bold, { fontSize: 16 }]}>{formatMoney(total)}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Muted>{tr("متوسط الطلب")}</Muted>
          <Text style={[s.bold, { fontSize: 16 }]}>{formatMoney(avg)}</Text>
        </Card>
      </View>
      {last && <Muted style={{ marginBottom: 6 }}>{tr("آخر طلب:")}{" "}{formatDate(last.createdAt)}</Muted>}
      {favorite && <Muted style={{ marginBottom: 12 }}>{tr("⭐ الطلب المتكرر:")}{" "}{favorite}</Muted>}

      <Row style={{ marginBottom: 14 }}>
        {!isRestaurant && (
          <Button
            label={tr("طلب جديد له")}
            icon="add-circle-outline"
            onPress={() => router.push({ pathname: "/order/new", params: { customerId: p.id } })}
            style={{ flex: 1 }}
          />
        )}
        <Button
          label={tr("تعديل")}
          icon="create-outline"
          variant="outline"
          onPress={() => router.push({ pathname: "/partner/new", params: { id: p.id, type: isRestaurant ? "restaurant" : "customer" } })}
          style={{ flex: 1 }}
        />
      </Row>

      <Title>{tr("سجل الطلبات")}</Title>
      {list.length === 0 ? <Muted>{tr("ما فيه طلبات.")}</Muted> : list.slice(0, 50).map((o) => <OrderCard key={o.id} order={o} />)}

      <View style={{ height: 20 }} />
      <Button
        label={tr("حذف")}
        variant="ghost"
        icon="trash-outline"
        onPress={() =>
          confirm(tr("حذف"), tr("تبي تحذف \"{0}\"؟ الطلبات القديمة تبقى بس بدون اسم.", p.name), async () => {
            await (isRestaurant ? removeRestaurant(p.id) : removeCustomer(p.id));
            router.back();
          }, tr("حذف"))
        }
      />
    </ScrollView>
  );
}
