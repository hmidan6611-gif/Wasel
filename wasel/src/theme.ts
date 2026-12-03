import { Platform } from "react-native";
import { labels, t } from "./i18n";
import type { DriverStatus, OrderStatus } from "./types";

const light = {
  primary: "#0F6B6E", // فيروزي غامق (هوية واصل)
  primaryDark: "#0A4A4D",
  primaryLight: "#D7EFEC",
  accent: "#E2A03F", // رملي ذهبي
  accentLight: "#FBEBD3",
  bg: "#F6F4EF", // خلفية دافئة
  card: "#FFFFFF",
  cardBorder: "#EFEBE3",
  surface2: "#FBFAF7", // الحقول والخلفيات الثانوية
  subtle: "#F3F1EC", // خلفية أيقونات صغيرة
  divider: "#F1EEE7",
  text: "#122326",
  muted: "#6B7B7E",
  placeholder: "#94A3B8",
  border: "#E8E3D9",
  header: "#0F6B6E",
  tabBar: "#FFFFFF",
  tabInactive: "#9AA8AA",
  danger: "#D64545",
  success: "#1E9E62",
  warning: "#D9861C",
  info: "#2F6FDB",
  purple: "#7A4FD6",
  // خلفيات التنبيهات
  dangerBg: "#FEF2F2",
  warningBg: "#FFFBEB",
  successBg: "#F0FDF4",
  infoBg: "#EFF6FF",
  purpleBg: "#F5F3FF",
  tealBg: "#F0FDFA",
  warningBorder: "#FDE68A",
  infoBorder: "#BFDBFE",
  purpleBorder: "#DDD6FE",
  shadow: "#0A3A3C",
};

export type Palette = typeof light;

const dark: Palette = {
  primary: "#25A79D",
  primaryDark: "#0E5A5C",
  primaryLight: "#163B3B",
  accent: "#E8AE55",
  accentLight: "#3A2E1C",
  bg: "#0D1416",
  card: "#162022",
  cardBorder: "#223033",
  surface2: "#1B2729",
  subtle: "#213033",
  divider: "#223033",
  text: "#E8EFEF",
  muted: "#93A4A6",
  placeholder: "#62777A",
  border: "#2A3A3D",
  header: "#10292B",
  tabBar: "#121B1D",
  tabInactive: "#62777A",
  danger: "#D64545",
  success: "#1E9E62",
  warning: "#D9861C",
  info: "#2F6FDB",
  purple: "#7A4FD6",
  dangerBg: "#2E1719",
  warningBg: "#2D2414",
  successBg: "#12291E",
  infoBg: "#14213A",
  purpleBg: "#221A36",
  tealBg: "#112A2A",
  warningBorder: "#5C4520",
  infoBorder: "#28406B",
  purpleBorder: "#3D2F63",
  shadow: "#000000",
};

/** الألوان الحالية (تتغير مع الوضع الليلي — نعيد رسم التطبيق كامل بعد التغيير) */
export const colors: Palette = { ...light };
export let isDark = false;
const themeListeners: (() => void)[] = [];
export function onThemeChange(cb: () => void) {
  themeListeners.push(cb);
}
export function applyTheme(d: boolean) {
  if (d === isDark) return;
  isDark = d;
  Object.assign(colors, d ? dark : light);
  shadow.shadowColor = colors.shadow;
  shadow.shadowOpacity = d ? 0.35 : 0.07;
  themeListeners.forEach((cb) => cb());
}

/** خط IBM Plex Sans Arabic (يتحمّل في app/_layout.tsx) */
export const F = {
  regular: "IBMPlexSansArabic_400Regular",
  medium: "IBMPlexSansArabic_500Medium",
  semibold: "IBMPlexSansArabic_600SemiBold",
  bold: "IBMPlexSansArabic_700Bold",
};

/** بداية السطر حسب اللغة: على الجوال RN يقلب start تلقائياً، وعلى الويب نحدد الجهة من dir الصفحة */
const webRTL = () => typeof document === "undefined" || document.documentElement.dir !== "ltr";
export const startEdge = (v: number) => (Platform.OS === "web" ? (webRTL() ? { right: v } : { left: v }) : { start: v });
/** نهاية السطر (عكس startEdge) */
export const endEdge = (v: number) => (Platform.OS === "web" ? (webRTL() ? { left: v } : { right: v }) : { end: v });
export const paddingStartEdge = (v: number) =>
  Platform.OS === "web" ? (webRTL() ? { paddingRight: v } : { paddingLeft: v }) : { paddingStart: v };

/** ظل ناعم للبطاقات */
export const shadow = {
  shadowColor: light.shadow,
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
