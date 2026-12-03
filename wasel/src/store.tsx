import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { Platform } from "react-native";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { notify } from "./confirm";
import { showNotification } from "./notifications";
import { makeSeed } from "./seed";
import { supabase } from "./supabase";
import type { AppData, Customer, Driver, DriverStatus, Order, OrderStatus, Restaurant } from "./types";

// نسخة محلية للعرض السريع وبدون إنترنت؛ المصدر الأساسي هو Supabase
const CACHE_KEY = "wasel:cache:v2";
const MY_DRIVER_KEY = "wasel:myDriver";

const empty: AppData = { orders: [], drivers: [], customers: [], restaurants: [], nextOrderNumber: 1001 };

// ===== تحويل بين أعمدة قاعدة البيانات وأنواع التطبيق =====
const ms = (t?: string | null) => (t ? new Date(t).getTime() : undefined);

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
  deliveredAt: ms(r.delivered_at),
  trackingToken: r.tracking_token ?? undefined,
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
});
const toCustomer = (r: any): Customer => ({ id: r.id, name: r.name, phone: r.phone, address: r.address });
const toRestaurant = (r: any): Restaurant => ({ id: r.id, name: r.name, phone: r.phone, address: r.address, lat: r.lat, lng: r.lng });
/* eslint-enable @typescript-eslint/no-explicit-any */

type NewOrder = Omit<Order, "id" | "number" | "status" | "createdAt" | "updatedAt">;
export type OrderPatch = Partial<Pick<Order, "customerId" | "restaurantId" | "items" | "amount" | "deliveryFee" | "address" | "notes">>;

interface Store extends AppData {
  ready: boolean;
  online: boolean;
  myDriverId: string | null; // السائق المرتبط بهذا الجهاز (للتنبيهات)
  setMyDriverId: (id: string | null) => void;
  reload: () => Promise<void>;
  addOrder: (o: NewOrder) => Promise<Order | null>;
  setOrderStatus: (id: string, status: OrderStatus) => Promise<void>;
  assignDriver: (orderId: string, driverId: string) => Promise<void>;
  unassignDriver: (orderId: string) => Promise<void>;
  editOrder: (id: string, patch: OrderPatch) => Promise<boolean>;
  editDriver: (id: string, patch: Partial<Pick<Driver, "name" | "phone" | "vehicle">>) => Promise<boolean>;
  editCustomer: (id: string, patch: Partial<Omit<Customer, "id">>) => Promise<boolean>;
  editRestaurant: (id: string, patch: Partial<Omit<Restaurant, "id">>) => Promise<boolean>;
  addDriver: (d: Omit<Driver, "id" | "status" | "lastSeen" | "lat" | "lng">) => Promise<void>;
  setDriverStatus: (id: string, status: DriverStatus) => Promise<void>;
  updateDriverLocation: (id: string, lat: number, lng: number) => Promise<void>;
  removeDriver: (id: string) => Promise<void>;
  addCustomer: (c: Omit<Customer, "id">) => Promise<Customer | null>;
  removeCustomer: (id: string) => Promise<void>;
  addRestaurant: (r: Omit<Restaurant, "id">) => Promise<void>;
  removeRestaurant: (id: string) => Promise<void>;
  addDemoData: () => Promise<void>;
  addDemoOrders: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export const isActive = (o: Order) => o.status === "assigned" || o.status === "picked" || o.status === "new";

const fail = (error: { message: string } | null) => {
  if (error) notify("خطأ", `ما قدرنا نحفظ التغيير. تأكد من الإنترنت.\n${error.message}`);
  return !!error;
};

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(empty);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(true);
  const [myDriverId, setMyDriverIdState] = useState<string | null>(null);
  const ordersRef = useRef<Order[]>([]);
  ordersRef.current = data.orders;
  const driversRef = useRef<Driver[]>([]);
  driversRef.current = data.drivers;
  const myDriverRef = useRef<string | null>(null);
  myDriverRef.current = myDriverId;

  useEffect(() => {
    AsyncStorage.getItem(MY_DRIVER_KEY).then((v) => setMyDriverIdState(v)).catch(() => {});
  }, []);

  const setMyDriverId = useCallback((id: string | null) => {
    setMyDriverIdState(id);
    if (id) AsyncStorage.setItem(MY_DRIVER_KEY, id).catch(() => {});
    else AsyncStorage.removeItem(MY_DRIVER_KEY).catch(() => {});
  }, []);

  // ===== تحميل البيانات =====
  const loadTable = useCallback(async (table: "orders" | "drivers" | "customers" | "restaurants") => {
    if (table === "orders") {
      // آخر 90 يوم تكفي للتقارير
      const since = new Date(Date.now() - 90 * 86400000).toISOString();
      const { data: rows, error } = await supabase.from("orders").select("*").gte("created_at", since).order("created_at").limit(5000);
      if (error) throw error;
      setData((d) => ({ ...d, orders: rows.map(toOrder) }));
    } else {
      const { data: rows, error } = await supabase.from(table).select("*").order("created_at");
      if (error) throw error;
      if (table === "drivers") setData((d) => ({ ...d, drivers: rows.map(toDriver) }));
      else if (table === "customers") setData((d) => ({ ...d, customers: rows.map(toCustomer) }));
      else setData((d) => ({ ...d, restaurants: rows.map(toRestaurant) }));
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      await Promise.all([loadTable("restaurants"), loadTable("customers"), loadTable("drivers"), loadTable("orders")]);
      setOnline(true);
    } catch {
      setOnline(false);
    }
    setReady(true);
  }, [loadTable]);

  useEffect(() => {
    // اعرض آخر نسخة محفوظة فوراً، بعدين حدّث من السيرفر
    AsyncStorage.getItem(CACHE_KEY)
      .then((raw) => {
        if (raw) {
          setData(JSON.parse(raw));
          setReady(true);
        }
      })
      .catch(() => {})
      .finally(reload);

    // تحديث مباشر: أي تغيير من أي جهاز يوصل هنا
    const channel = supabase
      .channel("wasel-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (p) => {
        // تنبيه للسائق لما ينعيّن له طلب جديد
        if (p.eventType !== "DELETE") {
          const incoming = toOrder(p.new);
          const before = ordersRef.current.find((x) => x.id === incoming.id);
          const me = myDriverRef.current;
          if (me && incoming.driverId === me && before?.driverId !== me && incoming.status === "assigned") {
            showNotification(`طلب جديد لك #${incoming.number} 🛵`, incoming.address || "افتح التطبيق للتفاصيل", { orderId: incoming.id });
          }
        }
        setData((d) => {
          if (p.eventType === "DELETE") return { ...d, orders: d.orders.filter((o) => o.id !== (p.old as { id: string }).id) };
          const o = toOrder(p.new);
          const exists = d.orders.some((x) => x.id === o.id);
          return { ...d, orders: exists ? d.orders.map((x) => (x.id === o.id ? o : x)) : [...d.orders, o] };
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "drivers" }, (p) => {
        setData((d) => {
          if (p.eventType === "DELETE") return { ...d, drivers: d.drivers.filter((x) => x.id !== (p.old as { id: string }).id) };
          const r = toDriver(p.new);
          const exists = d.drivers.some((x) => x.id === r.id);
          return { ...d, drivers: exists ? d.drivers.map((x) => (x.id === r.id ? r : x)) : [...d.drivers, r] };
        });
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
  }, [reload, loadTable]);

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
    if (ready) AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data)).catch(() => {});
  }, [data, ready]);

  // ===== العمليات =====
  const upsertLocal = <K extends "orders" | "drivers" | "customers" | "restaurants">(key: K, item: AppData[K][number]) =>
    setData((d) => {
      const list = d[key] as Array<{ id: string }>;
      const exists = list.some((x) => x.id === item.id);
      return { ...d, [key]: exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item] };
    });

  const addOrder = useCallback(async (o: NewOrder) => {
    const { data: row, error } = await supabase
      .from("orders")
      .insert({
        customer_id: o.customerId,
        restaurant_id: o.restaurantId,
        driver_id: o.driverId ?? null,
        items: o.items,
        amount: o.amount,
        delivery_fee: o.deliveryFee,
        address: o.address,
        notes: o.notes ?? null,
      })
      .select()
      .single();
    if (fail(error)) return null;
    const order = toOrder(row);
    upsertLocal("orders", order);
    return order;
  }, []);

  const updateOrder = async (id: string, patch: Record<string, unknown>) => {
    const { data: row, error } = await supabase.from("orders").update(patch).eq("id", id).select().single();
    if (fail(error)) return false;
    upsertLocal("orders", toOrder(row));
    return true;
  };

  const setOrderStatus = useCallback(async (id: string, status: OrderStatus) => {
    await updateOrder(id, { status });
  }, []);
  const assignDriver = useCallback(async (orderId: string, driverId: string) => {
    await updateOrder(orderId, { driver_id: driverId });
  }, []);
  // قاعدة البيانات ترجّع الحالة "جديد" تلقائياً لما ينشال السائق
  const unassignDriver = useCallback(async (orderId: string) => {
    await updateOrder(orderId, { driver_id: null });
  }, []);

  const editOrder = useCallback((id: string, p: OrderPatch) => {
    const patch: Record<string, unknown> = {};
    if (p.customerId !== undefined) patch.customer_id = p.customerId;
    if (p.restaurantId !== undefined) patch.restaurant_id = p.restaurantId;
    if (p.items !== undefined) patch.items = p.items;
    if (p.amount !== undefined) patch.amount = p.amount;
    if (p.deliveryFee !== undefined) patch.delivery_fee = p.deliveryFee;
    if (p.address !== undefined) patch.address = p.address;
    if ("notes" in p) patch.notes = p.notes || null;
    return updateOrder(id, patch);
  }, []);

  const addDriver: Store["addDriver"] = useCallback(async (dr) => {
    const { data: row, error } = await supabase.from("drivers").insert({ name: dr.name, phone: dr.phone, vehicle: dr.vehicle }).select().single();
    if (!fail(error)) upsertLocal("drivers", toDriver(row));
  }, []);

  const updateDriver = async (id: string, patch: Record<string, unknown>, silent = false) => {
    const { data: row, error } = await supabase.from("drivers").update(patch).eq("id", id).select().single();
    if (error) {
      if (!silent) fail(error);
      return false;
    }
    upsertLocal("drivers", toDriver(row));
    return true;
  };

  const editDriver = useCallback((id: string, patch: Partial<Pick<Driver, "name" | "phone" | "vehicle">>) => updateDriver(id, patch), []);

  const editCustomer = useCallback(async (id: string, patch: Partial<Omit<Customer, "id">>) => {
    const { data: row, error } = await supabase.from("customers").update(patch).eq("id", id).select().single();
    if (fail(error)) return false;
    upsertLocal("customers", toCustomer(row));
    return true;
  }, []);

  const editRestaurant = useCallback(async (id: string, patch: Partial<Omit<Restaurant, "id">>) => {
    const { data: row, error } = await supabase.from("restaurants").update(patch).eq("id", id).select().single();
    if (fail(error)) return false;
    upsertLocal("restaurants", toRestaurant(row));
    return true;
  }, []);

  const setDriverStatus = useCallback(async (id: string, status: DriverStatus) => {
    await updateDriver(id, { status, last_seen: new Date().toISOString() });
  }, []);

  // نقرأ السائقين من ref عشان دالة التتبع (المحفوظة داخل watchPosition) تشوف آخر حالة دائماً
  const updateDriverLocation = useCallback(async (id: string, lat: number, lng: number) => {
    const current = driversRef.current.find((x) => x.id === id);
    const patch: Record<string, unknown> = { lat, lng, last_seen: new Date().toISOString() };
    if (current?.status === "offline") patch.status = "available";
    // صامت: التتبع يتكرر كثير وما نبي رسائل خطأ مزعجة
    await updateDriver(id, patch, true);
  }, []);

  const removeById = async (table: "drivers" | "customers" | "restaurants", id: string) => {
    if (table === "drivers") {
      // رجّع طلباته النشطة "جديد"
      await supabase.from("orders").update({ driver_id: null }).eq("driver_id", id).in("status", ["assigned", "picked"]);
    }
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (!fail(error)) setData((d) => ({ ...d, [table]: (d[table] as Array<{ id: string }>).filter((x) => x.id !== id) }));
  };

  const removeDriver = useCallback((id: string) => removeById("drivers", id), []);
  const removeCustomer = useCallback((id: string) => removeById("customers", id), []);
  const removeRestaurant = useCallback((id: string) => removeById("restaurants", id), []);

  const addCustomer = useCallback(async (c: Omit<Customer, "id">) => {
    const { data: row, error } = await supabase.from("customers").insert(c).select().single();
    if (fail(error)) return null;
    const created = toCustomer(row);
    upsertLocal("customers", created);
    return created;
  }, []);

  const addRestaurant = useCallback(async (r: Omit<Restaurant, "id">) => {
    const { data: row, error } = await supabase.from("restaurants").insert(r).select().single();
    if (!fail(error)) upsertLocal("restaurants", toRestaurant(row));
  }, []);

  // بيانات تجريبية: مطاعم وعملاء وسائقين فقط (بدون طلبات)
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
    const { restaurants: rs, customers: cs, drivers: ds } = data;
    if (!rs.length || !cs.length || !ds.length) return notify("ناقص", "أضف البيانات التجريبية (مطاعم وعملاء وسائقين) أول.");
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    const menu = ["2 شاورما دجاج + بطاطا", "برجر لحم + بيبسي", "بيتزا وسط مارغريتا", "مجبوس دجاج", "سلطة سيزر + عصير", "4 فلافل + حمص"];
    const rows = Array.from({ length: 60 }, () => {
      const daysAgo = Math.floor(Math.random() * 14);
      const created = new Date(Date.now() - daysAgo * 86400000);
      created.setHours(11 + Math.floor(Math.random() * 12), Math.floor(Math.random() * 60), 0, 0);
      if (created.getTime() > Date.now()) created.setTime(Date.now() - 3600000 * (1 + Math.random() * 3));
      const cancelled = Math.random() < 0.07;
      const c = pick(cs);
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
        delivered_at: cancelled ? null : new Date(created.getTime() + (18 + Math.random() * 35) * 60000).toISOString(),
      };
    });
    const { error } = await supabase.from("orders").insert(rows);
    if (!fail(error)) await reload();
  }, [data, reload]);

  const value = useMemo<Store>(
    () => ({
      ...data,
      ready,
      online,
      myDriverId,
      setMyDriverId,
      reload,
      addOrder,
      setOrderStatus,
      assignDriver,
      unassignDriver,
      editOrder,
      editDriver,
      editCustomer,
      editRestaurant,
      addDriver,
      setDriverStatus,
      updateDriverLocation,
      removeDriver,
      addCustomer,
      removeCustomer,
      addRestaurant,
      removeRestaurant,
      addDemoData,
      addDemoOrders,
    }),
    [data, ready, online, myDriverId, setMyDriverId, reload, updateDriverLocation, addDemoData, addDemoOrders]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside DataProvider");
  return s;
}
