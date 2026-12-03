import { trDeep, tr } from "./i18n";
import type { BillingCycle, Company, Plan } from "./types";

export type SubState = "trialing" | "active" | "grace" | "expired";

const DAY = 864e5;
const GRACE_DAYS = 3;

/** نفس منطق subscription_state في قاعدة البيانات */
export function subscriptionState(c: Company, now = Date.now()): SubState {
  const paid = c.paidUntil ? new Date(c.paidUntil).getTime() : 0;
  if (paid > now) return "active";
  if (c.plan === "trial" && new Date(c.trialEndsAt).getTime() > now) return "trialing";
  if (paid && paid + GRACE_DAYS * DAY > now) return "grace";
  return "expired";
}

/** الأيام المتبقية على نهاية الفترة الحالية (تجربة أو اشتراك أو مهلة) */
export function daysLeft(c: Company, now = Date.now()): number {
  const st = subscriptionState(c, now);
  const end =
    st === "trialing"
      ? new Date(c.trialEndsAt).getTime()
      : st === "active"
        ? new Date(c.paidUntil!).getTime()
        : st === "grace"
          ? new Date(c.paidUntil!).getTime() + GRACE_DAYS * DAY
          : now;
  return Math.max(0, Math.ceil((end - now) / DAY));
}

export const planLabel: Record<Plan, string> = trDeep({
  trial: "تجربة مجانية",
  basic: "الأساسية",
  pro: "الاحترافية",
  enterprise: "المؤسسات",
});

export const cycleLabel: Record<BillingCycle, string> = trDeep({ monthly: "شهري", yearly: "سنوي" });

export const stateLabel: Record<SubState, string> = trDeep({
  trialing: "فترة تجربة",
  active: "فعّال",
  grace: "مهلة سداد",
  expired: "منتهي",
});

export const planFeatures: Record<Exclude<Plan, "trial">, string[]> = trDeep({
  basic: ["الطلبات والسائقين والمطاعم", "تتبع مباشر ورابط تتبع للعميل", "إثبات التسليم (رمز، صورة، توقيع)", "التقييمات والشكاوى", "التقارير الأساسية"],
  pro: [
    "كل مزايا الأساسية",
    "التوزيع الذكي التلقائي",
    "غرفة العمليات المباشرة",
    "المساعد الذكي وتوقع التأخير",
    "مؤشر صحة الشركة وكشف المشاكل",
    "تقارير الأرباح والعمولات",
  ],
  enterprise: ["كل مزايا الاحترافية", "سعر خاص حسب حجمك", "دعم مباشر وأولوية", "ربط مخصص (API)"],
});

/** مزايا الباقة الاحترافية: متاحة في التجربة والاحترافية والمؤسسات */
export function hasPro(c: Company): boolean {
  const st = subscriptionState(c);
  if (st === "expired") return false;
  return c.plan !== "basic";
}

export type Prices = {
  drivers: number;
  state: SubState;
  basic_monthly: number;
  basic_yearly: number;
  pro_monthly: number;
  pro_yearly: number;
  enterprise_monthly: number | null;
  enterprise_yearly: number | null;
};

export const billingErrorText = (m: string) =>
  m.includes("subscription expired")
    ? tr("انتهى اشتراك الشركة. جدّد الاشتراك من الإعدادات ← الاشتراك والفواتير.")
    : m.includes("trial driver limit")
      ? tr("الفترة التجريبية تسمح بـ 5 سائقين فقط. اشترك عشان تضيف أكثر.")
      : m.includes("billing fields are managed by the platform")
        ? tr("الاشتراك وحالة الشركة يديرها فريق منصة واصل.")
        : m.includes("plan not available")
          ? tr("باقة المؤسسات تحتاج سعر خاص. تواصل مع فريق واصل.")
          : null;
