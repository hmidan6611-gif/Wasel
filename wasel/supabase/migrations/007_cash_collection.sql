-- ===== تحصيل الكاش من السائقين =====
-- كل طلب: كاش (يدفع العميل للسائق) أو مدفوع مسبقاً.
-- عند التسليم ينسجل المبلغ اللي استلمه السائق، وإذا الشركة تسمح، نصيب السائق اللي يخصمه من الكاش.
-- المستحق على السائق = الكاش المحصّل - نصيبه المخصوم - اللي سلّمه للمكتب.

alter table public.orders
  add column if not exists payment_method text not null default 'cash' check (payment_method in ('cash','paid')),
  add column if not exists cash_collected numeric(10,3),
  add column if not exists cash_kept numeric(10,3);

alter table public.companies
  add column if not exists cash_limit numeric(10,3) not null default 100 check (cash_limit >= 0),
  add column if not exists cash_deduct_share boolean not null default false;

create index if not exists orders_cash_idx on public.orders (company_id, driver_id) where cash_collected is not null;

create table if not exists public.cash_settlements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  amount numeric(10,3) not null check (amount > 0),
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists cash_settlements_driver_idx on public.cash_settlements (company_id, driver_id, created_at desc);
alter table public.cash_settlements enable row level security;

drop policy if exists cash_settlements_select on public.cash_settlements;
create policy cash_settlements_select on public.cash_settlements for select
  using (company_id = (select public.my_company()) and ((select public.is_manager()) or driver_id = (select public.my_driver_id())));
-- الإضافة عن طريق record_cash_settlement بس؛ الحذف (تصحيح خطأ) للمالك والمدير
drop policy if exists cash_settlements_delete on public.cash_settlements;
create policy cash_settlements_delete on public.cash_settlements for delete
  using (company_id = (select public.my_company()) and (select public.is_admin()));

-- حساب الكاش تلقائياً عند التسليم
create or replace function public.orders_cash() returns trigger
language plpgsql set search_path to 'public' as $$
declare v_pct numeric; v_deduct boolean;
begin
  if new.status <> 'delivered' or new.payment_method <> 'cash' then
    new.cash_collected := null;
    new.cash_kept := null;
    return new;
  end if;
  -- نعبّي المبلغ بس لما الطلب ينتقل لـ"تم التسليم" (الطلبات القديمة قبل الميزة ما تنحسب على السائق)
  if new.cash_collected is null then
    if tg_op = 'INSERT' or old.status <> 'delivered' then new.cash_collected := new.amount + new.delivery_fee;
    else new.cash_kept := null; return new; end if;
  end if;
  if new.cash_kept is null or new.driver_id is distinct from old.driver_id then
    select c.cash_deduct_share, coalesce(d.commission_pct, c.driver_share_pct) into v_deduct, v_pct
    from public.companies c left join public.drivers d on d.id = new.driver_id where c.id = new.company_id;
    new.cash_kept := case when v_deduct and new.driver_id is not null
      then least(new.cash_collected, round(new.delivery_fee * coalesce(v_pct, 0) / 100, 3)) else 0 end;
  end if;
  return new;
end;
$$;
drop trigger if exists orders_cash on public.orders;
-- اسم يبدأ بـ z عشان يشتغل بعد orders_before_write (الترتيب أبجدي)
drop trigger if exists z_orders_cash on public.orders;
create trigger z_orders_cash before insert or update on public.orders
  for each row execute function public.orders_cash();

-- المستحق على سائق
create or replace function public.driver_cash_due(p_driver uuid) returns numeric
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select sum(cash_collected - coalesce(cash_kept, 0)) from public.orders where driver_id = p_driver and cash_collected is not null), 0)
       - coalesce((select sum(amount) from public.cash_settlements where driver_id = p_driver), 0);
$$;

-- أرصدة الكاش: المدير يشوف كل السائقين، والسائق يشوف نفسه بس
create or replace function public.cash_balances() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare v_manager boolean := public.is_manager(); v_me uuid := public.my_driver_id();
begin
  if not v_manager and v_me is null then raise exception 'not allowed'; end if;
  return (select coalesce(json_agg(x), '[]') from (
    select d.id as driver_id,
      coalesce(o.collected, 0) as collected,
      coalesce(o.kept, 0) as kept,
      coalesce(st.settled, 0) as settled,
      coalesce(o.collected, 0) - coalesce(o.kept, 0) - coalesce(st.settled, 0) as due,
      coalesce(o.cash_orders, 0) as cash_orders,
      st.last_at as last_settlement_at,
      (select count(*) from public.orders x where x.driver_id = d.id and x.cash_collected is not null
         and x.delivered_at > coalesce(st.last_at, '-infinity')) as since_last,
      (select min(x.delivered_at) from public.orders x where x.driver_id = d.id and x.cash_collected is not null
         and x.delivered_at > coalesce(st.last_at, '-infinity')) as oldest_unsettled_at
    from public.drivers d
    left join lateral (select sum(cash_collected) collected, sum(coalesce(cash_kept, 0)) kept, count(*) cash_orders
                       from public.orders where driver_id = d.id and cash_collected is not null) o on true
    left join lateral (select sum(amount) settled, max(created_at) last_at
                       from public.cash_settlements where driver_id = d.id) st on true
    where d.company_id = public.my_company() and (v_manager or d.id = v_me)) x);
end;
$$;

-- استلام كاش من السائق (المكتب)
create or replace function public.record_cash_settlement(p_driver uuid, p_amount numeric, p_note text default null)
returns public.cash_settlements
language plpgsql security definer set search_path to 'public' as $$
declare v_driver public.drivers; v_row public.cash_settlements; v_due numeric;
begin
  if not public.is_manager() then raise exception 'not allowed'; end if;
  select * into v_driver from public.drivers where id = p_driver and company_id = public.my_company();
  if v_driver.id is null then raise exception 'not found'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad amount'; end if;
  insert into public.cash_settlements (company_id, driver_id, amount, note, created_by)
  values (v_driver.company_id, p_driver, round(p_amount, 3), nullif(left(trim(coalesce(p_note, '')), 300), ''), auth.uid())
  returning * into v_row;
  v_due := public.driver_cash_due(p_driver);
  if v_driver.user_id is not null then
    perform public.send_push(array[v_driver.user_id], '💵 تم استلام الكاش',
      'استلمنا منك ' || to_char(v_row.amount, 'FM999990.000') || ' د.ك · الباقي عليك ' || to_char(v_due, 'FM999990.000') || ' د.ك', '{}'::jsonb);
  end if;
  return v_row;
end;
$$;

-- تأكيد التسليم: السائق يسجل المبلغ اللي استلمه فعلاً (للطلبات الكاش)
drop function if exists public.confirm_delivery(uuid, text, text, text, double precision, double precision);
create function public.confirm_delivery(p_order uuid, p_code text default null, p_photo_path text default null,
  p_signature text default null, p_lat double precision default null, p_lng double precision default null,
  p_cash numeric default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_order public.orders; v_company public.companies; v_code text; v_expected numeric; v_due numeric;
  v_me uuid := public.my_driver_id(); v_manager boolean := public.is_manager(); v_ok boolean := false;
begin
  select * into v_order from public.orders where id = p_order for update;
  if v_order.id is null or v_order.company_id <> public.my_company() then raise exception 'not found'; end if;
  if not v_manager and v_order.driver_id is distinct from v_me then raise exception 'not your order'; end if;
  if v_order.status not in ('assigned','picked') then raise exception 'order not active'; end if;
  select * into v_company from public.companies where id = v_order.company_id;
  select delivery_code into v_code from public.order_secrets where order_id = p_order;
  v_ok := v_code is not null and trim(coalesce(p_code, '')) = v_code;
  if v_company.require_otp and not v_ok and not v_manager then raise exception 'wrong code'; end if;
  if v_company.require_photo and p_photo_path is null and not v_manager then raise exception 'photo required'; end if;
  if p_cash is not null and (p_cash < 0 or p_cash > 100000) then raise exception 'bad amount'; end if;
  insert into public.delivery_proofs (order_id, company_id, photo_path, signature_svg, lat, lng, otp_verified, recorded_by)
  values (p_order, v_order.company_id, p_photo_path, p_signature, p_lat, p_lng, v_ok, auth.uid())
  on conflict (order_id) do update set photo_path = excluded.photo_path, signature_svg = excluded.signature_svg,
    lat = excluded.lat, lng = excluded.lng, otp_verified = excluded.otp_verified, recorded_by = excluded.recorded_by, created_at = now();
  v_expected := v_order.amount + v_order.delivery_fee;
  update public.orders set status = 'delivered',
    cash_collected = case when payment_method = 'cash' then round(coalesce(p_cash, v_expected), 3) end
  where id = p_order;
  if v_order.payment_method = 'cash' then
    if p_cash is not null and round(p_cash, 3) <> round(v_expected, 3) then
      perform public.send_push(public.company_managers(v_order.company_id), '⚠️ فرق كاش في طلب #' || v_order.number,
        'المطلوب ' || to_char(v_expected, 'FM999990.000') || ' د.ك والمستلم ' || to_char(p_cash, 'FM999990.000') || ' د.ك',
        jsonb_build_object('orderId', v_order.id));
    end if;
    if v_order.driver_id is not null and v_company.cash_limit > 0 then
      v_due := public.driver_cash_due(v_order.driver_id);
      if v_due >= v_company.cash_limit and v_due - coalesce(p_cash, v_expected) < v_company.cash_limit then
        perform public.send_push(public.company_managers(v_order.company_id), '💰 سائق تجاوز حد الكاش',
          (select name from public.drivers where id = v_order.driver_id) || ' معه ' || to_char(v_due, 'FM999990.000') || ' د.ك',
          jsonb_build_object('driverId', v_order.driver_id));
      end if;
    end if;
  end if;
end;
$$;

alter publication supabase_realtime add table public.cash_settlements;

revoke execute on function public.orders_cash() from public, anon, authenticated;
revoke execute on function public.driver_cash_due(uuid) from public, anon, authenticated;
revoke execute on function public.cash_balances() from public, anon;
revoke execute on function public.record_cash_settlement(uuid, numeric, text) from public, anon;
revoke execute on function public.confirm_delivery(uuid, text, text, text, double precision, double precision, numeric) from public, anon;
grant execute on function public.cash_balances() to authenticated;
grant execute on function public.record_cash_settlement(uuid, numeric, text) to authenticated;
grant execute on function public.confirm_delivery(uuid, text, text, text, double precision, double precision, numeric) to authenticated;
grant select, delete on public.cash_settlements to authenticated;
