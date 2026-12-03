import { labels, t, trDeep, tr } from "./i18n";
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
    reason = best ? tr("بانتظار تعيين سائق") : tr("ما فيه سائق متاح");
    if (!best) remaining += 15;
  } else if (o.status === "assigned") {
    const toRest = rest && fresh(driver) ? etaMinutes(distanceKm(driver!.lat, driver!.lng, rest.lat, rest.lng)) : 10;
    const queue = data.orders.filter((x) => x.driverId === o.driverId && x.id !== o.id && x.status === "picked").length;
    remaining = Math.max(toRest, PREP_MIN - Math.min(PREP_MIN, elapsed)) + trip + queue * 8;
    reason = queue ? tr("السائق عنده {0} طلب قبله", queue) : !o.acceptedAt ? tr("السائق ما قبل الطلب للحين") : tr("السائق رايح للمطعم");
    if (!o.acceptedAt) remaining += 3;
  } else if (o.status === "picked") {
    const sincePick = o.pickedAt ? minutesSince(o.pickedAt) : 0;
    remaining = dest && fresh(driver) ? etaMinutes(distanceKm(driver!.lat, driver!.lng, dest.lat, dest.lng)) : Math.max(2, leg - sincePick);
    reason = tr("في الطريق للعميل");
  }

  const expectedTotal = Math.round(elapsed + remaining);
  const level = !active(o) ? "ok" : elapsed >= sla ? "late" : expectedTotal > sla ? "high" : expectedTotal > sla * 0.8 ? "medium" : "ok";
  if (level === "high" && o.status !== "picked") reason += tr(" — متوقع يتأخر");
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
    { key: "ontime", label: tr("الالتزام بالوقت"), value: `${Math.round(onTime * 100)}%`, score: clamp((onTime - 0.5) / 0.45), weight: 35 },
    { key: "cancel", label: tr("الطلبات الملغاة"), value: `${Math.round(cancelRate * 100)}%`, score: clamp(1 - cancelRate / 0.15), weight: 20 },
    { key: "productivity", label: tr("إنتاجية السائقين"), value: tr("{0} طلب/يوم", perDriverDay.toFixed(1)), score: clamp(perDriverDay / 12), weight: 20 },
    {
      key: "satisfaction",
      label: tr("رضا العملاء"),
      value: avgStars != null ? tr("{0}★ · {1} شكوى", avgStars.toFixed(1), complaints) : tr("{0} شكوى", complaints),
      score: clamp((avgStars != null ? (avgStars - 2.5) / 2.3 : 0.8) - complaintRate * 3),
      weight: 25,
    },
  ];
  const score = recent.length ? Math.round(parts.reduce((a, p) => a + p.score * p.weight, 0)) : 0;
  const grade = !recent.length ? tr("ما فيه بيانات") : score >= 85 ? tr("ممتاز") : score >= 70 ? tr("جيد") : score >= 50 ? tr("يحتاج تحسين") : tr("حرج");
  const color = !recent.length ? "#64748B" : score >= 85 ? "#16A34A" : score >= 70 ? "#0F6B6E" : score >= 50 ? "#D97706" : "#DC2626";

  const tips: string[] = [];
  if (onTime < 0.85 && delivered.length) tips.push(tr("{0}% من الطلبات تأخرت عن {1} دقيقة. فعّل التوزيع التلقائي أو زد السائقين وقت الذروة.", Math.round((1 - onTime) * 100), company.slaMinutes));
  if (cancelRate > 0.08) tips.push(tr("نسبة الإلغاء عالية. راجع أسباب الإلغاء في التقارير."));
  if (perDriverDay < 5 && delivered.length) tips.push(tr("إنتاجية السائقين منخفضة؛ ممكن عدد السائقين أكثر من الحاجة."));
  if (avgStars != null && avgStars < 4) tips.push(tr("تقييم العملاء أقل من 4. تابع الشكاوى والسائقين ذوي التقييم المنخفض."));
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
      out.push({ severity: "medium", driverId: d.id, title: tr("{0}: صار أبطأ", d.name), detail: tr("متوسط التوصيل {0} د هالأسبوع مقابل {1} د قبل.", Math.round(w), Math.round(b)) });
    }
    const rejects = data.events.filter((e) => e.type === "rejected" && e.driverId === d.id && e.createdAt >= now - 7 * DAY).length;
    if (rejects >= 3) out.push({ severity: "high", driverId: d.id, title: tr("{0}: رفض {1} طلبات", d.name, rejects), detail: tr("خلال آخر 7 أيام.") });
    const r = stars.get(d.id);
    if (r != null && r < 3.5) out.push({ severity: "high", driverId: d.id, title: tr("{0}: تقييم منخفض", d.name), detail: tr("متوسط {0} من 5 آخر 30 يوم.", r.toFixed(1)) });
    const points = data.violations.filter((v) => v.driverId === d.id && v.createdAt >= now - 30 * DAY).reduce((a, v) => a + v.points, 0);
    if (points >= 5) out.push({ severity: "high", driverId: d.id, title: tr("{0}: {1} نقاط مخالفات", d.name, points), detail: tr("آخر 30 يوم.") });
    // متصل وما يتحرك: موقعه ثابت وقديم وعنده طلب قيد التوصيل
    const picked = data.orders.find((o) => o.driverId === d.id && o.status === "picked");
    if (picked && now - d.lastSeen > 15 * 60000) {
      out.push({ severity: "medium", driverId: d.id, title: tr("{0}: موقعه ما تحدّث", d.name), detail: tr("آخر تحديث قبل {0} د وهو يوصل طلب #{1}.", minutesSince(d.lastSeen), picked.number) });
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
    out.push({ severity: "medium", title: tr("الطلبات اليوم أقل من العادة"), detail: tr("{0} طلب لحد الحين مقابل {1} عادة بنفس الوقت.", today.length, Math.round(usual)) });
  } else if (usual >= 5 && today.length > usual * 1.5) {
    out.push({ severity: "medium", title: tr("ضغط أعلى من العادة اليوم"), detail: tr("{0} طلب مقابل {1} عادة. جهّز سائقين إضافيين.", today.length, Math.round(usual)) });
  }
  const cancelToday = today.filter((o) => o.status === "cancelled").length;
  if (today.length >= 6 && cancelToday / today.length > 0.15) {
    out.push({ severity: "high", title: tr("إلغاءات كثيرة اليوم"), detail: tr("{0} من {1} طلب انلغت.", cancelToday, today.length) });
  }
  const late = data.orders.filter((o) => active(o) && minutesSince(o.createdAt) >= company.slaMinutes).length;
  if (late >= 3) out.push({ severity: "high", title: tr("{0} طلبات متأخرة الحين", late), detail: tr("افتح غرفة العمليات لإعادة التوزيع.") });
  const waiting = data.orders.filter((o) => o.status === "new").length;
  const free = data.drivers.filter((d) => d.status === "available").length;
  if (waiting >= 3 && free === 0) out.push({ severity: "high", title: tr("طلبات بانتظار وما فيه سائق متاح"), detail: tr("{0} طلب جديد بدون سائق.", waiting) });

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
  if (health.score) out.push({ icon: "❤️", text: tr("مؤشر صحة الشركة {0}/100 ({1}).", health.score, health.grade), action: { label: tr("غرفة العمليات"), href: "/ops" } });
  const risk = atRiskOrders(data, company.slaMinutes);
  const late = risk.filter((r) => r.level === "late").length;
  const high = risk.filter((r) => r.level === "high").length;
  if (late || high) out.push({ icon: "⏰", text: tr("{0} طلب متأخر و{1} طلب متوقع يتأخر.", late, high), action: { label: tr("شوفها"), href: "/ops" } });
  const waiting = data.orders.filter((o) => o.status === "new").length;
  if (waiting) out.push({ icon: "📦", text: tr("{0} طلب بانتظار سائق. التوزيع الذكي يقدر يوزعها بضغطة.", waiting), action: { label: tr("وزّع"), href: "/ops" } });
  const open = data.complaints.filter((c) => c.status !== "resolved").length;
  if (open) out.push({ icon: "📣", text: tr("{0} شكوى مفتوحة.", open), action: { label: tr("الشكاوى"), href: "/complaints" } });
  for (const a of detectAnomalies(data, company).slice(0, 4)) out.push({ icon: a.severity === "high" ? "🚨" : "⚠️", text: `${a.title} — ${a.detail}`, action: a.driverId ? { label: tr("السائق"), href: `/driver/${a.driverId}` } : undefined });
  health.tips.forEach((t) => out.push({ icon: "💡", text: t }));

  // أوقات الذروة: أكثر ساعة فيها طلبات آخر 14 يوم
  const hours = new Array(24).fill(0);
  data.orders.filter((o) => o.createdAt >= Date.now() - 14 * DAY).forEach((o) => hours[new Date(o.createdAt).getHours()]++);
  const peak = hours.indexOf(Math.max(...hours));
  if (hours[peak] >= 5) out.push({ icon: "📈", text: tr("ساعة الذروة {0}:00–{1}:00. خل أكثر السائقين متصلين هالوقت.", peak, peak + 1) });

  const best = earnings(data, company, Date.now() - 7 * DAY).rows.filter((r) => r.deliveries > 0)[0];
  if (best) out.push({ icon: "🏆", text: tr("أفضل سائق هالأسبوع: {0} ({1} توصيلة).", best.driver.name, best.deliveries) });
  if (!out.length) out.push({ icon: "✅", text: tr("كل شي تمام. ما فيه شي يحتاج انتباهك الحين.") });
  return out;
}

const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

/**
 * كلمات كل نوع سؤال بالخمس لغات (عربي، English، اردو، हिन्दी، বাংলা).
 * السائق أو المدير يسأل بلغته والمساعد يفهم ويجاوب بلغة التطبيق.
 */
const INTENT = {
  today: ["اليوم", "today", "آج", "आज", "aaj", "আজ"],
  month: ["شهر", "month", "مہینے", "مہینہ", "ماہ", "महीने", "महीना", "মাস"],
  health: ["صحة", "وضع الشركة", "تقييم الشركة", "مؤشر", "health", "how's the company", "how is the company", "company status", "score", "صحت", "کمپنی کی حالت", "स्वास्थ्य", "कंपनी की हालत", "कंपनी की स्थिति", "স্বাস্থ্য", "কোম্পানির অবস্থা"],
  late: ["متأخر", "تأخير", "تأخر", "late", "delay", "overdue", "لیٹ", "تاخیر", "دیر", "लेट", "देरी", "देर", "দেরি", "বিলম্ব"],
  earnings: ["أرباح", "ربح", "دخل", "عمول", "فلوس", "مبيعات", "profit", "earning", "revenue", "income", "sales", "money", "commission", "منافع", "کمائی", "آمدنی", "فروخت", "پیسے", "मुनाफ़ा", "मुनाफा", "कमाई", "आय", "बिक्री", "पैसे", "লাভ", "আয়", "বিক্রি", "টাকা", "উপার্জন"],
  pick: ["مين يوصل", "أنسب سائق", "انسب سائق", "مين أعين", "اختار سائق", "which driver", "who should deliver", "who should i assign", "assign", "suggest", "کون سا ڈرائیور", "کس کو دوں", "कौन सा ड्राइवर", "किसे दूं", "কোন ড্রাইভার", "কাকে দেব"],
  best: ["أفضل سائق", "احسن سائق", "أحسن سائق", "أنشط", "best driver", "top driver", "most active", "بہترین ڈرائیور", "सबसे अच्छा ड्राइवर", "बेस्ट ड्राइवर", "सर्वश्रेष्ठ", "সেরা ড্রাইভার"],
  complaints: ["شكو", "شكاوى", "complain", "شکایت", "शिकायत", "অভিযোগ"],
  cancel: ["إلغاء", "ملغي", "الغاء", "الإلغاءات", "cancel", "منسوخ", "کینسل", "रद्द", "कैंसिल", "বাতিল"],
  violations: ["مخالف", "violation", "penalt", "خلاف ورزی", "उल्लंघन", "লঙ্ঘন"],
  anomalies: ["غير طبيعي", "مشاكل", "تنبيه", "شذوذ", "شنو الوضع", "ملخص", "unusual", "problem", "issue", "alert", "summary", "what's up", "مسئل", "مسائل", "خلاصہ", "समस्या", "सारांश", "সমস্যা", "সারাংশ"],
  orders: ["طلب", "كم", "order", "how many", "آرڈر", "کتنے", "ऑर्डर", "कितने", "অর্ডার", "কত"],
};
const is = (q: string, intent: keyof typeof INTENT) => has(q, ...INTENT[intent]);

/** أسئلة الإدارة بلغة عادية — يفهم كلمات مفتاحية ويجاوب من البيانات */
export function askAssistant(question: string, data: AppData, company: Company): string {
  const q = question.trim().toLowerCase();
  const fmt = (n: number) => tr("{0} د.ك", n.toFixed(3));
  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  const range = is(q, "today") ? startToday.getTime() : is(q, "month") ? Date.now() - 30 * DAY : Date.now() - 7 * DAY;
  const rangeLabel = is(q, "today") ? tr("اليوم") : is(q, "month") ? tr("آخر 30 يوم") : tr("آخر 7 أيام");
  const inRange = data.orders.filter((o) => o.createdAt >= range);

  if (is(q, "health")) {
    const h = companyHealth(data, company);
    return tr("مؤشر الصحة {0}/100 ({1}).\n", h.score, h.grade) + h.parts.map((p) => `• ${p.label}: ${p.value}`).join("\n") + (h.tips.length ? tr("\n\nتوصيات:\n") + h.tips.map((t) => "• " + t).join("\n") : "");
  }
  if (is(q, "late")) {
    const r = atRiskOrders(data, company.slaMinutes);
    if (!r.length) return tr("ما فيه طلبات متأخرة أو متوقع تتأخر الحين 👌");
    return r
      .slice(0, 8)
      .map((x) => tr("• #{0}: {1} — مضى {2} د، المتوقع {3} د ({4})", x.order.number, x.level === "late" ? tr("متأخر") : tr("متوقع يتأخر"), x.elapsed, x.expectedTotal, x.reason))
      .join("\n");
  }
  if (is(q, "earnings")) {
    const e = earnings(data, company, range);
    return (
      tr("{0}:\n• رسوم التوصيل: {1}\n• نصيب السائقين: {2}\n• للشركة من الرسوم: {3}\n• عمولة المطاعم: {4}\n• صافي الشركة: {5}", rangeLabel, fmt(e.totalFees), fmt(e.totalDriver), fmt(e.companyFromFees), fmt(e.restaurantCommission), fmt(e.companyNet))
    );
  }
  if (is(q, "best") && !is(q, "pick")) {
    const rows = earnings(data, company, range).rows.filter((r) => r.deliveries);
    const speed = driverSpeed(inRange);
    if (!rows.length) return tr("ما فيه توصيلات {0}.", rangeLabel);
    return rows
      .slice(0, 5)
      .map((r, i) => tr("{0}. {1}: {2} توصيلة", i + 1, r.driver.name, r.deliveries) + (speed.get(r.driver.id) ? " · " + tr("متوسط {0} د", Math.round(speed.get(r.driver.id)!)) : ""))
      .join("\n");
  }
  if (is(q, "pick")) {
    const ranked = rankDrivers(data.drivers, data.orders, undefined, undefined, data.ratings).slice(0, 3);
    if (!ranked.length) return tr("ما فيه سائق متصل الحين.");
    return tr("الأنسب الحين:\n") + ranked.map((r, i) => tr("{0}. {1} — {2} طلب نشط{3}", i + 1, r.driver.name, r.activeCount, r.reasons.length ? " · " + r.reasons.join(tr("، ")) : "")).join("\n");
  }
  if (is(q, "complaints")) {
    const open = data.complaints.filter((c) => c.status !== "resolved");
    const byCat = new Map<string, number>();
    data.complaints.filter((c) => c.createdAt >= range).forEach((c) => byCat.set(c.category, (byCat.get(c.category) ?? 0) + 1));
    return tr("{0} شكوى مفتوحة.\n{1}: ", open.length, rangeLabel) + ([...byCat].map(([k, v]) => `${complaintCategory[k] ?? k} ${v}`).join(tr("، ")) || tr("ما فيه شكاوى"));
  }
  if (is(q, "cancel")) {
    const c = inRange.filter((o) => o.status === "cancelled");
    const reasons = new Map<string, number>();
    c.forEach((o) => reasons.set(o.cancelReason || tr("بدون سبب"), (reasons.get(o.cancelReason || tr("بدون سبب")) ?? 0) + 1));
    return tr("{0} طلب ملغي {1} من {2}.", c.length, rangeLabel, inRange.length) + (reasons.size ? tr("\nالأسباب: ") + [...reasons].map(([k, v]) => `${k} (${v})`).join(tr("، ")) : "");
  }
  if (is(q, "violations")) {
    const v = data.violations.filter((x) => x.createdAt >= range);
    const per = new Map<string, number>();
    v.forEach((x) => per.set(x.driverId, (per.get(x.driverId) ?? 0) + x.points));
    return tr("{0} مخالفة {1}.\n", v.length, rangeLabel) + [...per].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, p]) => tr("• {0}: {1} نقطة", data.drivers.find((d) => d.id === id)?.name ?? "؟", p)).join("\n");
  }
  if (is(q, "anomalies")) {
    const a = detectAnomalies(data, company);
    const ins = managementInsights(data, company);
    return (a.length ? a.map((x) => `• ${x.title}: ${x.detail}`).join("\n") : tr("ما فيه أداء غير طبيعي.")) + "\n\n" + ins.slice(0, 4).map((i) => `${i.icon} ${i.text}`).join("\n");
  }
  if (is(q, "orders")) {
    const d = inRange.filter((o) => o.status === "delivered");
    const avg = d.filter((o) => o.deliveredAt).map((o) => (o.deliveredAt! - o.createdAt) / 60000);
    return tr("{0}: {1} طلب، {2} تم تسليمه، {3} نشط.", rangeLabel, inRange.length, d.length, inRange.filter(active).length) + (avg.length ? tr("\nمتوسط التوصيل {0} دقيقة.", Math.round(avg.reduce((a, b) => a + b, 0) / avg.length)) : "");
  }
  return tr("جرّب تسأل: «شنو وضع الشركة؟»، «الطلبات المتأخرة»، «أرباح الشهر»، «أفضل سائق هالأسبوع»، «مين أنسب سائق؟»، «الشكاوى»، «الإلغاءات اليوم»، «المخالفات».");
}

export const complaintCategory: Record<string, string> = trDeep({
  late: "تأخير",
  driver: "السائق",
  order: "الطلب",
  payment: "الدفع",
  other: "أخرى",
});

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
