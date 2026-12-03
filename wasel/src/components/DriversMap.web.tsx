import { tr } from "../i18n";
import React, { useMemo } from "react";
import { View } from "react-native";
import { leafletHtml, type MapMarker } from "../leaflet";
import { driverStatusColor, driverStatusLabel } from "../theme";
import type { Driver, Restaurant } from "../types";

// نسخة الويب: خريطة OpenStreetMap داخل iframe (react-native-maps ما تشتغل على الويب)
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
      {React.createElement("iframe", { srcDoc: html, title: tr("خريطة السائقين"), style: { border: 0, width: "100%", height: "100%" } })}
    </View>
  );
}
