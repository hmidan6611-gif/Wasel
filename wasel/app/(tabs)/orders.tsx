import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { OrderCard } from "../../src/components/OrderCard";
import { Empty, Fab, Loading, s, Segmented } from "../../src/components/ui";
import { Field } from "../../src/components/ui";
import { useStore } from "../../src/store";
import type { OrderStatus } from "../../src/types";

type Filter = "all" | "active" | OrderStatus;

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "الكل" },
  { value: "active", label: "النشطة" },
  { value: "new", label: "جديد" },
  { value: "assigned", label: "تم التعيين" },
  { value: "picked", label: "قيد التوصيل" },
  { value: "delivered", label: "تم التسليم" },
  { value: "cancelled", label: "ملغي" },
];

export default function Orders() {
  const { ready, orders, customers, restaurants } = useStore();
  const [filter, setFilter] = useState<Filter>("active");
  const [q, setQ] = useState("");

  const list = useMemo(() => {
    const query = q.trim();
    return [...orders]
      .filter((o) =>
        filter === "all" ? true : filter === "active" ? ["new", "assigned", "picked"].includes(o.status) : o.status === filter
      )
      .filter((o) => {
        if (!query) return true;
        const c = customers.find((x) => x.id === o.customerId);
        const r = restaurants.find((x) => x.id === o.restaurantId);
        return (
          String(o.number).includes(query) ||
          c?.name.includes(query) ||
          c?.phone.includes(query) ||
          r?.name.includes(query)
        );
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [orders, filter, q, customers, restaurants]);

  if (!ready) return <Loading />;

  return (
    <View style={s.screen}>
      <FlatList
        data={list}
        keyExtractor={(o) => o.id}
        contentContainerStyle={s.content}
        ListHeaderComponent={
          <View style={{ marginBottom: 8 }}>
            <Field label="بحث" placeholder="رقم الطلب، اسم العميل، الهاتف أو المطعم" value={q} onChangeText={setQ} />
            <Segmented options={filters} value={filter} onChange={setFilter} />
          </View>
        }
        renderItem={({ item }) => <OrderCard order={item} />}
        ListEmptyComponent={<Empty text="ما فيه طلبات بهذا الفلتر" />}
      />
      <Fab onPress={() => router.push("/order/new")} />
    </View>
  );
}
