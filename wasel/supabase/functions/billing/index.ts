// دفع اشتراك واصل عن طريق ماي فاتورة (KNET، بطاقات، Apple Pay)
// الإجراءات: checkout (إنشاء فاتورة ورابط دفع) · verify (التحقق من فاتورة معلقة)
// الأسرار المطلوبة في Supabase: MYFATOORAH_API_KEY، واختياري MYFATOORAH_BASE_URL (للتجربة: https://apitest.myfatoorah.com)
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MF_KEY = Deno.env.get("MYFATOORAH_API_KEY") ?? "";
const MF_BASE = (Deno.env.get("MYFATOORAH_BASE_URL") ?? "https://api.myfatoorah.com").replace(/\/$/, "");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function mf(path: string, body: unknown) {
  const r = await fetch(`${MF_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${MF_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return j as { IsSuccess?: boolean; Message?: string; Data?: Record<string, unknown> };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  const user = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: auth } } });
  const admin = createClient(SUPABASE_URL, SERVICE);
  const body = await req.json().catch(() => ({}));

  if (!MF_KEY) return json({ error: "not_configured" }, 503);

  if (body.action === "checkout") {
    const { data: inv, error } = await user.rpc("billing_create_invoice", { p_plan: body.plan, p_cycle: body.cycle, p_method: "gateway" });
    if (error || !inv) return json({ error: error?.message ?? "invoice" }, 400);
    const { data: company } = await admin.from("companies").select("name").eq("id", inv.company_id).single();
    const { data: u } = await user.auth.getUser();
    const callback = `${SUPABASE_URL}/functions/v1/billing-callback`;
    const res = await mf("/v2/SendPayment", {
      CustomerName: String(company?.name ?? "Wasel").slice(0, 50),
      CustomerEmail: u.user?.email ?? undefined,
      NotificationOption: "LNK",
      InvoiceValue: Number(inv.amount),
      DisplayCurrencyIso: "KWD",
      Language: "ar",
      CallBackUrl: callback,
      ErrorUrl: callback,
      CustomerReference: inv.id,
    });
    if (!res.IsSuccess || !res.Data?.InvoiceURL) {
      await admin.from("invoices").update({ status: "failed" }).eq("id", inv.id);
      return json({ error: res.Message ?? "gateway" }, 502);
    }
    await admin
      .from("invoices")
      .update({ provider_invoice_id: String(res.Data.InvoiceId), payment_url: String(res.Data.InvoiceURL) })
      .eq("id", inv.id);
    return json({ url: res.Data.InvoiceURL, invoice: inv.id });
  }

  if (body.action === "verify") {
    // المستخدم يشوف الفاتورة بس لو هو مدير شركتها (RLS)
    const { data: inv } = await user.from("invoices").select("*").eq("id", body.invoice).maybeSingle();
    if (!inv) return json({ error: "not_found" }, 404);
    if (inv.status === "paid") return json({ status: "paid" });
    if (!inv.provider_invoice_id) return json({ status: inv.status });
    const res = await mf("/v2/GetPaymentStatus", { Key: inv.provider_invoice_id, KeyType: "InvoiceId" });
    const d = res.Data ?? {};
    const paid =
      res.IsSuccess &&
      d.InvoiceStatus === "Paid" &&
      String(d.CustomerReference) === inv.id &&
      Number(d.InvoiceValue) + 0.001 >= Number(inv.amount);
    if (paid) {
      const tx = (d.InvoiceTransactions as Array<Record<string, unknown>> | undefined)?.find((t) => t.TransactionStatus === "Succss" || t.TransactionStatus === "Success");
      const { error } = await admin.rpc("billing_mark_paid", { p_invoice: inv.id, p_payment_ref: tx?.PaymentId ? String(tx.PaymentId) : null });
      if (error) return json({ error: error.message }, 500);
      return json({ status: "paid" });
    }
    return json({ status: inv.status, gateway: d.InvoiceStatus ?? null });
  }

  return json({ error: "action" }, 400);
});
