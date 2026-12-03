import type { DriverStatus, OrderStatus } from "./types";

export const colors = {
  primary: "#0E7490",
  primaryDark: "#155E75",
  primaryLight: "#CFFAFE",
  bg: "#F4F7F9",
  card: "#FFFFFF",
  text: "#0F172A",
  muted: "#64748B",
  border: "#E2E8F0",
  danger: "#DC2626",
  success: "#16A34A",
  warning: "#D97706",
  info: "#2563EB",
  purple: "#7C3AED",
};

export const orderStatusLabel: Record<OrderStatus, string> = {
  new: "جديد",
  assigned: "تم التعيين",
  picked: "قيد التوصيل",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

export const orderStatusColor: Record<OrderStatus, string> = {
  new: colors.info,
  assigned: colors.purple,
  picked: colors.warning,
  delivered: colors.success,
  cancelled: colors.danger,
};

export const driverStatusLabel: Record<DriverStatus, string> = {
  available: "متاح",
  busy: "مشغول",
  offline: "غير متصل",
};

export const driverStatusColor: Record<DriverStatus, string> = {
  available: colors.success,
  busy: colors.warning,
  offline: colors.muted,
};

export function formatMoney(v: number) {
  return `${v.toFixed(3)} د.ك`;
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
  if (mins < 1) return "الآن";
  if (mins < 60) return `قبل ${mins} د`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `قبل ${hrs} س`;
  return `قبل ${Math.round(hrs / 24)} يوم`;
}

export function startOfDay(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
