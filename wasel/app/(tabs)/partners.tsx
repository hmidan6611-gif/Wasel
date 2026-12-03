import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Card, Empty, Fab, Loading, Row, s, Segmented } from "../../src/components/ui";
import { confirm } from "../../src/confirm";
import { useStore } from "../../src/store";
import { colors } from "../../src/theme";

type Tab = "customers" | "restaurants";

export default function Partners() {
  const { ready, customers, restaurants, orders, removeCustomer, removeRestaurant } = useStore();
  const [tab, setTab] = useState<Tab>("customers");
  if (!ready) return <Loading />;

  const confirmDelete = (name: string, onYes: () => void) => confirm("حذف", `تبي تحذف "${name}"؟`, onYes, "حذف");

  const list = tab === "customers" ? customers : restaurants;

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.content}>
        <Segmented
          options={[
            { value: "customers", label: `العملاء (${customers.length})` },
            { value: "restaurants", label: `المطاعم (${restaurants.length})` },
          ]}
          value={tab}
          onChange={setTab}
        />
        <View style={{ height: 12 }} />
        {list.length === 0 && <Empty text={tab === "customers" ? "ما فيه عملاء" : "ما فيه مطاعم"} icon="people-outline" />}
        {list.map((p) => {
          const count = orders.filter((o) => (tab === "customers" ? o.customerId : o.restaurantId) === p.id).length;
          return (
            <Card key={p.id}>
              <Row>
                <Text style={s.bold}>{p.name}</Text>
                <Text style={s.muted}>{count} طلب</Text>
              </Row>
              <Text style={[s.muted, { marginTop: 4 }]}>{p.address}</Text>
              <Row style={{ marginTop: 10, justifyContent: "flex-start", gap: 18 }}>
                <Pressable onPress={() => Linking.openURL(`tel:${p.phone}`)} style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
                  <Ionicons name="call-outline" size={16} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontWeight: "600" }}>{p.phone}</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    confirmDelete(p.name, () => (tab === "customers" ? removeCustomer(p.id) : removeRestaurant(p.id)))
                  }
                  style={{ flexDirection: "row", gap: 4, alignItems: "center" }}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  <Text style={{ color: colors.danger, fontWeight: "600" }}>حذف</Text>
                </Pressable>
              </Row>
            </Card>
          );
        })}
      </ScrollView>
      <Fab onPress={() => router.push({ pathname: "/partner/new", params: { type: tab === "customers" ? "customer" : "restaurant" } })} />
    </View>
  );
}
