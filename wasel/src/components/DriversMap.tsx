import { router } from "expo-router";
import MapView, { Marker } from "react-native-maps";
import { driverStatusColor, driverStatusLabel } from "../theme";
import type { Driver, Restaurant } from "../types";

// خريطة السائقين (أندرويد و iOS). نسخة الويب في DriversMap.web.tsx
export function DriversMap({ drivers, restaurants, height = 280 }: { drivers: Driver[]; restaurants: Restaurant[]; height?: number }) {
  return (
    <MapView
      style={{ height, borderRadius: 14 }}
      initialRegion={{ latitude: 29.35, longitude: 48.01, latitudeDelta: 0.14, longitudeDelta: 0.14 }}
    >
      {restaurants.map((r) => (
        <Marker key={r.id} coordinate={{ latitude: r.lat, longitude: r.lng }} title={r.name} description="مطعم" pinColor="#0E7490" />
      ))}
      {drivers
        .filter((d) => d.status !== "offline")
        .map((d) => (
          <Marker
            key={d.id}
            coordinate={{ latitude: d.lat, longitude: d.lng }}
            title={d.name}
            description={`${driverStatusLabel[d.status]} — ${d.vehicle}`}
            pinColor={driverStatusColor[d.status]}
            onCalloutPress={() => router.push(`/driver/${d.id}`)}
          />
        ))}
    </MapView>
  );
}
