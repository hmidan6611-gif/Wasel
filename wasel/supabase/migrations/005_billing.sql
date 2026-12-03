-- ===== الاشتراكات والفواتير =====
-- الباقات: trial (30 يوم، 5 سائقين) · basic · pro · enterprise (سعر خاص يحدده مدير المنصة)
-- الأسعار تنحسب في السيرفر فقط (billing_quote) عشان ما أحد يتلاعب فيها من التطبيق.

alter table public.companies
  add column if not exists plan text not null default 'trial' check (plan in ('trial','basic','pro','enterprise')),
  add column if not exists billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly','yearly')),
  add column if not exists trial_ends_at timestamptz not null default (now() + interval '30 days'),
  add column if not exists paid_until timestamptz,
  add column if not exists custom_price numeric(10,3);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  company_id uuid not null references public.companies(id) on delete cascade,
  plan text not null check (plan in ('basic','pro','enterprise')),
  cycle text not null check (cycle in ('monthly','yearly')),
  drivers int not null default 0,
  amount numeric(10,3) not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending','paid','failed','cancelled')),
  method text not null default 'gateway' check (method in ('gateway','manual')),
  provider_invoice_id text,
  provider_payment_id text,
  payment_url text,
  period_start timestamptz,
  period_end timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists invoices_company_idx on public.invoices (company_id, created_at desc);
create unique index if not exists invoices_provider_invoice_idx on public.invoices (provider_invoice_id) where provider_invoice_id is not null;
alter table public.invoices enable row level security;

drop policy if exists invoices_select on public.invoices;
create policy invoices_select on public.invoices for select
  using ((company_id = (select public.my_company()) and (select public.is_admin())) or (select public.is_platform_admin()));
-- لا يوجد insert/update مباشر: كل شي عن طريق الدوال تحت أو خادم الدفع

-- مدير الشركة ما يقدر يغيّر باقته أو تاريخ اشتراكه أو يفعّل شركة موقوفة بنفسه
create or replace function public.companies_protect_billing() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_platform_admin() then
    if new.plan is distinct from old.plan or new.billing_cycle is distinct from old.billing_cycle
       or new.trial_ends_at is distinct from old.trial_ends_at or new.paid_until is distinct from old.paid_until
       or new.custom_price is distinct from old.custom_price or new.active is distinct from old.active then
      raise exception 'billing fields are managed by the platform';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists companies_protect_billing on public.companies;
create trigger companies_protect_billing before update on public.companies
  for each row execute function public.companies_protect_billing();

-- ===== الأسعار =====
-- أساسي: 12 د.ك حتى 10 سائقين + 1 د.ك لكل سائق إضافي
-- احترافي: 2 د.ك لكل سائق (أقل شي 25 د.ك)
-- مؤسسات: السعر الخاص للشركة
-- سنوي = 10 أشهر (شهرين مجاناً)
create or replace function public.billing_quote(p_plan text, p_cycle text, p_drivers int, p_custom numeric default null)
returns numeric language plpgsql immutable as $$
declare v numeric;
begin
  v := case p_plan
    when 'basic' then 12 + greatest(0, coalesce(p_drivers, 0) - 10) * 1
    when 'pro' then greatest(25, coalesce(p_drivers, 0) * 2)
    when 'enterprise' then p_custom
  end;
  if v is null then raise exception 'plan not available'; end if;
  return round(case when p_cycle = 'yearly' then v * 10 else v end, 3);
end;
$$;

-- حالة الاشتراك: trialing · active · grace (3 أيام بعد الانتهاء) · expired
create or replace function public.subscription_state(p_company uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select case
    when c.paid_until is not null and c.paid_until > now() then 'active'
    when c.plan = 'trial' and c.trial_ends_at > now() then 'trialing'
    when c.paid_until is not null and c.paid_until + interval '3 days' > now() then 'grace'
    else 'expired' end
  from public.companies c where c.id = p_company;
$$;

-- أسعار شركتي الحالية (للعرض في التطبيق)
create or replace function public.billing_prices() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare v_company public.companies; v_drivers int;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into v_company from public.companies where id = public.my_company();
  select count(*) into v_drivers from public.drivers where company_id = v_company.id;
  return json_build_object(
    'drivers', v_drivers,
    'state', public.subscription_state(v_company.id),
    'basic_monthly', public.billing_quote('basic', 'monthly', v_drivers),
    'basic_yearly', public.billing_quote('basic', 'yearly', v_drivers),
    'pro_monthly', public.billing_quote('pro', 'monthly', v_drivers),
    'pro_yearly', public.billing_quote('pro', 'yearly', v_drivers),
    'enterprise_monthly', case when v_company.custom_price is not null then public.billing_quote('enterprise', 'monthly', v_drivers, v_company.custom_price) end,
    'enterprise_yearly', case when v_company.custom_price is not null then public.billing_quote('enterprise', 'yearly', v_drivers, v_company.custom_price) end
  );
end;
$$;

-- إنشاء فاتورة (يستدعيها مدير الشركة؛ خادم الدفع يضيف رابط الدفع بعدها)
create or replace function public.billing_create_invoice(p_plan text, p_cycle text, p_method text default 'gateway')
returns public.invoices
language plpgsql security definer set search_path to 'public' as $$
declare v_company public.companies; v_drivers int; v_inv public.invoices;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_cycle not in ('monthly','yearly') or p_method not in ('gateway','manual') then raise exception 'bad input'; end if;
  select * into v_company from public.companies where id = public.my_company();
  select count(*) into v_drivers from public.drivers where company_id = v_company.id;
  -- فاتورة واحدة معلقة لكل شركة: نلغي القديمة
  update public.invoices set status = 'cancelled' where company_id = v_company.id and status = 'pending';
  insert into public.invoices (company_id, plan, cycle, drivers, amount, method, created_by)
  values (v_company.id, p_plan, p_cycle, v_drivers,
          public.billing_quote(p_plan, p_cycle, v_drivers, v_company.custom_price), p_method, auth.uid())
  returning * into v_inv;
  perform public.send_push(array(select user_id from public.platform_admins),
    '🧾 فاتورة جديدة: ' || v_company.name, p_plan || ' · ' || v_inv.amount || ' د.ك' || case when p_method = 'manual' then ' (تحويل بنكي)' else '' end,
    jsonb_build_object('invoiceId', v_inv.id));
  return v_inv;
end;
$$;

-- تأكيد الدفع وتمديد الاشتراك (خادم الدفع بعد التحقق، أو مدير المنصة للتحويل البنكي)
create or replace function public.billing_mark_paid(p_invoice uuid, p_payment_ref text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_inv public.invoices; v_company public.companies; v_start timestamptz; v_end timestamptz;
begin
  if not (public.is_platform_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'not allowed'; end if;
  select * into v_inv from public.invoices where id = p_invoice for update;
  if v_inv.id is null then raise exception 'not found'; end if;
  if v_inv.status = 'paid' then return; end if;
  select * into v_company from public.companies where id = v_inv.company_id for update;
  v_start := greatest(now(), coalesce(v_company.paid_until, now()));
  v_end := v_start + case when v_inv.cycle = 'yearly' then interval '1 year' else interval '1 month' end;
  update public.invoices set status = 'paid', paid_at = now(), period_start = v_start, period_end = v_end,
    provider_payment_id = coalesce(p_payment_ref, provider_payment_id)
  where id = p_invoice;
  update public.companies set plan = v_inv.plan, billing_cycle = v_inv.cycle, paid_until = v_end where id = v_company.id;
  perform public.send_push(public.company_managers(v_company.id), '✅ تم تفعيل الاشتراك',
    'اشتراكك فعّال لين ' || to_char(v_end at time zone 'Asia/Kuwait', 'YYYY-MM-DD'), '{}'::jsonb);
end;
$$;

-- مدير المنصة: تغيير الباقة/السعر الخاص/تمديد التجربة
create or replace function public.platform_set_plan(p_company uuid, p_plan text, p_custom_price numeric default null,
  p_trial_days int default null, p_paid_until timestamptz default null) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  update public.companies set
    plan = coalesce(p_plan, plan),
    custom_price = coalesce(p_custom_price, custom_price),
    trial_ends_at = case when p_trial_days is not null then now() + make_interval(days => p_trial_days) else trial_ends_at end,
    paid_until = coalesce(p_paid_until, paid_until)
  where id = p_company;
end;
$$;

-- ===== منع الاستخدام بعد انتهاء الاشتراك =====
-- الشركة تقدر تشوف بياناتها وتدفع، بس ما تقدر تضيف طلبات جديدة
create or replace function public.orders_require_subscription() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if public.subscription_state(new.company_id) = 'expired' then
    raise exception 'subscription expired';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_require_subscription on public.orders;
create trigger orders_require_subscription before insert on public.orders
  for each row execute function public.orders_require_subscription();

-- الفترة التجريبية: 5 سائقين كحد أقصى
create or replace function public.drivers_trial_limit() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_plan text;
begin
  select plan into v_plan from public.companies where id = new.company_id;
  if v_plan = 'trial' and (select count(*) from public.drivers where company_id = new.company_id) >= 5 then
    raise exception 'trial driver limit';
  end if;
  return new;
end;
$$;
drop trigger if exists drivers_trial_limit on public.drivers;
create trigger drivers_trial_limit before insert on public.drivers
  for each row execute function public.drivers_trial_limit();

alter publication supabase_realtime add table public.invoices;

-- الصلاحيات
revoke execute on function public.billing_prices() from public, anon;
revoke execute on function public.billing_create_invoice(text, text, text) from public, anon;
revoke execute on function public.billing_mark_paid(uuid, text) from public, anon;
revoke execute on function public.platform_set_plan(uuid, text, numeric, int, timestamptz) from public, anon;
revoke execute on function public.subscription_state(uuid) from public, anon;
revoke execute on function public.companies_protect_billing() from public, anon, authenticated;
revoke execute on function public.orders_require_subscription() from public, anon, authenticated;
revoke execute on function public.drivers_trial_limit() from public, anon, authenticated;
grant execute on function public.billing_prices() to authenticated;
grant execute on function public.billing_create_invoice(text, text, text) to authenticated;
grant execute on function public.billing_mark_paid(uuid, text) to authenticated, service_role;
grant execute on function public.platform_set_plan(uuid, text, numeric, int, timestamptz) to authenticated;
grant execute on function public.subscription_state(uuid) to authenticated, service_role;
