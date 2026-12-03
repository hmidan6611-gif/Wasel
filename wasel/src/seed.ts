import type { AppData, Order, OrderStatus } from "./types";

// بيانات تجريبية حول مدينة الكويت — احذفها من الإعدادات (زر "مسح البيانات") عند البدء الفعلي
export function makeSeed(): AppData {
  const now = Date.now();
  const H = 3600000;

  const restaurants = [
    { id: "r1", name: "مطعم درة الشام", phone: "50000001", address: "السالمية، شارع سالم المبارك", lat: 29.3375, lng: 48.0763 },
    { id: "r2", name: "برجر الخليج", phone: "50000002", address: "حولي، شارع تونس", lat: 29.3405, lng: 48.0285 },
    { id: "r3", name: "مشويات الديرة", phone: "50000003", address: "الشرق، شارع الخليج", lat: 29.3797, lng: 47.9855 },
  ];

  const customers = [
    { id: "c1", name: "أحمد العنزي", phone: "60000001", address: "الجابرية، ق 3، ش 5، م 12" },
    { id: "c2", name: "سارة المطيري", phone: "60000002", address: "السالمية، ق 10، ش 2، م 7" },
    { id: "c3", name: "محمد الرشيدي", phone: "60000003", address: "مشرف، ق 1، ش 14، م 3" },
    { id: "c4", name: "نورة الشمري", phone: "60000004", address: "الرميثية، ق 6، ش 61، م 20" },
  ];

  const drivers = [
    { id: "d1", name: "فهد السائق", phone: "55000001", vehicle: "دراجة نارية", status: "busy" as const, lat: 29.345, lng: 48.05, lastSeen: now - 2 * 60000 },
    { id: "d2", name: "خالد", phone: "55000002", vehicle: "سيارة", status: "available" as const, lat: 29.36, lng: 47.99, lastSeen: now - 5 * 60000 },
    { id: "d3", name: "يوسف", phone: "55000003", vehicle: "دراجة نارية", status: "available" as const, lat: 29.325, lng: 48.06, lastSeen: now - 60000 },
    { id: "d4", name: "عبدالله", phone: "55000004", vehicle: "سيارة", status: "offline" as const, lat: 29.31, lng: 48.0, lastSeen: now - 5 * H },
  ];

  const items = ["2 شاورما + بطاطا", "وجبة برجر دبل", "مشاوي مشكلة لشخصين", "فلافل + حمص", "بيتزا كبيرة", "3 وجبات عائلية"];
  const orders: Order[] = [];
  let n = 1001;
  // طلبات الأيام الماضية للتقارير
  for (let day = 13; day >= 1; day--) {
    const count = 3 + ((day * 7) % 5);
    for (let i = 0; i < count; i++) {
      const created = now - day * 24 * H + i * 1.5 * H;
      const cancelled = (day + i) % 9 === 0;
      const status: OrderStatus = cancelled ? "cancelled" : "delivered";
      orders.push({
        id: `o${n}`,
        number: n++,
        customerId: customers[(day + i) % customers.length].id,
        restaurantId: restaurants[(day * 2 + i) % restaurants.length].id,
        driverId: cancelled ? undefined : drivers[(day + i) % 3].id,
        items: items[(day + i) % items.length],
        amount: 3 + ((day * 13 + i * 7) % 12) + 0.5,
        deliveryFee: 1,
        paymentMethod: "cash",
        address: customers[(day + i) % customers.length].address,
        status,
        createdAt: created,
        updatedAt: created + (25 + ((day + i) % 20)) * 60000,
        deliveredAt: cancelled ? undefined : created + (25 + ((day + i) % 20)) * 60000,
      });
    }
  }
  // طلبات اليوم
  const today: Array<[OrderStatus, string | undefined, number]> = [
    ["delivered", "d2", 4],
    ["delivered", "d3", 3],
    ["picked", "d1", 0.6],
    ["assigned", "d1", 0.3],
    ["new", undefined, 0.15],
    ["new", undefined, 0.05],
  ];
  today.forEach(([status, driverId, hoursAgo], i) => {
    const created = now - hoursAgo * H;
    orders.push({
      id: `o${n}`,
      number: n++,
      customerId: customers[i % customers.length].id,
      restaurantId: restaurants[i % restaurants.length].id,
      driverId,
      items: items[i % items.length],
      amount: 4.5 + i * 1.25,
      deliveryFee: 1,
      paymentMethod: "cash",
      address: customers[i % customers.length].address,
      status,
      createdAt: created,
      updatedAt: status === "delivered" ? created + 30 * 60000 : created,
      deliveredAt: status === "delivered" ? created + 30 * 60000 : undefined,
    });
  });

  return { orders, drivers, customers, restaurants, ratings: [], complaints: [], violations: [], events: [], nextOrderNumber: n };
}
