import { labels, t } from "./i18n";
// ذكاء التشغيل: توقع التأخير، مؤشر صحة الشركة، كشف الأداء غير الطبيعي،
// الأرباح والعمولات، وأفضل مسار للسائق. كل الحسابات محلية وسريعة.
import type { AppData, Company, Customer, Driver, Order, Restaurant } from "./types";
import { distanceKm, driverRatings, driverSpeed, etaMinutes, minutesSince, rankDrivers, STALE_LOCATION_MS } from "./utils";

const DAY = 86400000;
const PREP_MIN = 10; // متوسط تجهيز الطلب بالمطعم
const active = (o: Order) => o.status === "new" || o.status === "assigned" || o.status === "picked";

export function destinationOf(o: Order, customers: Customer[]) {
  if (o.lat != null && o.lng != null) return { lat: o.lat, lng: o.lng };
  const c = customers.find((x) => x.id === o.customerId);
  return c?.lat != null && c?.lng != null ? { lat: c.lat, lng: c.lng } : null;
}

const fresh = (d?: Driver) => !!d && Date.now() - d.lastSeen < STALE_LOCATION_MS;

/** متوسط "آخر مشوار" (من الاستلام للتسليم) بالدقائق */
function avgLastLeg(orders: Order[]) {
  const legs = orders
    .filter((o) => o.status === "delivered" && o.pickedAt && o.deliveredAt && o.createdAt > Date.now() - 30 * DAY)
    .map((o) => (o.deliveredAt! - o.pickedAt!) / 60000)
    .filter((m) => m > 0 && m < 120);
  return legs.length ? legs.reduce((a, b) => a + b, 0) / legs.length : 15;
}

// ===== توقع التأخير =====
export type DelayRisk = {
  order: Order;
  elapsed: number;
  expectedTotal: number; // الدقائق المتوقعة من الإنشاء للتسليم
  remaining: number;
  level: "late" | "high" | "medium" | "ok";
  reason: string;
};

export function predictDelay(o: Order, data: Pick<AppData, "orders" | "drivers" | "restaurants" | "customers" | "ratings">, sla: number): DelayRisk {
  const elapsed = minutesSince(o.createdAt);
  const rest = data.restaurants.find((r) => r.id === o.restaurantId);
  const dest = destinationOf(o, data.customers);
  const driver = data.drivers.find((d) => d.id === o.driverId);
  const leg = avgLastLeg(data.orders);
  const trip = rest && dest ? etaMinutes(distanceKm(rest.lat, rest.lng, dest.lat, dest.lng)) : leg;
  let remaining = 0;
  let reason = "";

  if (o.status === "new") {
    const best = rankDrivers(data.drivers, data.orders, rest, undefined, data.ratings)[0];
    const toRest = best?.km != null ? etaMinutes(best.km) : 12;
    remaining = 3 + Math.max(toRest, PREP_MIN) + trip;
    reason = best ? "بانتظار تعيين سائق" : "ما فيه سائق متاح";
    if (!best) remaining += 15;
  } else if (o.status === "assigned") {
    const toRest = rest && fresh(driver) ? etaMinutes(distanceKm(driver!.lat, driver!.lng, rest.lat, rest.lng)) : 10;
    const queue = data.orders.filter((x) => x.driverId === o.driverId && x.id !== o.id && x.status === "picked").length;
    remaining = Math.max(toRest, PREP_MIN - Math.min(PREP_MIN, elapsed)) + trip + queue * 8;
    reason = queue ? `السائق عنده ${queue} طلب قبله` : !o.acceptedAt ? "السائق ما قبل الطلب للحين" : "السائق رايح للمطعم";
    if (!o.acceptedAt) remaining += 3;
  } else if (o.status === "picked") {
    const sincePick = o.pickedAt ? minutesSince(o.pickedAt) : 0;
    remaining = dest && fresh(driver) ? etaMinutes(distanceKm(driver!.lat, driver!.lng, dest.lat, dest.lng)) : Math.max(2, leg - sincePick);
    reason = "في الطريق للعميل";
  }

  const expectedTotal = Math.round(elapsed + remaining);
  const level = !active(o) ? "ok" : elapsed >= sla ? "late" : expectedTotal > sla ? "high" : expectedTotal > sla * 0.8 ? "medium" : "ok";
  if (level === "high" && o.status !== "picked") reason += " — متوقع يتأخر";
  return { order: o, elapsed, expectedTotal, remaining: Math.round(remaining), level, reason };
}

export function atRiskOrders(data: AppData, sla: number) {
  const rank = { late: 0, high: 1, medium: 2, ok: 3 };
  return data.orders
    .filter(active)
    .map((o) => predictDelay(o, data, sla))
    .filter((r) => r.level !== "ok")
    .sort((a, b) => rank[a.level] - rank[b.level] || b.expectedTotal - a.expectedTotal);
}

// ===== مؤشر صحة الشركة =====
export type HealthPart = { key: string; label: string; value: string; score: number; weight: number };
export type Health = { score: number; grade: string; color: string; parts: HealthPart[]; tips: string[] };

export function companyHealth(data: AppData, company: Company, days = 7): Health {
  const since = Date.now() - days * DAY;
  const recent = data.orders.filter((o) => o.createdAt >= since);
  const delivered = recent.filter((o) => o.status === "delivered" && o.deliveredAt);
  const cancelled = recent.filter((o) => o.status === "cancelled");
  const closed = delivered.length + cancelled.length;

  const onTime = delivered.length ? delivered.filter((o) => (o.deliveredAt! - o.createdAt) / 60000 <= company.slaMinutes).length / delivered.length : 1;
  const cancelRate = closed ? cancelled.length / closed : 0;
  const workingDrivers = new Set(delivered.map((o) => o.driverId).filter(Boolean)).size || 1;
  const perDriverDay = delivered.length / workingDrivers / days;
  const ratings = data.ratings.filter((r) => r.createdAt >= since);
  const avgStars = ratings.length ? ratings.reduce((a, r) => a + (r.driverStars + r.serviceStars) / 2, 0) / ratings.length : null;
  const complaints = data.complaints.filter((c) => c.createdAt >= since).length;
  const complaintRate = recent.length ? complaints / recent.length : 0;

  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const parts: HealthPart[] = [
    { key: "ontime", label: "الالتزام بالوقت", value: `${Math.round(onTime * 100)}%`, score: clamp((onTime - 0.5) / 0.45), weight: 35 },
    { key: "cancel", label: "الطلبات الملغاة", value: `${Math.round(cancelRate * 100)}%`, score: clamp(1 - cancelRate / 0.15), weight: 20 },
    { key: "productivity", label: "إنتاجية السائقين", value: `${perDriverDay.toFixed(1)} طلب/يوم`, score: clamp(perDriverDay / 12), weight: 20 },
    {
      key: "satisfaction",
      label: "رضا العملاء",
      value: avgStars != null ? `${avgStars.toFixed(1)}★ · ${complaints} شكوى` : `${complaints} شكوى`,
      score: clamp((avgStars != null ? (avgStars - 2.5) / 2.3 : 0.8) - complaintRate * 3),
      weight: 25,
    },
  ];
  const score = recent.length ? Math.round(parts.reduce((a, p) => a + p.score * p.weight, 0)) : 0;
  const grade = !recent.length ? "ما فيه بيانات" : score >= 85 ? "ممتاز" : score >= 70 ? "جيد" : score >= 50 ? "يحتاج تحسين" : "حرج";
  const color = !recent.length ? "#64748B" : score >= 85 ? "#16A34A" : score >= 70 ? "#0E7490" : score >= 50 ? "#D97706" : "#DC2626";

  const tips: string[] = [];
  if (onTime < 0.85 && delivered.length) tips.push(`${Math.round((1 - onTime) * 100)}% من الطلبات تأخرت عن ${company.slaMinutes} دقيقة. فعّل التوزيع التلقائي أو زد السائقين وقت الذروة.`);
  if (cancelRate > 0.08) tips.push("نسبة الإلغاء عالية. راجع أسباب الإلغاء في التقارير.");
  if (perDriverDay < 5 && delivered.length) tips.push("إنتاجية السائقين منخفضة؛ ممكن عدد السائقين أكثر من الحاجة.");
  if (avgStars != null && avgStars < 4) tips.push("تقييم العملاء أقل من 4. تابع الشكاوى والسائقين ذوي التقييم المنخفض.");
  return { score, grade, color, parts, tips };
}

// ===== كشف الأداء غير الطبيعي =====
export type Anomaly = { severity: "high" | "medium"; title: string; detail: string; driverId?: string };

export function detectAnomalies(data: AppData, company: Company): Anomaly[] {
  const out: Anomaly[] = [];
  const now = Date.now();
  const week = data.orders.filter((o) => o.createdAt >= now - 7 * DAY);
  const before = data.orders.filter((o) => o.createdAt < now - 7 * DAY && o.createdAt >= now - 37 * DAY);
  const speedWeek = driverSpeed(week);
  const speedBefore = driverSpeed(before);
  const stars = driverRatings(data.ratings.filter((r) => r.createdAt >= now - 30 * DAY));

  for (const d of data.drivers) {
    const w = speedWeek.get(d.id);
    const b = speedBefore.get(d.id);
    if (w != null && b != null && w > b * 1.35 && w - b > 6) {
      out.push({ severity: "medium", driverId: d.id, title: `${d.name}: صار أبطأ`, detail: `متوسط التوصيل ${Math.round(w)} د هالأسبوع مقابل ${Math.round(b)} د قبل.` });
    }
    const rejects = data.events.filter((e) => e.type === "rejected" && e.driverId === d.id && e.createdAt >= now - 7 * DAY).length;
    if (rejects >= 3) out.push({ severity: "high", driverId: d.id, title: `${d.name}: رفض ${rejects} طلبات`, detail: "خلال آخر 7 أيام." });
    const r = stars.get(d.id);
    if (r != null && r < 3.5) out.push({ severity: "high", driverId: d.id, title: `${d.name}: تقييم منخفض`, detail: `متوسط ${r.toFixed(1)} من 5 آخر 30 يوم.` });
    const points = data.violations.filter((v) => v.driverId === d.id && v.createdAt >= now - 30 * DAY).reduce((a, v) => a + v.points, 0);
    if (points >= 5) out.push({ severity: "high", driverId: d.id, title: `${d.name}: ${points} نقاط مخالفات`, detail: "آخر 30 يوم." });
    // متصل وما يتحرك: موقعه ثابت وقديم وعنده طلب قيد التوصيل
    const picked = data.orders.find((o) => o.driverId === d.id && o.status === "picked");
    if (picked && now - d.lastSeen > 15 * 60000) {
      out.push({ severity: "medium", driverId: d.id, title: `${d.name}: موقعه ما تحدّث`, detail: `آخر تحديث قبل ${minutesSince(d.lastSeen)} د وهو يوصل طلب #${picked.number}.` });
    }
  }

  // على مستوى الشركة: اليوم مقارنة بمتوسط نفس اليوم بالأسابيع السابقة
  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  const hourNow = new Date().getHours() + new Date().getMinutes() / 60;
  const today = data.orders.filter((o) => o.createdAt >= startToday.getTime());
  const sameDays = [1, 2, 3, 4].map((w) => {
    const s = startToday.getTime() - w * 7 * DAY;
    return data.orders.filter((o) => o.createdAt >= s && o.createdAt < s + hourNow * 3600000).length;
  });
  const usual = sameDays.reduce((a, b) => a + b, 0) / sameDays.length;
  if (usual >= 8 && today.length < usual * 0.6) {
    out.push({ severity: "medium", title: "الطلبات اليوم أقل من العادة", detail: `${today.length} طلب لحد الحين مقابل ${Math.round(usual)} عادة بنفس الوقت.` });
  } else if (usual >= 5 && today.length > usual * 1.5) {
    out.push({ severity: "medium", title: "ضغط أعلى من العادة اليوم", detail: `${today.length} طلب مقابل ${Math.round(usual)} عادة. جهّز سائقين إضافيين.` });
  }
  const cancelToday = today.filter((o) => o.status === "cancelled").length;
  if (today.length >= 6 && cancelToday / today.length > 0.15) {
    out.push({ severity: "high", title: "إلغاءات كثيرة اليوم", detail: `${cancelToday} من ${today.length} طلب انلغت.` });
  }
  const late = data.orders.filter((o) => active(o) && minutesSince(o.createdAt) >= company.slaMinutes).length;
  if (late >= 3) out.push({ severity: "high", title: `${late} طلبات متأخرة الحين`, detail: "افتح غرفة العمليات لإعادة التوزيع." });
  const waiting = data.orders.filter((o) => o.status === "new").length;
  const free = data.drivers.filter((d) => d.status === "available").length;
  if (waiting >= 3 && free === 0) out.push({ severity: "high", title: "طلبات بانتظار وما فيه سائق متاح", detail: `${waiting} طلب جديد بدون سائق.` });

  return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1));
}

// ===== الأرباح والعمولات =====
export type EarningRow = {
  driver: Driver;
  deliveries: number;
  fees: number; // رسوم التوصيل المحصّلة
  sharePct: number;
  driverEarning: number; // نصيب السائق
  companyFromFees: number;
  violationPoints: number;
};
export type EarningsSummary = {
  rows: EarningRow[];
  totalFees: number;
  totalDriver: number;
  companyFromFees: number;
  restaurantCommission: number; // عمولة الشركة من المطاعم
  companyNet: number;
  byRestaurant: { restaurant: Restaurant; orders: number; sales: number; pct: number; commission: number }[];
};

export function earnings(data: AppData, company: Company, from: number, to = Date.now()): EarningsSummary {
  const delivered = data.orders.filter((o) => o.status === "delivered" && (o.deliveredAt ?? o.createdAt) >= from && (o.deliveredAt ?? o.createdAt) < to);
  const rows: EarningRow[] = data.drivers.map((d) => {
    const mine = delivered.filter((o) => o.driverId === d.id);
    const fees = mine.reduce((a, o) => a + o.deliveryFee, 0);
    const sharePct = d.commissionPct ?? company.driverSharePct;
    const driverEarning = (fees * sharePct) / 100;
    const violationPoints = data.violations.filter((v) => v.driverId === d.id && v.createdAt >= from && v.createdAt < to).reduce((a, v) => a + v.points, 0);
    return { driver: d, deliveries: mine.length, fees, sharePct, driverEarning, companyFromFees: fees - driverEarning, violationPoints };
  });
  const byRestaurant = data.restaurants
    .map((r) => {
      const mine = delivered.filter((o) => o.restaurantId === r.id);
      const sales = mine.reduce((a, o) => a + o.amount, 0);
      const pct = r.commissionPct ?? company.restaurantCommissionPct;
      return { restaurant: r, orders: mine.length, sales, pct, commission: (sales * pct) / 100 };
    })
    .filter((x) => x.orders > 0)
    .sort((a, b) => b.sales - a.sales);
  const totalFees = rows.reduce((a, r) => a + r.fees, 0);
  const totalDriver = rows.reduce((a, r) => a + r.driverEarning, 0);
  const restaurantCommission = byRestaurant.reduce((a, r) => a + r.commission, 0);
  return {
    rows: rows.sort((a, b) => b.fees - a.fees),
    totalFees,
    totalDriver,
    companyFromFees: totalFees - totalDriver,
    restaurantCommission,
    companyNet: totalFees - totalDriver + restaurantCommission,
    byRestaurant,
  };
}

// ===== أفضل مسار للسائق =====
export type Stop = { kind: "pickup" | "dropoff"; order: Order; lat: number; lng: number; label: string; km: number };

/**
 * يرتب محطات السائق (استلام من المطاعم ثم تسليم للعملاء) بأقصر مسار تقريبي:
 * كل مرة يروح لأقرب محطة مسموحة (ما يسلّم طلب قبل ما يستلمه).
 */
export function bestRoute(driver: Driver, data: Pick<AppData, "orders" | "restaurants" | "customers">): { stops: Stop[]; totalKm: number; minutes: number; mapsUrl: string } {
  const mine = data.orders.filter((o) => o.driverId === driver.id && (o.status === "assigned" || o.status === "picked"));
  const pending: Omit<Stop, "km">[] = [];
  for (const o of mine) {
    const r = data.restaurants.find((x) => x.id === o.restaurantId);
    const dest = destinationOf(o, data.customers);
    const cust = data.customers.find((c) => c.id === o.customerId);
    if (o.status === "assigned" && r) pending.push({ kind: "pickup", order: o, lat: r.lat, lng: r.lng, label: t("stop_pickup", { n: o.number, x: r.name }) });
    if (dest) pending.push({ kind: "dropoff", order: o, lat: dest.lat, lng: dest.lng, label: t("stop_dropoff", { n: o.number, x: cust?.name ?? t("customer") }) });
  }
  const stops: Stop[] = [];
  let cur = { lat: driver.lat, lng: driver.lng };
  const picked = new Set(mine.filter((o) => o.status === "picked").map((o) => o.id));
  let total = 0;
  while (pending.length) {
    let bestI = -1;
    let bestKm = Infinity;
    pending.forEach((p, i) => {
      if (p.kind === "dropoff" && !picked.has(p.order.id) && pending.some((q) => q.kind === "pickup" && q.order.id === p.order.id)) return;
      const km = distanceKm(cur.lat, cur.lng, p.lat, p.lng);
      if (km < bestKm) {
        bestKm = km;
        bestI = i;
      }
    });
    if (bestI < 0) break;
    const [p] = pending.splice(bestI, 1);
    if (p.kind === "pickup") picked.add(p.order.id);
    total += bestKm;
    stops.push({ ...p, km: bestKm });
    cur = { lat: p.lat, lng: p.lng };
  }
  const pts = stops.map((x) => `${x.lat},${x.lng}`);
  const mapsUrl = pts.length
    ? `https://www.google.com/maps/dir/?api=1&origin=${driver.lat},${driver.lng}&destination=${pts[pts.length - 1]}` +
      (pts.length > 1 ? `&waypoints=${encodeURIComponent(pts.slice(0, -1).join("|"))}` : "") +
      "&travelmode=driving"
    : "";
  return { stops, totalKm: total, minutes: stops.length ? Math.round((total / 30) * 60 + stops.length * 3) : 0, mapsUrl };
}

// ===== المساعد الذكي =====
export type Insight = { icon: string; text: string; action?: { label: string; href: string } };

export function managementInsights(data: AppData, company: Company): Insight[] {
  const out: Insight[] = [];
  const health = companyHealth(data, company);
  if (health.score) out.push({ icon: "❤️", text: `مؤشر صحة الشركة ${health.score}/100 (${health.grade}).`, action: { label: "غرفة العمليات", href: "/ops" } });
  const risk = atRiskOrders(data, company.slaMinutes);
  const late = risk.filter((r) => r.level === "late").length;
  const high = risk.filter((r) => r.level === "high").length;
  if (late || high) out.push({ icon: "⏰", text: `${late} طلب متأخر و${high} طلب متوقع يتأخر.`, action: { label: "شوفها", href: "/ops" } });
  const waiting = data.orders.filter((o) => o.status === "new").length;
  if (waiting) out.push({ icon: "📦", text: `${waiting} طلب بانتظار سائق. التوزيع الذكي يقدر يوزعها بضغطة.`, action: { label: "وزّع", href: "/ops" } });
  const open = data.complaints.filter((c) => c.status !== "resolved").length;
  if (open) out.push({ icon: "📣", text: `${open} شكوى مفتوحة.`, action: { label: "الشكاوى", href: "/complaints" } });
  for (const a of detectAnomalies(data, company).slice(0, 4)) out.push({ icon: a.severity === "high" ? "🚨" : "⚠️", text: `${a.title} — ${a.detail}`, action: a.driverId ? { label: "السائق", href: `/driver/${a.driverId}` } : undefined });
  health.tips.forEach((t) => out.push({ icon: "💡", text: t }));

  // أوقات الذروة: أكثر ساعة فيها طلبات آخر 14 يوم
  const hours = new Array(24).fill(0);
  data.orders.filter((o) => o.createdAt >= Date.now() - 14 * DAY).forEach((o) => hours[new Date(o.createdAt).getHours()]++);
  const peak = hours.indexOf(Math.max(...hours));
  if (hours[peak] >= 5) out.push({ icon: "📈", text: `ساعة الذروة ${peak}:00–${peak + 1}:00. خل أكثر السائقين متصلين هالوقت.` });

  const best = earnings(data, company, Date.now() - 7 * DAY).rows.filter((r) => r.deliveries > 0)[0];
  if (best) out.push({ icon: "🏆", text: `أفضل سائق هالأسبوع: ${best.driver.name} (${best.deliveries} توصيلة).` });
  if (!out.length) out.push({ icon: "✅", text: "كل شي تمام. ما فيه شي يحتاج انتباهك الحين." });
  return out;
}

const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

/** أسئلة الإدارة بلغة عادية — يفهم كلمات مفتاحية ويجاوب من البيانات */
export function askAssistant(question: string, data: AppData, company: Company): string {
  const q = question.trim().toLowerCase();
  const fmt = (n: number) => `${n.toFixed(3)} د.ك`;
  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  const range = has(q, "اليوم") ? startToday.getTime() : has(q, "شهر") ? Date.now() - 30 * DAY : Date.now() - 7 * DAY;
  const rangeLabel = has(q, "اليوم") ? "اليوم" : has(q, "شهر") ? "آخر 30 يوم" : "آخر 7 أيام";
  const inRange = data.orders.filter((o) => o.createdAt >= range);

  if (has(q, "صحة", "وضع الشركة", "تقييم الشركة", "مؤشر")) {
    const h = companyHealth(data, company);
    return `مؤشر الصحة ${h.score}/100 (${h.grade}).\n` + h.parts.map((p) => `• ${p.label}: ${p.value}`).join("\n") + (h.tips.length ? "\n\nتوصيات:\n" + h.tips.map((t) => "• " + t).join("\n") : "");
  }
  if (has(q, "متأخر", "تأخير", "تأخر")) {
    const r = atRiskOrders(data, company.slaMinutes);
    if (!r.length) return "ما فيه طلبات متأخرة أو متوقع تتأخر الحين 👌";
    return r
      .slice(0, 8)
      .map((x) => `• #${x.order.number}: ${x.level === "late" ? "متأخر" : "متوقع يتأخر"} — مضى ${x.elapsed} د، المتوقع ${x.expectedTotal} د (${x.reason})`)
      .join("\n");
  }
  if (has(q, "أرباح", "ربح", "دخل", "عمول", "فلوس", "مبيعات")) {
    const e = earnings(data, company, range);
    return (
      `${rangeLabel}:\n• رسوم التوصيل: ${fmt(e.totalFees)}\n• نصيب السائقين: ${fmt(e.totalDriver)}\n• للشركة من الرسوم: ${fmt(e.companyFromFees)}\n• عمولة المطاعم: ${fmt(e.restaurantCommission)}\n• صافي الشركة: ${fmt(e.companyNet)}`
    );
  }
  if (has(q, "أفضل سائق", "احسن سائق", "أحسن سائق", "أنشط")) {
    const rows = earnings(data, company, range).rows.filter((r) => r.deliveries);
    const speed = driverSpeed(inRange);
    if (!rows.length) return `ما فيه توصيلات ${rangeLabel}.`;
    return rows
      .slice(0, 5)
      .map((r, i) => `${i + 1}. ${r.driver.name}: ${r.deliveries} توصيلة${speed.get(r.driver.id) ? ` · متوسط ${Math.round(speed.get(r.driver.id)!)} د` : ""}`)
      .join("\n");
  }
  if (has(q, "مين يوصل", "أنسب سائق", "انسب سائق", "مين أعين", "اختار سائق")) {
    const ranked = rankDrivers(data.drivers, data.orders, undefined, undefined, data.ratings).slice(0, 3);
    if (!ranked.length) return "ما فيه سائق متصل الحين.";
    return "الأنسب الحين:\n" + ranked.map((r, i) => `${i + 1}. ${r.driver.name} — ${r.activeCount} طلب نشط${r.reasons.length ? " · " + r.reasons.join("، ") : ""}`).join("\n");
  }
  if (has(q, "شكو", "شكاوى")) {
    const open = data.complaints.filter((c) => c.status !== "resolved");
    const byCat = new Map<string, number>();
    data.complaints.filter((c) => c.createdAt >= range).forEach((c) => byCat.set(c.category, (byCat.get(c.category) ?? 0) + 1));
    return `${open.length} شكوى مفتوحة.\n${rangeLabel}: ` + ([...byCat].map(([k, v]) => `${complaintCategory[k] ?? k} ${v}`).join("، ") || "ما فيه شكاوى");
  }
  if (has(q, "إلغاء", "ملغي", "الغاء")) {
    const c = inRange.filter((o) => o.status === "cancelled");
    const reasons = new Map<string, number>();
    c.forEach((o) => reasons.set(o.cancelReason || "بدون سبب", (reasons.get(o.cancelReason || "بدون سبب") ?? 0) + 1));
    return `${c.length} طلب ملغي ${rangeLabel} من ${inRange.length}.` + (reasons.size ? "\nالأسباب: " + [...reasons].map(([k, v]) => `${k} (${v})`).join("، ") : "");
  }
  if (has(q, "مخالف")) {
    const v = data.violations.filter((x) => x.createdAt >= range);
    const per = new Map<string, number>();
    v.forEach((x) => per.set(x.driverId, (per.get(x.driverId) ?? 0) + x.points));
    return `${v.length} مخالفة ${rangeLabel}.\n` + [...per].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, p]) => `• ${data.drivers.find((d) => d.id === id)?.name ?? "؟"}: ${p} نقطة`).join("\n");
  }
  if (has(q, "غير طبيعي", "مشاكل", "تنبيه", "شذوذ", "شنو الوضع", "ملخص")) {
    const a = detectAnomalies(data, company);
    const ins = managementInsights(data, company);
    return (a.length ? a.map((x) => `• ${x.title}: ${x.detail}`).join("\n") : "ما فيه أداء غير طبيعي.") + "\n\n" + ins.slice(0, 4).map((i) => `${i.icon} ${i.text}`).join("\n");
  }
  if (has(q, "طلب", "كم")) {
    const d = inRange.filter((o) => o.status === "delivered");
    const avg = d.filter((o) => o.deliveredAt).map((o) => (o.deliveredAt! - o.createdAt) / 60000);
    return `${rangeLabel}: ${inRange.length} طلب، ${d.length} تم تسليمه، ${inRange.filter(active).length} نشط.` + (avg.length ? `\nمتوسط التوصيل ${Math.round(avg.reduce((a, b) => a + b, 0) / avg.length)} دقيقة.` : "");
  }
  return "جرّب تسأل: «شنو وضع الشركة؟»، «الطلبات المتأخرة»، «أرباح الشهر»، «أفضل سائق هالأسبوع»، «مين أنسب سائق؟»، «الشكاوى»، «الإلغاءات اليوم»، «المخالفات».";
}

export const complaintCategory: Record<string, string> = {
  late: "تأخير",
  driver: "السائق",
  order: "الطلب",
  payment: "الدفع",
  other: "أخرى",
};

export const violationType: Record<string, string> = labels({
  late: "vt_late",
  rejected: "vt_rejected",
  complaint: "vt_complaint",
  low_rating: "vt_low_rating",
  manual: "vt_manual",
});

export const eventLabel: Record<string, string> = labels({
  created: "ev_created",
  assigned: "ev_assigned",
  accepted: "ev_accepted",
  rejected: "ev_rejected",
  unassigned: "ev_unassigned",
  picked: "ev_picked",
  delivered: "ev_delivered",
  cancelled: "ev_cancelled",
  reopened: "ev_reopened",
});
