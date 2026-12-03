import { tr } from "../i18n";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { router } from "expo-router";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { colors, driverStatusColor, driverStatusLabel, F } from "../theme";
import type { Driver, Restaurant } from "../types";

// خريطة السائقين (أندرويد و iOS). نسخة الويب في DriversMap.web.tsx
// خرائط Google على أندرويد تحتاج مفتاح API. في Expo Go المفتاح موجود مسبقاً، وفي APK بدون مفتاح نعرض بديل بدل ما يقفّل التطبيق
const mapsAvailable =
  Platform.OS !== "android" ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
  !!Constants.expoConfig?.extra?.hasMapsKey;

export function DriversMap({ drivers, restaurants, height = 280 }: { drivers: Driver[]; restaurants: Restaurant[]; height?: number }) {
  if (!mapsAvailable) {
    const online = drivers.filter((d) => d.status !== "offline");
    return (
      <View style={{ minHeight: 120, borderRadius: 14, backgroundColor: colors.primaryLight, padding: 14, gap: 6 }}>
        <Text style={{ fontFamily: F.bold, color: colors.primaryDark, textAlign: "left" }}>{tr("🗺️ مواقع السائقين (")}{online.length}{" "}{tr("متصل)")}</Text>
        {online.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => Linking.openURL(`https://www.google.com/maps?q=${d.lat},${d.lng}`)}
            style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}
          >
            <Text style={{ color: colors.text }}>{d.name} · {driverStatusLabel[d.status]}</Text>
            <Text style={{ color: colors.primary, fontFamily: F.semibold }}>{tr("📍 الخريطة")}</Text>
          </Pressable>
        ))}
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: "left" }}>{tr("لعرض الخريطة داخل التطبيق: أضف مفتاح Google Maps (شوف README).")}</Text>
      </View>
    );
  }
  return (
    <MapView
      style={{ height, borderRadius: 14 }}
      initialRegion={{ latitude: 29.35, longitude: 48.01, latitudeDelta: 0.14, longitudeDelta: 0.14 }}
    >
      {restaurants.map((r) => (
        <Marker key={r.id} coordinate={{ latitude: r.lat, longitude: r.lng }} title={r.name} description={tr("مطعم")} pinColor="#0F6B6E" />
      ))}
      {drivers
        .filter((d) => d.status !== "offline")
        .map((d) => (
          <Marker
            key={d.id}
            coordinate={{ latitude: d.lat, longitude: d.lng }}
            title={d.name}
            description={`${driverStatusLabel[d.status]} — ${tr(d.vehicle)}`}
            pinColor={driverStatusColor[d.status]}
            onCalloutPress={() => router.push(`/driver/${d.id}`)}
          />
        ))}
    </MapView>
  );
}
