import { t, tr } from "./i18n";
import Constants from "expo-constants";
import type { Driver, Order, Rating, Restaurant } from "./types";

// ===== المسافات =====
const R = 6371; // نصف قطر الأرض بالكيلومتر

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatKm(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} ${t("meter")}` : `${km.toFixed(1)} ${t("km")}`;
}

// تقدير وقت الوصول بالدقائق (متوسط 30 كم/س داخل المدينة + دقيقتين)
export function etaMinutes(km: number) {
  return Math.max(1, Math.round((km / 30) * 60 + 2));
}

// موقع السائق يعتبر قديم إذا مر عليه أكثر من 30 دقيقة
export const STALE_LOCATION_MS = 30 * 60000;

export type RankedDriver = {
  driver: Driver;
  km: number | null;
  activeCount: number;
  score: number;
  avgMinutes: number | null; // متوسط مدة التوصيل لهذا السائق
  rating: number | null; // متوسط تقييم العملاء
  reasons: string[]; // ليش النظام اختاره
};

/** هل المركبة سيارة؟ (أسرع للمسافات البعيدة، الدراجة أسرع بالزحمة القريبة) */
export const isCar = (vehicle: string) => /سيار|car|كار|فان|van/i.test(vehicle);

/** متوسط مدة التوصيل (من الإنشاء للتسليم) لكل سائق في آخر 30 يوم */
export function driverSpeed(orders: Order[]) {
  const since = Date.now() - 30 * 86400000;
  const acc = new Map<string, { sum: number; n: number }>();
  for (const o of orders) {
    if (o.status !== "delivered" || !o.driverId || !o.deliveredAt || o.createdAt < since) continue;
    const m = (o.deliveredAt - o.createdAt) / 60000;
    if (m <= 0 || m > 240) continue;
    const a = acc.get(o.driverId) ?? { sum: 0, n: 0 };
    a.sum += m;
    a.n++;
    acc.set(o.driverId, a);
  }
  const out = new Map<string, number>();
  acc.forEach((v, k) => out.set(k, v.sum / v.n));
  return out;
}

export function driverRatings(ratings: Rating[]) {
  const acc = new Map<string, { sum: number; n: number }>();
  for (const r of ratings) {
    if (!r.driverId) continue;
    const a = acc.get(r.driverId) ?? { sum: 0, n: 0 };
    a.sum += r.driverStars;
    a.n++;
    acc.set(r.driverId, a);
  }
  const out = new Map<string, number>();
  acc.forEach((v, k) => out.set(k, v.sum / v.n));
  return out;
}

/**
 * اختيار السائق الأنسب: يوازن بين المسافة للمطعم، ضغط العمل، نوع المركبة،
 * سرعة الإنجاز التاريخية، وتقييم العملاء. الأقل نقاط = الأفضل.
 * السائق غير المتصل ما يدخل القائمة.
 */
export function rankDrivers(
  drivers: Driver[],
  orders: Order[],
  restaurant?: Restaurant,
  excludeId?: string,
  ratings: Rating[] = [],
  destination?: { lat: number; lng: number }
): RankedDriver[] {
  const speed = driverSpeed(orders);
  const stars = driverRatings(ratings);
  const speeds = [...speed.values()];
  const avgAll = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : null;
  const tripKm = restaurant && destination ? distanceKm(restaurant.lat, restaurant.lng, destination.lat, destination.lng) : null;
  return drivers
    .filter((d) => d.status !== "offline" && d.id !== excludeId)
    .map((d) => {
      const activeCount = orders.filter((o) => o.driverId === d.id && (o.status === "assigned" || o.status === "picked")).length;
      const fresh = Date.now() - d.lastSeen < STALE_LOCATION_MS;
      const km = restaurant && fresh ? distanceKm(d.lat, d.lng, restaurant.lat, restaurant.lng) : null;
      const avgMinutes = speed.get(d.id) ?? null;
      const rating = stars.get(d.id) ?? null;
      const reasons: string[] = [];
      let score = (d.status === "available" ? 0 : 1000) + activeCount * 100;
      score += (km ?? 25) * 6; // كل كيلو = 6 نقاط
      if (km != null && km < 2) reasons.push(tr("قريب من المطعم"));
      if (activeCount === 0) reasons.push(tr("ما عنده طلبات"));
      // المركبة: السيارة أفضل للمشاوير الطويلة، الدراجة للقريبة
      const far = (km ?? 0) + (tripKm ?? 0) > 8;
      if (far && isCar(d.vehicle)) {
        score -= 15;
        reasons.push(tr("سيارة للمسافة الطويلة"));
      } else if (!far && !isCar(d.vehicle)) {
        score -= 8;
        reasons.push(tr("دراجة للمشوار القريب"));
      }
      if (avgMinutes != null && avgAll != null) {
        score += (avgMinutes - avgAll) * 1.5;
        if (avgMinutes < avgAll * 0.9) reasons.push(tr("أسرع من المتوسط"));
      }
      if (rating != null) {
        score -= (rating - 3.5) * 10;
        if (rating >= 4.5) reasons.push(tr("تقييمه عالي"));
      }
      return { driver: d, km, activeCount, score, avgMinutes, rating, reasons };
    })
    .sort((a, b) => a.score - b.score);
}

// ===== أرقام الهواتف (الكويت) =====
export function digitsOnly(phone: string) {
  // يحوّل الأرقام العربية/الهندية للإنجليزية ويحذف الباقي
  return phone
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, "");
}

export function intlPhone(phone: string) {
  const p = digitsOnly(phone).replace(/^00/, "");
  return p.length === 8 ? `965${p}` : p; // أرقام الكويت 8 خانات
}

export function samePhone(a: string, b: string) {
  const x = intlPhone(a);
  const y = intlPhone(b);
  return x.length >= 8 && x === y;
}

export function whatsappUrl(phone: string, text?: string) {
  return `https://wa.me/${intlPhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

// ===== الأرقام =====
export function parseAmount(v: string) {
  // يقبل الأرقام العربية والفاصلة العربية "٫"
  const normalized = v
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, ".");
  const n = parseFloat(normalized);
  return isNaN(n) || n < 0 ? 0 : n;
}

// ===== استخراج الإحداثيات من رابط خرائط Google أو نص "29.3,48.0" =====
export function parseLatLng(text: string): { lat: number; lng: number } | null {
  const patterns = [/@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|ll|query)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}

// ===== الوقت =====
export const LATE_AFTER_MIN = 45; // الطلب يعتبر متأخر بعد 45 دقيقة من إنشائه

export function minutesSince(ts: number) {
  return Math.floor((Date.now() - ts) / 60000);
}

export function isLate(o: Order, sla = LATE_AFTER_MIN) {
  return (o.status === "new" || o.status === "assigned" || o.status === "picked") && minutesSince(o.createdAt) >= sla;
}

export function formatDuration(mins: number) {
  const mn = t("min_short");
  const hr = t("hour_short");
  if (mins < 60) return `${mins} ${mn}`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} ${hr} ${m} ${mn}` : `${h} ${hr}`;
}

// ===== CSV =====
export function toCsv(rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // BOM عشان Excel يقرأ العربي صح
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\n");
}

// ===== رابط تتبع العميل =====
export function trackingLink(token?: string) {
  const base = (Constants.expoConfig?.extra?.trackBaseUrl as string | undefined) ?? "";
  return base && token ? `${base.replace(/\/$/, "")}/?track=${token}` : "";
}
