// ماي فاتورة يرجّع العميل هنا بعد الدفع (?paymentId=...). نتحقق من الدفع من السيرفر نفسه، ما نثق بالرابط.
// بعدها نحوّل المستخدم للتطبيق (wasel://billing) أو لنسخة الويب لو APP_URL محدد.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MF_KEY = Deno.env.get("MYFATOORAH_API_KEY") ?? "";
const MF_BASE = (Deno.env.get("MYFATOORAH_BASE_URL") ?? "https://api.myfatoorah.com").replace(/\/$/, "");
const APP_URL = (Deno.env.get("APP_URL") ?? "").replace(/\/$/, "");

const back = (status: string) => {
  const target = APP_URL ? `${APP_URL}/billing?status=${status}` : `wasel://billing?status=${status}`;
  return new Response(null, { status: 302, headers: { Location: target } });
};

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const paymentId = url.searchParams.get("paymentId") ?? url.searchParams.get("PaymentId");
  if (!paymentId || !MF_KEY) return back("error");

  const r = await fetch(`${MF_BASE}/v2/GetPaymentStatus`, {
    method: "POST",
    headers: { Authorization: `Bearer ${MF_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ Key: paymentId, KeyType: "PaymentId" }),
  });
  const j = await r.json().catch(() => ({}));
  const d = (j?.Data ?? {}) as Record<string, unknown>;
  if (!j?.IsSuccess || !d.InvoiceId) return back("error");

  const admin = createClient(SUPABASE_URL, SERVICE);
  const { data: inv } = await admin.from("invoices").select("*").eq("provider_invoice_id", String(d.InvoiceId)).maybeSingle();
  if (!inv || String(d.CustomerReference) !== inv.id) return back("error");

  const paid = d.InvoiceStatus === "Paid" && Number(d.InvoiceValue) + 0.001 >= Number(inv.amount);
  if (paid) {
    const { error } = await admin.rpc("billing_mark_paid", { p_invoice: inv.id, p_payment_ref: paymentId });
    return back(error ? "error" : "paid");
  }
  if (inv.status === "pending") await admin.from("invoices").update({ status: "failed" }).eq("id", inv.id).eq("status", "pending");
  return back("failed");
});
