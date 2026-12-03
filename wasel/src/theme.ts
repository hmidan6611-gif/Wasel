import { Platform } from "react-native";
import { labels, t } from "./i18n";
import type { DriverStatus, OrderStatus } from "./types";

export const colors = {
  primary: "#0F6B6E", // فيروزي غامق (هوية واصل)
  primaryDark: "#0A4A4D",
  primaryLight: "#D7EFEC",
  accent: "#E2A03F", // رملي ذهبي
  accentLight: "#FBEBD3",
  bg: "#F6F4EF", // خلفية دافئة
  card: "#FFFFFF",
  text: "#122326",
  muted: "#6B7B7E",
  border: "#E8E3D9",
  danger: "#D64545",
  success: "#1E9E62",
  warning: "#D9861C",
  info: "#2F6FDB",
  purple: "#7A4FD6",
};

/** خط IBM Plex Sans Arabic (يتحمّل في app/_layout.tsx) */
export const F = {
  regular: "IBMPlexSansArabic_400Regular",
  medium: "IBMPlexSansArabic_500Medium",
  semibold: "IBMPlexSansArabic_600SemiBold",
  bold: "IBMPlexSansArabic_700Bold",
};

/** بداية السطر (اليمين): على الجوال RN يقلب start تلقائياً، وعلى الويب نحدد right صراحة */
export const startEdge = (v: number) => (Platform.OS === "web" ? { right: v } : { start: v });
export const paddingStartEdge = (v: number) => (Platform.OS === "web" ? { paddingRight: v } : { paddingStart: v });

/** ظل ناعم للبطاقات */
export const shadow = {
  shadowColor: "#0A3A3C",
  shadowOpacity: 0.07,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};

export const orderStatusLabel: Record<OrderStatus, string> = labels({
  new: "st_new",
  assigned: "st_assigned",
  picked: "st_picked",
  delivered: "st_delivered",
  cancelled: "st_cancelled",
});

export const orderStatusColor: Record<OrderStatus, string> = {
  new: colors.info,
  assigned: colors.purple,
  picked: colors.warning,
  delivered: colors.success,
  cancelled: colors.danger,
};

export const driverStatusLabel: Record<DriverStatus, string> = labels({
  available: "ds_available",
  busy: "ds_busy",
  offline: "ds_offline",
});

export const driverStatusColor: Record<DriverStatus, string> = {
  available: colors.success,
  busy: colors.warning,
  offline: colors.muted,
};

export function formatMoney(v: number) {
  return `${v.toFixed(3)} ${t("money_unit")}`;
}

export function formatTime(ts: number) {
  const d = new Date(ts);
  const h = d.getHours().toString().padStart(2, "0");
  const m = d.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

export function formatDate(ts: number) {
  const d = new Date(ts);
  return `${d.getDate()}/${d.getMonth() + 1} ${formatTime(ts)}`;
}

export function timeAgo(ts: number) {
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return t("now");
  if (mins < 60) return t("ago", { x: `${mins} ${t("min_short")}` });
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return t("ago", { x: `${hrs} ${t("hour_short")}` });
  return t("ago", { x: `${Math.round(hrs / 24)} ${t("day_unit")}` });
}

export function startOfDay(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
