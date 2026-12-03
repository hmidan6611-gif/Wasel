import { tr } from "../i18n";
import { useMemo } from "react";
import { View } from "react-native";
import { LeafletView } from "./LeafletView";
import { leafletHtml, type MapMarker } from "../leaflet";

export function MiniMap({ markers, height = 240 }: { markers: MapMarker[]; height?: number }) {
  const html = useMemo(() => leafletHtml(markers), [markers]);
  if (markers.length === 0) return null;
  return (
    <View style={{ height, borderRadius: 14, overflow: "hidden", marginBottom: 12 }}>
      <LeafletView html={html} title={tr("الخريطة")} />
    </View>
  );
}
