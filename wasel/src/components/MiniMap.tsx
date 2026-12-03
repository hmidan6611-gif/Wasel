import type { MapMarker } from "../leaflet";

// على الجوال نكتفي بزر فتح خرائط Google (الخريطة المضمّنة للويب فقط)
export function MiniMap(_: { markers: MapMarker[]; height?: number }) {
  return null;
}
