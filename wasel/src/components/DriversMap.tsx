import { tr } from "../i18n";
import { useMemo } from "react";
import { View } from "react-native";
import { LeafletView } from "./LeafletView";
import { leafletHtml, type MapMarker } from "../leaflet";
import { driverStatusColor, driverStatusLabel } from "../theme";
import type { Driver, Restaurant } from "../types";

// خريطة OpenStreetMap (ويب وجوال) — بدون Google
export function DriversMap({ drivers, restaurants, height = 280 }: { drivers: Driver[]; restaurants: Restaurant[]; height?: number }) {
  const html = useMemo(() => {
    const markers: MapMarker[] = [
      ...restaurants.map((r) => ({ lat: r.lat, lng: r.lng, title: r.name, sub: tr("مطعم"), color: "#0F6B6E", emoji: "🍽️" })),
      ...drivers
        .filter((d) => d.status !== "offline")
        .map((d) => ({
          lat: d.lat,
          lng: d.lng,
          title: d.name,
          sub: `${driverStatusLabel[d.status]} — ${tr(d.vehicle)}`,
          color: driverStatusColor[d.status],
          emoji: "🛵",
        })),
    ];
    return leafletHtml(markers);
  }, [drivers, restaurants]);

  return (
    <View style={{ height, borderRadius: 14, overflow: "hidden" }}>
      <LeafletView html={html} title={tr("خريطة السائقين")} />
    </View>
  );
}
