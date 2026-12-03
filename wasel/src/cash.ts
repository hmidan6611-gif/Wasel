import { tr } from "./i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { notify } from "./confirm";
import { useStore } from "./store";
import { supabase } from "./supabase";
import type { CashBalance, CashSettlement } from "./types";

const ms = (v: any) => (v ? new Date(v).getTime() : undefined);
const toBalance = (r: any): CashBalance => ({
  driverId: r.driver_id,
  collected: Number(r.collected),
  kept: Number(r.kept),
  settled: Number(r.settled),
  due: Number(r.due),
  cashOrders: Number(r.cash_orders),
  sinceLast: Number(r.since_last),
  lastSettlementAt: ms(r.last_settlement_at),
  oldestUnsettledAt: ms(r.oldest_unsettled_at),
});
const toSettlement = (r: any): CashSettlement => ({
  id: r.id,
  driverId: r.driver_id,
  amount: Number(r.amount),
  note: r.note ?? undefined,
  createdAt: ms(r.created_at)!,
});

let channelSeq = 0;

/**
 * أرصدة الكاش عند السائقين (من السيرفر، كل الفترات) + آخر عمليات الاستلام.
 * يتحدث تلقائياً مع كل تسليم أو استلام كاش.
 */
export function useCash(driverId?: string) {
  const { orders } = useStore();
  const [balances, setBalances] = useState<CashBalance[]>([]);
  const [settlements, setSettlements] = useState<CashSettlement[]>([]);
  const [loading, setLoading] = useState(true);
  const seq = useRef(++channelSeq);

  const load = useCallback(async () => {
    let q = supabase.from("cash_settlements").select("*").order("created_at", { ascending: false }).limit(100);
    if (driverId) q = q.eq("driver_id", driverId);
    const [b, st] = await Promise.all([supabase.rpc("cash_balances"), q]);
    if (Array.isArray(b.data)) setBalances(b.data.map(toBalance));
    if (st.data) setSettlements(st.data.map(toSettlement));
    setLoading(false);
  }, [driverId]);

  // أي تسليم كاش جديد يغيّر الأرصدة
  const cashKey = useMemo(
    () => orders.filter((o) => o.cashCollected != null && (!driverId || o.driverId === driverId)).reduce((a, o) => a + (o.cashCollected ?? 0) + (o.deliveredAt ?? 0), 0),
    [orders, driverId]
  );
  useEffect(() => {
    load();
  }, [load, cashKey]);

  useEffect(() => {
    const ch = supabase
      .channel(`cash-${seq.current}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "cash_settlements" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const settle = useCallback(
    async (driver: string, amount: number, note?: string) => {
      const { error } = await supabase.rpc("record_cash_settlement", { p_driver: driver, p_amount: amount, p_note: note ?? null });
      if (error) {
        notify(tr("ما نجح"), error.message.includes("bad amount") ? tr("المبلغ غير صحيح.") : error.message);
        return false;
      }
      await load();
      return true;
    },
    [load]
  );

  const removeSettlement = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("cash_settlements").delete().eq("id", id);
      if (error) notify(tr("ما نجح"), error.message);
      await load();
    },
    [load]
  );

  const byDriver = useMemo(() => new Map(balances.map((b) => [b.driverId, b])), [balances]);
  return { balances, byDriver, settlements, loading, reload: load, settle, removeSettlement };
}
