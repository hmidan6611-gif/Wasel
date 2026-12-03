import type { Session } from "@supabase/supabase-js";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "./supabase";

type AuthState = {
  loading: boolean;
  session: Session | null;
  approved: boolean | null; // null = جاري التحقق
  refreshApproval: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [approved, setApproved] = useState<boolean | null>(null);

  const checkApproval = useCallback(async (s: Session | null) => {
    if (!s) return setApproved(null);
    const { data } = await supabase.from("staff").select("approved").eq("user_id", s.user.id).maybeSingle();
    setApproved(!!data?.approved);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await checkApproval(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setApproved(null);
      checkApproval(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [checkApproval]);

  const value: AuthState = {
    loading,
    session,
    approved,
    refreshApproval: () => checkApproval(session),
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
