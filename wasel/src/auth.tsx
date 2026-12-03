import { labels } from "./i18n";
import type { Session } from "@supabase/supabase-js";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import type { Company, Role } from "./types";

export type StaffInfo = { companyId: string | null; role: Role; approved: boolean; name: string; email: string };

type AuthState = {
  loading: boolean;
  session: Session | null;
  staff: StaffInfo | null; // null = جاري التحقق
  company: Company | null;
  isPlatformAdmin: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

/* eslint-disable @typescript-eslint/no-explicit-any */
export const toCompany = (r: any): Company => ({
  id: r.id,
  name: r.name,
  supportPhone: r.support_phone ?? "",
  inviteCode: r.invite_code,
  active: r.active,
  requireDriverAccept: r.require_driver_accept,
  requireOtp: r.require_otp,
  requirePhoto: r.require_photo,
  autoAssign: r.auto_assign,
  slaMinutes: r.sla_minutes,
  driverSharePct: Number(r.driver_share_pct),
  restaurantCommissionPct: Number(r.restaurant_commission_pct),
  plan: r.plan ?? "trial",
  billingCycle: r.billing_cycle ?? "monthly",
  trialEndsAt: r.trial_ends_at ?? new Date(Date.now() + 30 * 864e5).toISOString(),
  paidUntil: r.paid_until ?? undefined,
  customPrice: r.custom_price != null ? Number(r.custom_price) : undefined,
  cashLimit: r.cash_limit != null ? Number(r.cash_limit) : 100,
  cashDeductShare: !!r.cash_deduct_share,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [staff, setStaff] = useState<StaffInfo | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [isPlatformAdmin, setPlatformAdmin] = useState(false);
  const userRef = useRef<string | null>(null);

  const load = useCallback(async (s: Session | null) => {
    if (!s) {
      setStaff(null);
      setCompany(null);
      setPlatformAdmin(false);
      return;
    }
    const [{ data: st }, { data: pa }] = await Promise.all([
      supabase.from("staff").select("company_id,role,approved,name,email").eq("user_id", s.user.id).maybeSingle(),
      supabase.from("platform_admins").select("user_id").eq("user_id", s.user.id).maybeSingle(),
    ]);
    setPlatformAdmin(!!pa);
    const info: StaffInfo = st
      ? { companyId: st.company_id, role: st.role, approved: st.approved, name: st.name ?? "", email: st.email ?? s.user.email ?? "" }
      : { companyId: null, role: "dispatcher", approved: false, name: "", email: s.user.email ?? "" };
    if (info.companyId) {
      const { data: c } = await supabase.from("companies").select("*").eq("id", info.companyId).maybeSingle();
      setCompany(c ? toCompany(c) : null);
    } else setCompany(null);
    setStaff(info);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      userRef.current = data.session?.user.id ?? null;
      setSession(data.session);
      await load(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      // تجديد الرمز ما يحتاج إعادة تحميل، بس تغيير المستخدم يحتاج
      if (userRef.current !== (s?.user.id ?? null)) {
        userRef.current = s?.user.id ?? null;
        setStaff(null);
        load(s);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  // أي تغيير على إعدادات الشركة يوصل مباشرة
  useEffect(() => {
    if (!company?.id) return;
    const ch = supabase
      .channel("company-" + company.id)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "companies", filter: `id=eq.${company.id}` }, (p) =>
        setCompany(toCompany(p.new))
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [company?.id]);

  const value: AuthState = {
    loading,
    session,
    staff,
    company,
    isPlatformAdmin,
    refresh: () => load(session),
    signOut: async () => {
      await supabase.auth.signOut();
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const a = useContext(Ctx);
  if (!a) throw new Error("useAuth must be used inside AuthProvider");
  return a;
}

/** صلاحيات الدور الحالي */
export function usePermissions() {
  const { staff, isPlatformAdmin } = useAuth();
  const role = staff?.role ?? "dispatcher";
  return {
    role,
    isDriver: role === "driver",
    isManager: role === "owner" || role === "admin" || role === "dispatcher",
    isAdmin: role === "owner" || role === "admin",
    isOwner: role === "owner",
    isPlatformAdmin,
  };
}

export const roleLabel: Record<Role, string> = labels({
  owner: "role_owner",
  admin: "role_admin",
  dispatcher: "role_dispatcher",
  driver: "role_driver",
});
