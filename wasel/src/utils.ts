import Constants from "expo-constants";
import type { Driver, Order, Restaurant } from "./types";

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
  return km < 1 ? `${Math.round(km * 1000)} م` : `${km.toFixed(1)} كم`;
}

// تقدير وقت الوصول بالدقائق (متوسط 30 كم/س داخل المدينة + دقيقتين)
export function etaMinutes(km: number) {
  return Math.max(1, Math.round((km / 30) * 60 + 2));
}

// موقع السائق يعتبر قديم إذا مر عليه أكثر من 30 دقيقة
export const STALE_LOCATION_MS = 30 * 60000;

export type RankedDriver = { driver: Driver; km: number | null; activeCount: number; score: number };

/**
 * ترتيب السائقين للتعيين: المتاح أولاً، بعدها الأقل طلبات نشطة، بعدها الأقرب للمطعم.
 * السائق غير المتصل ما يدخل القائمة.
 */
export function rankDrivers(drivers: Driver[], orders: Order[], restaurant?: Restaurant, excludeId?: string): RankedDriver[] {
  return drivers
    .filter((d) => d.status !== "offline" && d.id !== excludeId)
    .map((d) => {
      const activeCount = orders.filter((o) => o.driverId === d.id && (o.status === "assigned" || o.status === "picked")).length;
      const fresh = Date.now() - d.lastSeen < STALE_LOCATION_MS;
      const km = restaurant && fresh ? distanceKm(d.lat, d.lng, restaurant.lat, restaurant.lng) : null;
      const score = (d.status === "available" ? 0 : 1000) + activeCount * 100 + (km ?? 50);
      return { driver: d, km, activeCount, score };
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

export function isLate(o: Order) {
  return (o.status === "new" || o.status === "assigned" || o.status === "picked") && minutesSince(o.createdAt) >= LATE_AFTER_MIN;
}

export function formatDuration(mins: number) {
  if (mins < 60) return `${mins} د`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} س ${m} د` : `${h} س`;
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
