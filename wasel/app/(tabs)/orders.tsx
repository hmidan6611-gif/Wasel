import { trDeep, tr } from "../../src/i18n";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Empty, Fab, Field, Loading, Muted, OfflineBanner, s, Segmented } from "../../src/components/ui";
import { isActive, useStore } from "../../src/store";
import { formatMoney, startOfDay } from "../../src/theme";
import type { Order, OrderStatus } from "../../src/types";
import { digitsOnly, isLate } from "../../src/utils";

type Filter = "all" | "active" | "late" | OrderStatus;
type Range = "today" | "7" | "all";

const filterLabels: { value: Filter; label: string }[] = trDeep([
  { value: "active", label: "النشطة" },
  { value: "late", label: "المتأخرة" },
  { value: "new", label: "جديد" },
  { value: "assigned", label: "تم التعيين" },
  { value: "picked", label: "قيد التوصيل" },
  { value: "delivered", label: "تم التسليم" },
  { value: "cancelled", label: "ملغي" },
  { value: "all", label: "الكل" },
]);

const match = (o: Order, f: Filter) => (f === "all" ? true : f === "active" ? isActive(o) : f === "late" ? isLate(o) : o.status === f);

export default function Orders() {
  const { ready, online, orders, customers, restaurants, drivers, reload } = useStore();
  const [filter, setFilter] = useState<Filter>("active");
  const [range, setRange] = useState<Range>("today");
  const [q, setQ] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const inRange = useMemo(() => {
    const from = range === "today" ? startOfDay() : range === "7" ? startOfDay() - 6 * 86400000 : 0;
    // الطلبات النشطة تظهر دائماً حتى لو من يوم قبل
    return orders.filter((o) => o.createdAt >= from || isActive(o));
  }, [orders, range]);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    const qDigits = digitsOnly(query);
    return inRange
      .filter((o) => match(o, filter))
      .filter((o) => {
        if (!query) return true;
        const c = customers.find((x) => x.id === o.customerId);
        const r = restaurants.find((x) => x.id === o.restaurantId);
        const d = drivers.find((x) => x.id === o.driverId);
        return (
          (qDigits && String(o.number).includes(qDigits)) ||
          (qDigits.length >= 3 && c && digitsOnly(c.phone).includes(qDigits)) ||
          c?.name.toLowerCase().includes(query) ||
          r?.name.toLowerCase().includes(query) ||
          d?.name.toLowerCase().includes(query) ||
          o.address.toLowerCase().includes(query) ||
          o.items.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [inRange, filter, q, customers, restaurants, drivers]);

  const total = list.filter((o) => o.status !== "cancelled").reduce((a, o) => a + o.amount + o.deliveryFee, 0);

  if (!ready) return <Loading />;

  return (
    <View style={s.screen}>
      <FlatList
        data={list}
        keyExtractor={(o) => o.id}
        contentContainerStyle={s.content}
        initialNumToRender={12}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }
        ListHeaderComponent={
          <View style={{ marginBottom: 8 }}>
            <OfflineBanner online={online} onRetry={reload} />
            <Field label={tr("بحث")} placeholder={tr("رقم الطلب، العميل، الهاتف، المطعم، السائق أو العنوان")} value={q} onChangeText={setQ} />
            <Segmented
              options={[
                { value: "today", label: tr("اليوم") },
                { value: "7", label: tr("7 أيام") },
                { value: "all", label: tr("كل الطلبات") },
              ]}
              value={range}
              onChange={setRange}
            />
            <Segmented
              options={filterLabels.map((f) => ({ value: f.value, label: `${f.label} (${inRange.filter((o) => match(o, f.value)).length})` }))}
              value={filter}
              onChange={setFilter}
            />
            <Muted style={{ marginTop: 6 }}>
              {list.length}{" "}{tr("طلب ·")}{" "}{formatMoney(total)}
            </Muted>
          </View>
        }
        renderItem={({ item }) => <OrderCard order={item} />}
        ListEmptyComponent={<Empty text={tr("ما فيه طلبات بهذا الفلتر")} />}
      />
      <Fab onPress={() => router.push("/order/new")} />
    </View>
  );
}
