import { Text, View } from "react-native";
import { colors } from "../theme";
import type { Driver, Restaurant } from "../types";

// على الويب ما تشتغل react-native-maps، نعرض بديل بسيط
export function DriversMap({ drivers, height = 280 }: { drivers: Driver[]; restaurants: Restaurant[]; height?: number }) {
  const online = drivers.filter((d) => d.status !== "offline").length;
  return (
    <View
      style={{
        height,
        borderRadius: 14,
        backgroundColor: colors.primaryLight,
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <Text style={{ fontSize: 40 }}>🗺️</Text>
      <Text style={{ fontWeight: "700", color: colors.primaryDark, marginTop: 8 }}>الخريطة متاحة على تطبيق الجوال</Text>
      <Text style={{ color: colors.muted, marginTop: 4 }}>{online} سائق متصل الآن</Text>
    </View>
  );
}
