import { tr } from "../../src/i18n";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Linking, RefreshControl, Text, View } from "react-native";
import { Card, Empty, Fab, Field, IconButton, Loading, Row, s, Segmented } from "../../src/components/ui";
import { useStore } from "../../src/store";
import { colors, timeAgo } from "../../src/theme";
import { digitsOnly, whatsappUrl } from "../../src/utils";

type Tab = "customers" | "restaurants";
type Sort = "orders" | "recent" | "name";

export default function Partners() {
  const { ready, customers, restaurants, orders, reload } = useStore();
  const [tab, setTab] = useState<Tab>("customers");
  const [sort, setSort] = useState<Sort>("orders");
  const [q, setQ] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const stats = useMemo(() => {
    const m = new Map<string, { count: number; last: number }>();
    for (const o of orders) {
      for (const key of [o.customerId, o.restaurantId]) {
        const cur = m.get(key) ?? { count: 0, last: 0 };
        m.set(key, { count: cur.count + 1, last: Math.max(cur.last, o.createdAt) });
      }
    }
    return m;
  }, [orders]);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    const qDigits = digitsOnly(query);
    const src = tab === "customers" ? customers : restaurants;
    return src
      .filter(
        (p) =>
          !query ||
          p.name.toLowerCase().includes(query) ||
          p.address.toLowerCase().includes(query) ||
          (qDigits.length >= 3 && digitsOnly(p.phone).includes(qDigits))
      )
      .sort((a, b) => {
        if (sort === "name") return a.name.localeCompare(b.name, "ar");
        const sa = stats.get(a.id);
        const sb = stats.get(b.id);
        if (sort === "recent") return (sb?.last ?? 0) - (sa?.last ?? 0);
        return (sb?.count ?? 0) - (sa?.count ?? 0);
      });
  }, [tab, customers, restaurants, q, sort, stats]);

  if (!ready) return <Loading />;

  return (
    <View style={s.screen}>
      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        contentContainerStyle={s.content}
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
            <Segmented
              options={[
                { value: "customers", label: tr("العملاء ({0})", customers.length) },
                { value: "restaurants", label: tr("المطاعم ({0})", restaurants.length) },
              ]}
              value={tab}
              onChange={setTab}
            />
            <View style={{ height: 10 }} />
            <Field label={tr("بحث")} placeholder={tr("الاسم، الهاتف أو العنوان")} value={q} onChangeText={setQ} />
            <Segmented
              options={[
                { value: "orders", label: tr("الأكثر طلباً") },
                { value: "recent", label: tr("الأحدث") },
                { value: "name", label: tr("الاسم") },
              ]}
              value={sort}
              onChange={setSort}
            />
          </View>
        }
        ListEmptyComponent={<Empty text={q ? tr("ما فيه نتائج") : tab === "customers" ? tr("ما فيه عملاء") : tr("ما فيه مطاعم")} icon="people-outline" />}
        renderItem={({ item: p }) => {
          const st = stats.get(p.id);
          return (
            <Card onPress={() => router.push({ pathname: "/partner/[id]", params: { id: p.id, type: tab === "customers" ? "customer" : "restaurant" } })}>
              <Row>
                <View style={{ flex: 1 }}>
                  <Text style={s.bold}>{p.name}</Text>
                  <Text style={[s.muted, { marginTop: 2 }]} numberOfLines={1}>
                    {p.address}
                  </Text>
                  <Row style={{ justifyContent: "flex-start", marginTop: 6 }}>
                    <Ionicons name="receipt-outline" size={14} color={colors.muted} />
                    <Text style={s.muted}>
                      {st?.count ?? 0}{" "}{tr("طلب")}{st?.last ? tr(" · آخر طلب {0}", timeAgo(st.last)) : ""}
                    </Text>
                  </Row>
                </View>
                <Row>
                  {tab === "customers" && (
                    <IconButton icon="logo-whatsapp" color="#16A34A" bg={colors.successBg} onPress={() => Linking.openURL(whatsappUrl(p.phone))} label={tr("واتساب")} />
                  )}
                  <IconButton icon="call" onPress={() => Linking.openURL(`tel:${p.phone}`)} label={tr("اتصال")} />
                </Row>
              </Row>
            </Card>
          );
        }}
      />
      <Fab onPress={() => router.push({ pathname: "/partner/new", params: { type: tab === "customers" ? "customer" : "restaurant" } })} />
    </View>
  );
}
