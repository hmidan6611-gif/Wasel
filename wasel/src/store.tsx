import AsyncStorage from "@react-native-async-storage/async-storage";
import { billingErrorText } from "./billing";
import { router } from "expo-router";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";
import { toCompany, useAuth } from "./auth";
import { notify } from "./confirm";
import { t, tr } from "./i18n";
import { registerPushToken, showNotification } from "./notifications";
import { makeSeed } from "./seed";
import { supabase } from "./supabase";
import type {
  AppData,
  Company,
  Complaint,
  ComplaintStatus,
  Customer,
  DeliveryProof,
  Driver,
  DriverStatus,
  Order,
  OrderEvent,
  OrderStatus,
  Rating,
  Restaurant,
  Violation,
} from "./types";
import { rankDrivers } from "./utils";

// نسخة محلية للعرض السريع وبدون إنترنت؛ المصدر الأساسي هو Supabase
const CACHE_KEY = "wasel:cache:v3";
const MY_DRIVER_KEY = "wasel:myDriver";
export const clearCache = () => AsyncStorage.removeItem(CACHE_KEY);

const empty: AppData = {
  orders: [],
  drivers: [],
  customers: [],
  restaurants: [],
  ratings: [],
  complaints: [],
  violations: [],
  events: [],
  nextOrderNumber: 1001,
};

// ===== تحويل بين أعمدة قاعدة البيانات وأنواع التطبيق =====
const ms = (t?: string | null) => (t ? new Date(t).getTime() : undefined);
const num = (v: unknown) => (v == null ? undefined : Number(v));

/* eslint-disable @typescript-eslint/no-explicit-any */
const toOrder = (r: any): Order => ({
  id: r.id,
  number: Number(r.number),
  customerId: r.customer_id ?? "",
  restaurantId: r.restaurant_id ?? "",
  driverId: r.driver_id ?? undefined,
  items: r.items,
  amount: Number(r.amount),
  deliveryFee: Number(r.delivery_fee),
  address: r.address,
  notes: r.notes ?? undefined,
  status: r.status,
  createdAt: ms(r.created_at)!,
  updatedAt: ms(r.updated_at)!,
  assignedAt: ms(r.assigned_at),
  acceptedAt: ms(r.accepted_at),
  pickedAt: ms(r.picked_at),
  deliveredAt: ms(r.delivered_at),
  cancelledAt: ms(r.cancelled_at),
  cancelReason: r.cancel_reason ?? undefined,
  lat: num(r.lat),
  lng: num(r.lng),
  paymentMethod: r.payment_method === "paid" ? "paid" : "cash",
  cashCollected: num(r.cash_collected),
  cashKept: num(r.cash_kept),
});
const toDriver = (r: any): Driver => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  vehicle: r.vehicle,
  status: r.status,
  lat: r.lat,
  lng: r.lng,
  lastSeen: ms(r.last_seen)!,
  userId: r.user_id ?? undefined,
  commissionPct: num(r.commission_pct),
});
const toCustomer = (r: any): Customer => ({ id: r.id, name: r.name, phone: r.phone, address: r.address, lat: num(r.lat), lng: num(r.lng) });
const toRestaurant = (r: any): Restaurant => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  address: r.address,
  lat: r.lat,
  lng: r.lng,
  commissionPct: num(r.commission_pct),
});
const toRating = (r: any): Rating => ({
  orderId: r.order_id,
  driverId: r.driver_id ?? undefined,
  driverStars: r.driver_stars,
  serviceStars: r.service_stars,
  comment: r.comment ?? undefined,
  createdAt: ms(r.created_at)!,
});
const toComplaint = (r: any): Complaint => ({
  id: r.id,
  orderId: r.order_id ?? undefined,
  customerId: r.customer_id ?? undefined,
  driverId: r.driver_id ?? undefined,
  source: r.source,
  category: r.category,
  message: r.message,
  status: r.status,
  resolution: r.resolution ?? undefined,
  createdAt: ms(r.created_at)!,
  resolvedAt: ms(r.resolved_at),
});
const toViolation = (r: any): Violation => ({
  id: r.id,
  driverId: r.driver_id,
  orderId: r.order_id ?? undefined,
  type: r.type,
  note: r.note ?? undefined,
  points: r.points,
  createdAt: ms(r.created_at)!,
});
const toEvent = (r: any): OrderEvent => ({
  id: Number(r.id),
  orderId: r.order_id,
  type: r.type,
  driverId: r.driver_id ?? undefined,
  note: r.note ?? undefined,
  createdAt: ms(r.created_at)!,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

type ListKey = "orders" | "drivers" | "customers" | "restaurants" | "ratings" | "complaints" | "violations" | "events";
type NewOrder = Omit<Order, "id" | "number" | "status" | "createdAt" | "updatedAt" | "cashCollected" | "cashKept">;
export type OrderPatch = Partial<Pick<Order, "customerId" | "restaurantId" | "items" | "amount" | "deliveryFee" | "address" | "notes" | "lat" | "lng" | "paymentMethod">>;
export type DeliveryInput = { orderId: string; code?: string; photoBase64?: string; signature?: string; lat?: number; lng?: number; cash?: number };

// تحويل base64 لبايتات (fetch على ملفات الجوال مو مضمون بكل الأجهزة)
function base64ToBytes(b64: string) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = b64.replace(/^data:[^,]+,/, "").replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let n = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = chars.indexOf(clean[i]);
    const b = chars.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? chars.indexOf(clean[i + 2]) : -1;
    const d = i + 3 < clean.length ? chars.indexOf(clean[i + 3]) : -1;
    out[n++] = (a << 2) | (b >> 4);
    if (c >= 0) out[n++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) out[n++] = ((c & 3) << 6) | d;
  }
  return out.slice(0, n);
}

interface Store extends AppData {
  ready: boolean;
  online: boolean;
  company: Company;
  myDriverId: string | null; // السائق المرتبط بهذا الحساب أو الجهاز
  setMyDriverId: (id: string | null) => void;
  reload: () => Promise<void>;
  addOrder: (o: NewOrder) => Promise<Order | null>;
  setOrderStatus: (id: string, status: OrderStatus) => Promise<void>;
  cancelOrder: (id: string, reason: string) => Promise<void>;
  assignDriver: (orderId: string, driverId: string) => Promise<void>;
  unassignDriver: (orderId: string) => Promise<void>;
  autoAssignAll: () => Promise<number>;
  editOrder: (id: string, patch: OrderPatch) => Promise<boolean>;
  driverRespond: (orderId: string, accept: boolean, reason?: string) => Promise<boolean>;
  driverPickup: (orderId: string) => Promise<boolean>;
  confirmDelivery: (input: DeliveryInput) => Promise<boolean>;
  getDeliveryCode: (orderId: string) => Promise<string | null>;
  getTrackingToken: (orderId: string) => Promise<string | null>;
  getProof: (orderId: string) => Promise<(DeliveryProof & { photoUrl?: string }) | null>;
  addDriver: (d: Pick<Driver, "name" | "phone" | "vehicle"> & { commissionPct?: number }) => Promise<void>;
  editDriver: (id: string, patch: Partial<Pick<Driver, "name" | "phone" | "vehicle" | "commissionPct">>) => Promise<boolean>;
  setDriverStatus: (id: string, status: DriverStatus) => Promise<void>;
  updateDriverLocation: (id: string, lat: number, lng: number) => Promise<void>;
  removeDriver: (id: string) => Promise<void>;
  addCustomer: (c: Omit<Customer, "id">) => Promise<Customer | null>;
  editCustomer: (id: string, patch: Partial<Omit<Customer, "id">>) => Promise<boolean>;
  removeCustomer: (id: string) => Promise<void>;
  addRestaurant: (r: Omit<Restaurant, "id">) => Promise<void>;
  editRestaurant: (id: string, patch: Partial<Omit<Restaurant, "id">>) => Promise<boolean>;
  removeRestaurant: (id: string) => Promise<void>;
  addComplaint: (c: Pick<Complaint, "message" | "category"> & Partial<Pick<Complaint, "orderId" | "customerId" | "driverId">>) => Promise<boolean>;
  updateComplaint: (id: string, status: ComplaintStatus, resolution?: string) => Promise<boolean>;
  addViolation: (driverId: string, type: string, note: string, points: number, orderId?: string) => Promise<boolean>;
  removeViolation: (id: string) => Promise<void>;
  updateCompany: (patch: Partial<Record<string, unknown>>) => Promise<boolean>;
  addDemoData: () => Promise<void>;
  addDemoOrders: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export const isActive = (o: Order) => o.status === "assigned" || o.status === "picked" || o.status === "new";

const errorText = (m: string) =>
  billingErrorText(m) ??
  (m.includes("wrong code")
    ? t("err_wrong_code")
    : m.includes("photo required")
      ? t("err_photo_required")
      : m.includes("not your order")
        ? t("err_not_your_order")
        : m.includes("bad amount")
          ? t("err_bad_amount")
          : m.includes("not waiting") || m.includes("not active") || m.includes("not assigned")
            ? t("err_state_changed")
            : m);

const fail = (error: { message: string } | null) => {
  if (error) notify(t("failed"), errorText(error.message));
  return !!error;
};

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { session, staff, company: authCompany } = useAuth();
  const company = authCompany!;
  const userId = session?.user.id ?? "";
  const isDriverRole = staff?.role === "driver";
  const [data, setData] = useState<AppData>(empty);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(true);
  const [deviceDriverId, setDeviceDriverId] = useState<string | null>(null);
  const pushEnabled = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;
  const companyRef = useRef(company);
  companyRef.current = company;

  // السائق المرتبط بحساب الدخول له الأولوية، وإلا الجهاز (وضع السائق من حساب المدير)
  const accountDriverId = data.drivers.find((d) => d.userId === userId)?.id ?? null;
  const myDriverId = isDriverRole ? accountDriverId : deviceDriverId;
  const myDriverRef = useRef(myDriverId);
  myDriverRef.current = myDriverId;

  useEffect(() => {
    AsyncStorage.getItem(MY_DRIVER_KEY).then((v) => setDeviceDriverId(v)).catch(() => {});
  }, []);

  const setMyDriverId = useCallback((id: string | null) => {
    setDeviceDriverId(id);
    if (id) AsyncStorage.setItem(MY_DRIVER_KEY, id).catch(() => {});
    else AsyncStorage.removeItem(MY_DRIVER_KEY).catch(() => {});
  }, []);

  // ===== تحميل البيانات =====
  const loadTable = useCallback(async (table: ListKey) => {
    const since90 = new Date(Date.now() - 90 * 86400000).toISOString();
    const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
    switch (table) {
      case "orders": {
        const { data: rows, error } = await supabase.from("orders").select("*").gte("created_at", since90).order("created_at").limit(5000);
        if (error) throw error;
        return setData((d) => ({ ...d, orders: rows.map(toOrder) }));
      }
      case "events": {
        const { data: rows, error } = await supabase.from("order_events").select("*").gte("created_at", since30).order("id").limit(5000);
        if (error) throw error;
        return setData((d) => ({ ...d, events: rows.map(toEvent) }));
      }
      case "ratings": {
        const { data: rows, error } = await supabase.from("ratings").select("*").gte("created_at", since90).order("created_at");
        if (error) throw error;
        return setData((d) => ({ ...d, ratings: rows.map(toRating) }));
      }
      case "complaints": {
        if (isDriverRole) return; // السائق ما يشوف الشكاوى
        const { data: rows, error } = await supabase.from("complaints").select("*").order("created_at", { ascending: false }).limit(1000);
        if (error) throw error;
        return setData((d) => ({ ...d, complaints: rows.map(toComplaint) }));
      }
      case "violations": {
        const { data: rows, error } = await supabase.from("violations").select("*").gte("created_at", since90).order("created_at", { ascending: false });
        if (error) throw error;
        return setData((d) => ({ ...d, violations: rows.map(toViolation) }));
      }
      case "drivers": {
        const { data: rows, error } = await supabase.from("drivers").select("*").order("created_at");
        if (error) throw error;
        return setData((d) => ({ ...d, drivers: rows.map(toDriver) }));
      }
      case "customers": {
        const { data: rows, error } = await supabase.from("customers").select("*").order("created_at");
        if (error) throw error;
        return setData((d) => ({ ...d, customers: rows.map(toCustomer) }));
      }
      case "restaurants": {
        const { data: rows, error } = await supabase.from("restaurants").select("*").order("created_at");
        if (error) throw error;
        return setData((d) => ({ ...d, restaurants: rows.map(toRestaurant) }));
      }
    }
  }, [isDriverRole]);

  const reload = useCallback(async () => {
    try {
      await Promise.all(
        (["restaurants", "customers", "drivers", "orders", "ratings", "complaints", "violations", "events"] as ListKey[]).map(loadTable)
      );
      setOnline(true);
    } catch {
      setOnline(false);
    }
    setReady(true);
  }, [loadTable]);

  const upsertLocal = useCallback(<K extends ListKey>(key: K, item: AppData[K][number], idKey: "id" | "orderId" = "id") => {
    setData((d) => {
      const list = d[key] as unknown as Array<Record<string, unknown>>;
      const id = (item as unknown as Record<string, unknown>)[idKey];
      const exists = list.some((x) => x[idKey] === id);
      return { ...d, [key]: exists ? list.map((x) => (x[idKey] === id ? item : x)) : [...list, item] };
    });
  }, []);

  const removeLocal = useCallback((key: ListKey, id: unknown, idKey: "id" | "orderId" = "id") => {
    setData((d) => ({ ...d, [key]: (d[key] as unknown as Array<Record<string, unknown>>).filter((x) => x[idKey] !== id) }));
  }, []);

  useEffect(() => {
    // اعرض آخر نسخة محفوظة فوراً، بعدين حدّث من السيرفر
    AsyncStorage.getItem(CACHE_KEY)
      .then((raw) => {
        if (raw) {
          const cached = JSON.parse(raw);
          if (cached.companyId === company.id) {
            setData({ ...empty, ...cached.data });
            setReady(true);
          }
        }
      })
      .catch(() => {})
      .finally(reload);

    const local = (title: string, body: string, orderId?: string) => {
      // لو الإشعارات من السيرفر شغالة ما نكرر
      if (!pushEnabled.current) showNotification(title, body, orderId ? { orderId } : undefined);
    };

    // تحديث مباشر: أي تغيير من أي جهاز يوصل هنا (قواعد RLS تحدد شنو يوصل لكل واحد)
    const channel = supabase
      .channel("wasel-live-" + company.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (p) => {
        if (p.eventType === "DELETE") return removeLocal("orders", (p.old as { id: string }).id);
        const incoming = toOrder(p.new);
        const before = dataRef.current.orders.find((x) => x.id === incoming.id);
        const me = myDriverRef.current;
        if (me && incoming.driverId === me && before?.driverId !== me && incoming.status === "assigned") {
          local(t("notif_new_order", { n: incoming.number }), incoming.address || t("notif_open_app"), incoming.id);
        }
        upsertLocal("orders", incoming);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "drivers" }, (p) => {
        if (p.eventType === "DELETE") return removeLocal("drivers", (p.old as { id: string }).id);
        upsertLocal("drivers", toDriver(p.new));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_events" }, (p) => {
        const ev = toEvent(p.new);
        upsertLocal("events", ev);
        if (ev.type === "rejected" && !isDriverRole) {
          const o = dataRef.current.orders.find((x) => x.id === ev.orderId);
          local(tr("⚠️ السائق رفض طلب #{0}", o?.number ?? ""), (ev.note && tr(ev.note)) || tr("يحتاج تعيين سائق ثاني"), ev.orderId);
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "complaints" }, (p) => {
        if (p.eventType === "DELETE") return removeLocal("complaints", (p.old as { id: string }).id);
        const c = toComplaint(p.new);
        if (p.eventType === "INSERT" && c.source === "customer") local(tr("📣 شكوى جديدة من عميل"), c.message.slice(0, 100), c.orderId);
        upsertLocal("complaints", c);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "ratings" }, (p) => upsertLocal("ratings", toRating(p.new), "orderId"))
      .on("postgres_changes", { event: "*", schema: "public", table: "violations" }, (p) => {
        if (p.eventType === "DELETE") return removeLocal("violations", (p.old as { id: string }).id);
        upsertLocal("violations", toViolation(p.new));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "customers" }, () => loadTable("customers").catch(() => {}))
      .on("postgres_changes", { event: "*", schema: "public", table: "restaurants" }, () => loadTable("restaurants").catch(() => {}))
      .subscribe((status) => {
        // بعد رجوع الاتصال نحمّل كل شي من جديد عشان ما يفوتنا تغيير
        if (status === "SUBSCRIBED") reload();
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [reload, loadTable, upsertLocal, removeLocal, company.id, isDriverRole]);

  // إشعارات السيرفر (Expo Push) — تشتغل في نسخة APK لما يكون فيه projectId من EAS
  useEffect(() => {
    if (!userId) return;
    registerPushToken(userId).then((ok) => (pushEnabled.current = ok));
  }, [userId]);

  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    if (Platform.OS === "web") return;
    import("expo-notifications")
      .then((N) => {
        sub = N.addNotificationResponseReceivedListener((r) => {
          const id = r.notification.request.content.data?.orderId;
          if (typeof id === "string") router.push(`/order/${id}`);
        });
      })
      .catch(() => {});
    return () => sub?.remove();
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ companyId: company.id, data })).catch(() => {});
  }, [data, ready, company.id]);

  // ===== الطلبات =====
  const updateOrder = useCallback(async (id: string, patch: Record<string, unknown>) => {
    const { data: row, error } = await supabase.from("orders").update(patch).eq("id", id).select().single();
    if (fail(error)) return false;
    upsertLocal("orders", toOrder(row));
    return true;
  }, [upsertLocal]);

  const addOrder = useCallback(async (o: NewOrder) => {
    const driverId = o.driverId;
    const { data: row, error } = await supabase
      .from("orders")
      .insert({
        customer_id: o.customerId,
        restaurant_id: o.restaurantId,
        driver_id: driverId ?? null,
        items: o.items,
        amount: o.amount,
        delivery_fee: o.deliveryFee,
        address: o.address,
        notes: o.notes ?? null,
        lat: o.lat ?? null,
        lng: o.lng ?? null,
        payment_method: o.paymentMethod,
      })
      .select()
      .single();
    if (fail(error)) return null;
    const order = toOrder(row);
    upsertLocal("orders", order);
    return order;
  }, [upsertLocal]);

  const setOrderStatus = useCallback(async (id: string, status: OrderStatus) => {
    await updateOrder(id, { status, ...(status !== "cancelled" ? { cancel_reason: null } : {}) });
  }, [updateOrder]);

  const cancelOrder = useCallback(async (id: string, reason: string) => {
    await updateOrder(id, { status: "cancelled", cancel_reason: reason || null });
  }, [updateOrder]);

  const assignDriver = useCallback(async (orderId: string, driverId: string) => {
    await updateOrder(orderId, { driver_id: driverId });
  }, [updateOrder]);

  // قاعدة البيانات ترجّع الحالة "جديد" تلقائياً لما ينشال السائق
  const unassignDriver = useCallback(async (orderId: string) => {
    await updateOrder(orderId, { driver_id: null });
  }, [updateOrder]);

  // توزيع كل الطلبات المنتظرة على أنسب السائقين (مع احتساب الحمل بعد كل تعيين)
  const autoAssignAll = useCallback(async () => {
    const d = dataRef.current;
    const waiting = d.orders.filter((o) => o.status === "new").sort((a, b) => a.createdAt - b.createdAt);
    let orders = d.orders;
    let count = 0;
    for (const o of waiting) {
      const best = rankDrivers(d.drivers, orders, d.restaurants.find((r) => r.id === o.restaurantId), undefined, d.ratings)[0];
      if (!best) break;
      const { error } = await supabase.from("orders").update({ driver_id: best.driver.id }).eq("id", o.id);
      if (error) continue;
      orders = orders.map((x) => (x.id === o.id ? { ...x, driverId: best.driver.id, status: "assigned" as const } : x));
      count++;
    }
    await loadTable("orders").catch(() => {});
    return count;
  }, [loadTable]);

  const editOrder = useCallback((id: string, p: OrderPatch) => {
    const patch: Record<string, unknown> = {};
    if (p.customerId !== undefined) patch.customer_id = p.customerId;
    if (p.restaurantId !== undefined) patch.restaurant_id = p.restaurantId;
    if (p.items !== undefined) patch.items = p.items;
    if (p.amount !== undefined) patch.amount = p.amount;
    if (p.deliveryFee !== undefined) patch.delivery_fee = p.deliveryFee;
    if (p.address !== undefined) patch.address = p.address;
    if ("notes" in p) patch.notes = p.notes || null;
    if ("lat" in p) patch.lat = p.lat ?? null;
    if ("lng" in p) patch.lng = p.lng ?? null;
    if (p.paymentMethod !== undefined) patch.payment_method = p.paymentMethod;
    return updateOrder(id, patch);
  }, [updateOrder]);

  // ===== السائق (عبر دوال السيرفر) =====
  const driverRespond = useCallback(async (orderId: string, accept: boolean, reason?: string) => {
    // من حساب المدير (وضع السائق) نحدّث الطلب مباشرة
    const { error } = isDriverRole
      ? await supabase.rpc("driver_respond", { p_order: orderId, p_accept: accept, p_reason: reason ?? null })
      : await supabase.from("orders").update(accept ? { accepted_at: new Date().toISOString() } : { driver_id: null }).eq("id", orderId);
    if (fail(error)) return false;
    await loadTable("orders").catch(() => {});
    return true;
  }, [isDriverRole, loadTable]);

  const driverPickup = useCallback(async (orderId: string) => {
    const { error } = isDriverRole
      ? await supabase.rpc("driver_pickup", { p_order: orderId })
      : await supabase.from("orders").update({ status: "picked" }).eq("id", orderId);
    if (fail(error)) return false;
    await loadTable("orders").catch(() => {});
    return true;
  }, [isDriverRole, loadTable]);

  const confirmDelivery = useCallback(async (input: DeliveryInput) => {
    let photoPath: string | null = null;
    if (input.photoBase64) {
      try {
        const body = base64ToBytes(input.photoBase64);
        photoPath = `${companyRef.current.id}/${input.orderId}-${Date.now()}.jpg`;
        const { error } = await supabase.storage.from("proofs").upload(photoPath, body, { contentType: "image/jpeg", upsert: true });
        if (error) throw error;
      } catch (e) {
        notify(t("photo"), t("photo_upload_fail", { x: (e as Error).message }));
        return false;
      }
    }
    const { error } = await supabase.rpc("confirm_delivery", {
      p_order: input.orderId,
      p_code: input.code ?? null,
      p_photo_path: photoPath,
      p_signature: input.signature ?? null,
      p_lat: input.lat ?? null,
      p_lng: input.lng ?? null,
      p_cash: input.cash ?? null,
    });
    if (fail(error)) return false;
    await loadTable("orders").catch(() => {});
    return true;
  }, [loadTable]);

  const getDeliveryCode = useCallback(async (orderId: string) => {
    const { data: code } = await supabase.rpc("get_delivery_code", { p_order: orderId });
    return (code as string | null) ?? null;
  }, []);

  const getTrackingToken = useCallback(async (orderId: string) => {
    const { data: t } = await supabase.rpc("get_tracking_token", { p_order: orderId });
    return (t as string | null) ?? null;
  }, []);

  const getProof = useCallback(async (orderId: string) => {
    const { data: r } = await supabase.from("delivery_proofs").select("*").eq("order_id", orderId).maybeSingle();
    if (!r) return null;
    let photoUrl: string | undefined;
    if (r.photo_path) {
      const { data: signed } = await supabase.storage.from("proofs").createSignedUrl(r.photo_path, 3600);
      photoUrl = signed?.signedUrl;
    }
    return {
      orderId: r.order_id,
      photoPath: r.photo_path ?? undefined,
      signatureSvg: r.signature_svg ?? undefined,
      lat: r.lat ?? undefined,
      lng: r.lng ?? undefined,
      otpVerified: r.otp_verified,
      createdAt: ms(r.created_at)!,
      photoUrl,
    };
  }, []);

  // ===== السائقين =====
  const updateDriver = useCallback(async (id: string, patch: Record<string, unknown>, silent = false) => {
    const { data: row, error } = await supabase.from("drivers").update(patch).eq("id", id).select().single();
    if (error) {
      if (!silent) fail(error);
      return false;
    }
    upsertLocal("drivers", toDriver(row));
    return true;
  }, [upsertLocal]);

  const addDriver: Store["addDriver"] = useCallback(async (dr) => {
    const { data: row, error } = await supabase
      .from("drivers")
      .insert({ name: dr.name, phone: dr.phone, vehicle: dr.vehicle, commission_pct: dr.commissionPct ?? null })
      .select()
      .single();
    if (!fail(error)) upsertLocal("drivers", toDriver(row));
  }, [upsertLocal]);

  const editDriver: Store["editDriver"] = useCallback((id, p) => {
    const patch: Record<string, unknown> = {};
    if (p.name !== undefined) patch.name = p.name;
    if (p.phone !== undefined) patch.phone = p.phone;
    if (p.vehicle !== undefined) patch.vehicle = p.vehicle;
    if ("commissionPct" in p) patch.commission_pct = p.commissionPct ?? null;
    return updateDriver(id, patch);
  }, [updateDriver]);

  const setDriverStatus = useCallback(async (id: string, status: DriverStatus) => {
    if (isDriverRole) {
      const { error } = await supabase.rpc("driver_ping", { p_lat: null, p_lng: null, p_status: status });
      if (!fail(error)) await loadTable("drivers").catch(() => {});
      return;
    }
    await updateDriver(id, { status, last_seen: new Date().toISOString() });
  }, [isDriverRole, updateDriver, loadTable]);

  // صامت: التتبع يتكرر كثير وما نبي رسائل خطأ مزعجة
  const updateDriverLocation = useCallback(async (id: string, lat: number, lng: number) => {
    if (isDriverRole) {
      await supabase.rpc("driver_ping", { p_lat: lat, p_lng: lng, p_status: null });
      return;
    }
    const current = dataRef.current.drivers.find((x) => x.id === id);
    const patch: Record<string, unknown> = { lat, lng, last_seen: new Date().toISOString() };
    if (current?.status === "offline") patch.status = "available";
    await updateDriver(id, patch, true);
  }, [isDriverRole, updateDriver]);

  const removeById = useCallback(async (table: "drivers" | "customers" | "restaurants", id: string) => {
    if (table === "drivers") {
      // رجّع طلباته النشطة "جديد"
      await supabase.from("orders").update({ driver_id: null }).eq("driver_id", id).in("status", ["assigned", "picked"]);
    }
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (!fail(error)) removeLocal(table, id);
  }, [removeLocal]);

  // ===== العملاء والمطاعم =====
  const addCustomer = useCallback(async (c: Omit<Customer, "id">) => {
    const { data: row, error } = await supabase.from("customers").insert(c).select().single();
    if (fail(error)) return null;
    const created = toCustomer(row);
    upsertLocal("customers", created);
    return created;
  }, [upsertLocal]);

  const editCustomer = useCallback(async (id: string, patch: Partial<Omit<Customer, "id">>) => {
    const { data: row, error } = await supabase.from("customers").update(patch).eq("id", id).select().single();
    if (fail(error)) return false;
    upsertLocal("customers", toCustomer(row));
    return true;
  }, [upsertLocal]);

  const addRestaurant = useCallback(async (r: Omit<Restaurant, "id">) => {
    const { commissionPct, ...rest } = r;
    const { data: row, error } = await supabase.from("restaurants").insert({ ...rest, commission_pct: commissionPct ?? null }).select().single();
    if (!fail(error)) upsertLocal("restaurants", toRestaurant(row));
  }, [upsertLocal]);

  const editRestaurant = useCallback(async (id: string, patch: Partial<Omit<Restaurant, "id">>) => {
    const { commissionPct, ...rest } = patch;
    const body: Record<string, unknown> = { ...rest };
    if ("commissionPct" in patch) body.commission_pct = commissionPct ?? null;
    const { data: row, error } = await supabase.from("restaurants").update(body).eq("id", id).select().single();
    if (fail(error)) return false;
    upsertLocal("restaurants", toRestaurant(row));
    return true;
  }, [upsertLocal]);

  // ===== الشكاوى والمخالفات =====
  const addComplaint: Store["addComplaint"] = useCallback(async (c) => {
    const { data: row, error } = await supabase
      .from("complaints")
      .insert({
        message: c.message,
        category: c.category,
        order_id: c.orderId ?? null,
        customer_id: c.customerId ?? null,
        driver_id: c.driverId ?? null,
        source: "staff",
      })
      .select()
      .single();
    if (fail(error)) return false;
    upsertLocal("complaints", toComplaint(row));
    return true;
  }, [upsertLocal]);

  const updateComplaint = useCallback(async (id: string, status: ComplaintStatus, resolution?: string) => {
    const { data: row, error } = await supabase
      .from("complaints")
      .update({ status, resolution: resolution ?? null, resolved_at: status === "resolved" ? new Date().toISOString() : null })
      .eq("id", id)
      .select()
      .single();
    if (fail(error)) return false;
    upsertLocal("complaints", toComplaint(row));
    return true;
  }, [upsertLocal]);

  const addViolation = useCallback(async (driverId: string, type: string, note: string, points: number, orderId?: string) => {
    const { data: row, error } = await supabase
      .from("violations")
      .insert({ driver_id: driverId, type, note, points, order_id: orderId ?? null, created_by: userId })
      .select()
      .single();
    if (fail(error)) return false;
    upsertLocal("violations", toViolation(row));
    return true;
  }, [upsertLocal, userId]);

  const removeViolation = useCallback(async (id: string) => {
    const { error } = await supabase.from("violations").delete().eq("id", id);
    if (!fail(error)) removeLocal("violations", id);
  }, [removeLocal]);

  const updateCompany = useCallback(async (patch: Partial<Record<string, unknown>>) => {
    const { data: row, error } = await supabase.from("companies").update(patch).eq("id", companyRef.current.id).select().single();
    if (fail(error)) return false;
    companyRef.current = toCompany(row);
    return true;
  }, []);

  // ===== بيانات تجريبية =====
  const addDemoData = useCallback(async () => {
    const seed = makeSeed();
    const r1 = await supabase.from("restaurants").insert(seed.restaurants.map(({ id: _id, ...r }) => r));
    const r2 = await supabase.from("customers").insert(seed.customers.map(({ id: _id, ...c }) => c));
    const r3 = await supabase.from("drivers").insert(
      seed.drivers.map(({ id: _id, lastSeen: _l, status, ...d }) => ({ ...d, status: status === "busy" ? "available" : status }))
    );
    if (!fail(r1.error || r2.error || r3.error)) await reload();
  }, [reload]);

  // طلبات تجريبية لآخر 14 يوم عشان تبان التقارير (تحتاج مطاعم وعملاء وسائقين)
  const addDemoOrders = useCallback(async () => {
    const { restaurants: rs, customers: cs, drivers: ds } = dataRef.current;
    if (!rs.length || !cs.length || !ds.length) return notify(tr("ناقص"), tr("أضف البيانات التجريبية (مطاعم وعملاء وسائقين) أول."));
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    const menu = ["2 شاورما دجاج + بطاطا", "برجر لحم + بيبسي", "بيتزا وسط مارغريتا", "مجبوس دجاج", "سلطة سيزر + عصير", "4 فلافل + حمص"];
    const rows = Array.from({ length: 60 }, () => {
      const daysAgo = Math.floor(Math.random() * 14);
      const created = new Date(Date.now() - daysAgo * 86400000);
      created.setHours(11 + Math.floor(Math.random() * 12), Math.floor(Math.random() * 60), 0, 0);
      if (created.getTime() > Date.now()) created.setTime(Date.now() - 3600000 * (1 + Math.random() * 3));
      const cancelled = Math.random() < 0.07;
      const c = pick(cs);
      const mins = 18 + Math.random() * 40;
      return {
        customer_id: c.id,
        restaurant_id: pick(rs).id,
        driver_id: pick(ds).id,
        items: pick(menu),
        amount: Math.round((2 + Math.random() * 10) * 4) / 4,
        delivery_fee: pick([0.75, 1, 1, 1.5]),
        address: c.address,
        status: cancelled ? "cancelled" : "delivered",
        created_at: created.toISOString(),
        picked_at: cancelled ? null : new Date(created.getTime() + mins * 0.55 * 60000).toISOString(),
        delivered_at: cancelled ? null : new Date(created.getTime() + mins * 60000).toISOString(),
      };
    });
    const { error } = await supabase.from("orders").insert(rows);
    if (!fail(error)) await reload();
  }, [reload]);

  const value = useMemo<Store>(
    () => ({
      ...data,
      ready,
      online,
      company,
      myDriverId,
      setMyDriverId,
      reload,
      addOrder,
      setOrderStatus,
      cancelOrder,
      assignDriver,
      unassignDriver,
      autoAssignAll,
      editOrder,
      driverRespond,
      driverPickup,
      confirmDelivery,
      getDeliveryCode,
      getTrackingToken,
      getProof,
      addDriver,
      editDriver,
      setDriverStatus,
      updateDriverLocation,
      removeDriver: (id: string) => removeById("drivers", id),
      addCustomer,
      editCustomer,
      removeCustomer: (id: string) => removeById("customers", id),
      addRestaurant,
      editRestaurant,
      removeRestaurant: (id: string) => removeById("restaurants", id),
      addComplaint,
      updateComplaint,
      addViolation,
      removeViolation,
      updateCompany,
      addDemoData,
      addDemoOrders,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, ready, online, company, myDriverId]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside DataProvider");
  return s;
}
