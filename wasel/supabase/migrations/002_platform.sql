-- =====================================================================
-- واصل 3.0 — منصة متعددة الشركات
-- كل شركة لها حسابها وموظفوها وسائقوها وبياناتها، مع إدارة مركزية للمنصة.
-- يضيف: الأدوار، قبول/رفض السائق، إثبات التسليم (صورة/توقيع/موقع/رمز)،
-- التقييمات، الشكاوى، المخالفات، سجل الأحداث، العمولات، والإشعارات.
-- =====================================================================

create extension if not exists pg_net with schema extensions;

-- ===== الشركات =====
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  support_phone text not null default '',
  invite_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  active boolean not null default true,
  -- إعدادات التشغيل
  require_driver_accept boolean not null default true,  -- السائق لازم يقبل الطلب
  require_otp boolean not null default true,            -- رمز تأكيد العميل عند التسليم
  require_photo boolean not null default false,         -- صورة إلزامية عند التسليم
  auto_assign boolean not null default false,           -- توزيع تلقائي للطلبات الجديدة
  sla_minutes int not null default 45 check (sla_minutes between 10 and 240),
  -- العمولات
  driver_share_pct numeric not null default 70 check (driver_share_pct between 0 and 100),          -- نصيب السائق من رسوم التوصيل
  restaurant_commission_pct numeric not null default 0 check (restaurant_commission_pct between 0 and 100), -- عمولة الشركة من قيمة الطلب
  created_at timestamptz not null default now()
);

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ===== الموظفين: شركة + دور =====
alter table public.staff
  add column company_id uuid references public.companies(id) on delete cascade,
  add column role text not null default 'dispatcher' check (role in ('owner','admin','dispatcher','driver')),
  add column name text not null default '';

-- ===== ربط السائق بحساب دخول + عمولة خاصة =====
alter table public.drivers
  add column user_id uuid unique references auth.users(id) on delete set null,
  add column commission_pct numeric check (commission_pct between 0 and 100);

-- ===== دوال الصلاحيات =====
create or replace function public.my_company() returns uuid
language sql stable security definer set search_path to 'public' as $$
  select company_id from public.staff where user_id = auth.uid() and approved;
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path to 'public' as $$
  select role from public.staff where user_id = auth.uid() and approved;
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.staff s join public.companies c on c.id = s.company_id
                 where s.user_id = auth.uid() and s.approved and c.active);
$$;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_staff() and public.my_role() in ('owner','admin','dispatcher');
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_staff() and public.my_role() in ('owner','admin');
$$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

-- ===== company_id لكل الجداول =====
alter table public.restaurants add column company_id uuid not null default public.my_company() references public.companies(id) on delete cascade;
alter table public.customers   add column company_id uuid not null default public.my_company() references public.companies(id) on delete cascade,
                               add column lat double precision, add column lng double precision;
alter table public.drivers     add column company_id uuid not null default public.my_company() references public.companies(id) on delete cascade;
alter table public.restaurants add column commission_pct numeric check (commission_pct between 0 and 100);
alter table public.orders
  add column company_id uuid not null default public.my_company() references public.companies(id) on delete cascade,
  add column lat double precision,           -- موقع التوصيل (اختياري)
  add column lng double precision,
  add column assigned_at timestamptz,
  add column accepted_at timestamptz,
  add column picked_at timestamptz,
  add column cancelled_at timestamptz,
  add column cancel_reason text;

-- (بعد إضافة company_id للسائقين)
create or replace function public.my_driver_id() returns uuid
language sql stable security definer set search_path to 'public' as $$
  select d.id from public.drivers d where d.user_id = auth.uid() and d.company_id = public.my_company();
$$;

create index on public.orders (company_id, created_at desc);
create index on public.orders (driver_id) where status in ('assigned','picked');
create index on public.restaurants (company_id);
create index on public.customers (company_id);
create index on public.drivers (company_id);
create index on public.staff (company_id);

-- ===== جداول جديدة =====
-- رمز تأكيد التسليم: بدون أي صلاحية قراءة مباشرة، يوصل له فقط عبر الدوال
create table public.order_secrets (
  order_id uuid primary key references public.orders(id) on delete cascade,
  delivery_code text not null default lpad((floor(random() * 10000))::int::text, 4, '0')
);

create table public.delivery_proofs (
  order_id uuid primary key references public.orders(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  photo_path text,
  signature_svg text,
  lat double precision,
  lng double precision,
  otp_verified boolean not null default false,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.order_events (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  type text not null,  -- created, assigned, accepted, rejected, unassigned, picked, delivered, cancelled, reopened
  driver_id uuid references public.drivers(id) on delete set null,
  actor uuid,
  note text,
  created_at timestamptz not null default now()
);
create index on public.order_events (order_id, created_at);
create index on public.order_events (company_id, created_at desc);

create table public.ratings (
  order_id uuid primary key references public.orders(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  driver_id uuid references public.drivers(id) on delete set null,
  driver_stars int not null check (driver_stars between 1 and 5),
  service_stars int not null check (service_stars between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
create index on public.ratings (company_id, created_at desc);

create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company() references public.companies(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  driver_id uuid references public.drivers(id) on delete set null,
  source text not null default 'staff' check (source in ('customer','staff')),
  category text not null default 'other',  -- late, driver, order, payment, other
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  resolution text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index on public.complaints (company_id, created_at desc);

create table public.violations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company() references public.companies(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  type text not null default 'manual',  -- late, rejected, complaint, low_rating, manual
  note text,
  points int not null default 1,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.violations (driver_id, created_at desc);

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);

-- ===== الصلاحيات (RLS) =====
alter table public.companies enable row level security;
alter table public.platform_admins enable row level security;
alter table public.order_secrets enable row level security;
alter table public.delivery_proofs enable row level security;
alter table public.order_events enable row level security;
alter table public.ratings enable row level security;
alter table public.complaints enable row level security;
alter table public.violations enable row level security;
alter table public.push_tokens enable row level security;

drop policy if exists staff_select on public.staff;
drop policy if exists staff_update on public.staff;
drop policy if exists staff_delete on public.staff;
drop policy if exists restaurants_all on public.restaurants;
drop policy if exists customers_all on public.customers;
drop policy if exists drivers_all on public.drivers;
drop policy if exists orders_all on public.orders;

create policy companies_select on public.companies for select
  using (id = (select public.my_company()) or (select public.is_platform_admin())
         or id = (select company_id from public.staff where user_id = (select auth.uid())));
create policy companies_update on public.companies for update
  using ((id = (select public.my_company()) and (select public.is_admin())) or (select public.is_platform_admin()))
  with check ((id = (select public.my_company()) and (select public.is_admin())) or (select public.is_platform_admin()));

create policy platform_admins_select on public.platform_admins for select using (user_id = (select auth.uid()));

create policy staff_select on public.staff for select
  using (user_id = (select auth.uid()) or (company_id = (select public.my_company()) and (select public.is_manager())));
create policy staff_update on public.staff for update
  using (company_id = (select public.my_company()) and (select public.is_admin()) and user_id <> (select auth.uid()))
  with check (company_id = (select public.my_company()) and role <> 'owner');
create policy staff_delete on public.staff for delete
  using (company_id = (select public.my_company()) and (select public.is_admin()) and user_id <> (select auth.uid()) and role <> 'owner');

-- المطاعم والعملاء: كل موظفي الشركة يقرون، المدراء يعدّلون
create policy restaurants_select on public.restaurants for select using (company_id = (select public.my_company()) and (select public.is_staff()));
create policy restaurants_write on public.restaurants for all
  using (company_id = (select public.my_company()) and (select public.is_manager()))
  with check (company_id = (select public.my_company()) and (select public.is_manager()));
create policy customers_select on public.customers for select using (company_id = (select public.my_company()) and (select public.is_staff()));
create policy customers_write on public.customers for all
  using (company_id = (select public.my_company()) and (select public.is_manager()))
  with check (company_id = (select public.my_company()) and (select public.is_manager()));
create policy drivers_select on public.drivers for select using (company_id = (select public.my_company()) and (select public.is_staff()));
create policy drivers_write on public.drivers for all
  using (company_id = (select public.my_company()) and (select public.is_manager()))
  with check (company_id = (select public.my_company()) and (select public.is_manager()));

-- الطلبات: المدراء كل طلبات الشركة، السائق طلباته فقط (والتعديل عبر الدوال)
create policy orders_select on public.orders for select
  using (company_id = (select public.my_company()) and ((select public.is_manager()) or driver_id = (select public.my_driver_id())));
create policy orders_write on public.orders for all
  using (company_id = (select public.my_company()) and (select public.is_manager()))
  with check (company_id = (select public.my_company()) and (select public.is_manager()));

create policy proofs_select on public.delivery_proofs for select
  using (company_id = (select public.my_company()) and ((select public.is_manager())
         or order_id in (select id from public.orders where driver_id = (select public.my_driver_id()))));
create policy events_select on public.order_events for select
  using (company_id = (select public.my_company()) and ((select public.is_manager()) or driver_id = (select public.my_driver_id())));
create policy ratings_select on public.ratings for select
  using (company_id = (select public.my_company()) and ((select public.is_manager()) or driver_id = (select public.my_driver_id())));
create policy complaints_all on public.complaints for all
  using (company_id = (select public.my_company()) and (select public.is_manager()))
  with check (company_id = (select public.my_company()) and (select public.is_manager()));
create policy violations_select on public.violations for select
  using (company_id = (select public.my_company()) and ((select public.is_manager()) or driver_id = (select public.my_driver_id())));
create policy violations_write on public.violations for all
  using (company_id = (select public.my_company()) and (select public.is_manager()))
  with check (company_id = (select public.my_company()) and (select public.is_manager()));
create policy push_tokens_own on public.push_tokens for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ===== تسجيل حساب جديد =====
-- أول حساب على المنصة يصير مدير منصة واصل. أي حساب جديد يختار: ينشئ شركة أو ينضم برمز دعوة.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.staff (user_id, email, approved, name)
  values (new.id, coalesce(new.email, ''), false, coalesce(new.raw_user_meta_data->>'name', ''));
  if not exists (select 1 from public.platform_admins) then
    insert into public.platform_admins (user_id) values (new.id);
  end if;
  return new;
end;
$$;

create or replace function public.create_company(p_name text, p_support_phone text default '') returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from public.staff where user_id = auth.uid() and company_id is not null and approved) then
    raise exception 'already in a company';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'name required'; end if;
  insert into public.companies (name, support_phone) values (trim(p_name), coalesce(p_support_phone, '')) returning id into v_id;
  update public.staff set company_id = v_id, role = 'owner', approved = true where user_id = auth.uid();
  return v_id;
end;
$$;

-- الانضمام برمز الدعوة: الحساب ينتظر موافقة مدير الشركة
create or replace function public.join_company(p_code text, p_as_driver boolean default false, p_name text default '') returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_company public.companies;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into v_company from public.companies where invite_code = upper(trim(p_code)) and active;
  if v_company.id is null then raise exception 'invalid code'; end if;
  if exists (select 1 from public.staff where user_id = auth.uid() and approved and company_id is not null) then
    raise exception 'already in a company';
  end if;
  update public.staff
     set company_id = v_company.id, approved = false,
         role = case when p_as_driver then 'driver' else 'dispatcher' end,
         name = coalesce(nullif(trim(p_name), ''), name)
   where user_id = auth.uid();
  return v_company.name;
end;
$$;

create or replace function public.leave_pending_company() returns void
language sql security definer set search_path to 'public' as $$
  update public.staff set company_id = null, role = 'dispatcher' where user_id = auth.uid() and not approved;
$$;

-- موافقة المدير: يحدد الدور، ولو سائق يربطه بسجل سائق (أو ينشئ واحد جديد)
create or replace function public.approve_staff(p_user uuid, p_role text, p_driver uuid default null, p_phone text default '') returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_staff public.staff; v_driver uuid := p_driver;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into v_staff from public.staff where user_id = p_user and company_id = public.my_company();
  if v_staff.user_id is null then raise exception 'not found'; end if;
  if p_role not in ('admin','dispatcher','driver') then raise exception 'bad role'; end if;
  if v_staff.role = 'owner' then raise exception 'cannot change owner'; end if;
  update public.staff set approved = true, role = p_role where user_id = p_user;
  if p_role = 'driver' then
    update public.drivers set user_id = null where user_id = p_user;
    if v_driver is null then
      insert into public.drivers (company_id, name, phone, vehicle, user_id)
      values (v_staff.company_id, coalesce(nullif(v_staff.name, ''), split_part(v_staff.email, '@', 1)), coalesce(p_phone, ''), 'دراجة نارية', p_user);
    else
      update public.drivers set user_id = p_user where id = v_driver and company_id = v_staff.company_id;
    end if;
  else
    update public.drivers set user_id = null where user_id = p_user;
  end if;
end;
$$;

-- ===== منطق الطلبات =====
create or replace function public.orders_before_write() returns trigger
language plpgsql set search_path to 'public' as $$
declare v_require_accept boolean;
begin
  new.updated_at := now();
  if new.driver_id is not null and new.status = 'new' then new.status := 'assigned'; end if;
  if new.driver_id is null and new.status in ('assigned','picked') then new.status := 'new'; end if;
  if tg_op = 'INSERT' or new.driver_id is distinct from old.driver_id then
    new.assigned_at := case when new.driver_id is null then null else now() end;
    select require_driver_accept into v_require_accept from public.companies where id = new.company_id;
    new.accepted_at := case when new.driver_id is not null and not coalesce(v_require_accept, false) then now() end;
  end if;
  if new.status = 'picked' and new.picked_at is null then new.picked_at := now(); end if;
  if new.status = 'picked' and new.accepted_at is null then new.accepted_at := now(); end if;
  if new.status = 'delivered' and new.delivered_at is null then new.delivered_at := now(); end if;
  if new.status = 'cancelled' and new.cancelled_at is null then new.cancelled_at := now(); end if;
  if new.status <> 'cancelled' then new.cancelled_at := null; end if;
  return new;
end;
$$;

-- إشعار جوال (Expo Push) لمجموعة مستخدمين — يشتغل لما التطبيق مسجّل رمز إشعارات
create or replace function public.send_push(p_users uuid[], p_title text, p_body text, p_data jsonb default '{}') returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', token, 'title', p_title, 'body', p_body, 'data', p_data, 'sound', 'default', 'channelId', 'orders'))
    into v_msgs from public.push_tokens where user_id = any(p_users);
  if v_msgs is null then return; end if;
  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := v_msgs,
    headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb
  );
exception when others then
  -- الإشعار ما يوقف حفظ الطلب أبداً
  raise warning 'push failed: %', sqlerrm;
end;
$$;

create or replace function public.company_managers(p_company uuid) returns uuid[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(user_id), '{}') from public.staff
  where company_id = p_company and approved and role in ('owner','admin','dispatcher');
$$;

create or replace function public.orders_after_write() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  v_type text;
  v_sla int;
  v_driver_user uuid;
begin
  perform public.refresh_driver_status(new.driver_id);
  if tg_op = 'UPDATE' and old.driver_id is distinct from new.driver_id then
    perform public.refresh_driver_status(old.driver_id);
  end if;

  if tg_op = 'INSERT' then
    insert into public.order_secrets (order_id) values (new.id) on conflict do nothing;
    insert into public.order_events (company_id, order_id, type, actor) values (new.company_id, new.id, 'created', auth.uid());
  end if;

  -- سجل الأحداث
  if new.driver_id is not null and (tg_op = 'INSERT' or new.driver_id is distinct from old.driver_id) then
    insert into public.order_events (company_id, order_id, type, driver_id, actor) values (new.company_id, new.id, 'assigned', new.driver_id, auth.uid());
    select user_id into v_driver_user from public.drivers where id = new.driver_id;
    if v_driver_user is not null then
      perform public.send_push(array[v_driver_user], 'طلب جديد لك #' || new.number || ' 🛵', coalesce(new.address, ''), jsonb_build_object('orderId', new.id));
    end if;
  elsif tg_op = 'UPDATE' and new.driver_id is null and old.driver_id is not null and new.status = 'new' then
    insert into public.order_events (company_id, order_id, type, driver_id, actor) values (new.company_id, new.id, 'unassigned', old.driver_id, auth.uid());
  end if;

  if tg_op = 'UPDATE' and new.accepted_at is not null and old.accepted_at is null and new.driver_id = old.driver_id then
    insert into public.order_events (company_id, order_id, type, driver_id, actor) values (new.company_id, new.id, 'accepted', new.driver_id, auth.uid());
  end if;

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    v_type := case
      when new.status = 'picked' then 'picked'
      when new.status = 'delivered' then 'delivered'
      when new.status = 'cancelled' then 'cancelled'
      when old.status = 'cancelled' then 'reopened'
    end;
    if v_type is not null then
      insert into public.order_events (company_id, order_id, type, driver_id, actor, note)
      values (new.company_id, new.id, v_type, new.driver_id, auth.uid(), case when v_type = 'cancelled' then new.cancel_reason end);
    end if;

    -- مخالفة تلقائية: تسليم متأخر عن وقت الخدمة المتفق عليه
    if new.status = 'delivered' and new.driver_id is not null then
      select sla_minutes into v_sla from public.companies where id = new.company_id;
      if new.delivered_at - new.created_at > make_interval(mins => v_sla) then
        insert into public.violations (company_id, driver_id, order_id, type, note, points)
        values (new.company_id, new.driver_id, new.id, 'late',
                'تأخير ' || round(extract(epoch from (new.delivered_at - new.created_at)) / 60) || ' دقيقة', 1);
      end if;
    end if;

    if new.status in ('delivered','cancelled') then
      perform public.send_push(public.company_managers(new.company_id),
        case when new.status = 'delivered' then '✅ تم تسليم طلب #' else '❌ تم إلغاء طلب #' end || new.number,
        coalesce(new.address, ''), jsonb_build_object('orderId', new.id));
    end if;
  end if;
  return null;
end;
$$;

-- ===== دوال السائق (السائق ما يعدّل الطلبات مباشرة) =====
create or replace function public.driver_respond(p_order uuid, p_accept boolean, p_reason text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_order public.orders; v_me uuid := public.my_driver_id();
begin
  select * into v_order from public.orders where id = p_order for update;
  if v_order.id is null or v_me is null or v_order.driver_id is distinct from v_me then raise exception 'not your order'; end if;
  if v_order.status <> 'assigned' then raise exception 'order not waiting'; end if;
  if p_accept then
    update public.orders set accepted_at = now() where id = p_order;
  else
    insert into public.order_events (company_id, order_id, type, driver_id, actor, note)
    values (v_order.company_id, p_order, 'rejected', v_me, auth.uid(), p_reason);
    insert into public.violations (company_id, driver_id, order_id, type, note, points)
    values (v_order.company_id, v_me, p_order, 'rejected', coalesce(p_reason, 'رفض الطلب'), 0);
    update public.orders set driver_id = null where id = p_order;
    perform public.send_push(public.company_managers(v_order.company_id), '⚠️ السائق رفض طلب #' || v_order.number,
      coalesce(p_reason, 'يحتاج تعيين سائق ثاني'), jsonb_build_object('orderId', p_order));
  end if;
end;
$$;

create or replace function public.driver_pickup(p_order uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_order public.orders; v_me uuid := public.my_driver_id();
begin
  select * into v_order from public.orders where id = p_order for update;
  if v_order.id is null or v_me is null or v_order.driver_id is distinct from v_me then raise exception 'not your order'; end if;
  if v_order.status <> 'assigned' then raise exception 'order not assigned'; end if;
  update public.orders set status = 'picked' where id = p_order;
end;
$$;

-- السائق يحدّث موقعه وحالته
create or replace function public.driver_ping(p_lat double precision, p_lng double precision, p_status text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := public.my_driver_id();
begin
  if v_me is null then raise exception 'not a driver'; end if;
  update public.drivers set
    lat = coalesce(p_lat, lat), lng = coalesce(p_lng, lng), last_seen = now(),
    status = case
      when p_status in ('available','offline') and status <> 'busy' then p_status
      when p_status = 'offline' then 'offline'
      when p_status is null and status = 'offline' then 'available'
      else status end
  where id = v_me;
end;
$$;

-- تأكيد التسليم مع الإثبات: الرمز يتحقق منه السيرفر، والسائق ما يقدر يشوفه
create or replace function public.confirm_delivery(
  p_order uuid, p_code text default null, p_photo_path text default null,
  p_signature text default null, p_lat double precision default null, p_lng double precision default null
) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_order public.orders; v_company public.companies; v_code text;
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
  insert into public.delivery_proofs (order_id, company_id, photo_path, signature_svg, lat, lng, otp_verified, recorded_by)
  values (p_order, v_order.company_id, p_photo_path, p_signature, p_lat, p_lng, v_ok, auth.uid())
  on conflict (order_id) do update set photo_path = excluded.photo_path, signature_svg = excluded.signature_svg,
    lat = excluded.lat, lng = excluded.lng, otp_verified = excluded.otp_verified, recorded_by = excluded.recorded_by, created_at = now();
  update public.orders set status = 'delivered' where id = p_order;
end;
$$;

-- المدير يقدر يشوف رمز التسليم (مثلاً لو العميل اتصل)
create or replace function public.get_delivery_code(p_order uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select s.delivery_code from public.order_secrets s join public.orders o on o.id = s.order_id
  where s.order_id = p_order and o.company_id = public.my_company() and public.is_manager();
$$;

-- ===== بوابة العميل (بدون تسجيل دخول، بالرمز السري) =====
drop function if exists public.track_order(uuid);
create function public.track_order(p_token uuid) returns json
language sql stable security definer set search_path to 'public' as $$
  select json_build_object(
    'number', o.number,
    'status', o.status,
    'items', o.items,
    'total', o.amount + o.delivery_fee,
    'address', o.address,
    'created_at', o.created_at,
    'assigned_at', o.assigned_at,
    'picked_at', o.picked_at,
    'delivered_at', o.delivered_at,
    'cancel_reason', case when o.status = 'cancelled' then o.cancel_reason end,
    'dest_lat', o.lat,
    'dest_lng', o.lng,
    'restaurant', r.name,
    'restaurant_lat', r.lat,
    'restaurant_lng', r.lng,
    'driver', case when o.status in ('assigned','picked') then split_part(d.name, ' ', 1) end,
    'driver_phone', case when o.status in ('assigned','picked') then d.phone end,
    'vehicle', case when o.status in ('assigned','picked') then d.vehicle end,
    'driver_lat', case when o.status in ('assigned','picked') then d.lat end,
    'driver_lng', case when o.status in ('assigned','picked') then d.lng end,
    'driver_seen', case when o.status in ('assigned','picked') then d.last_seen end,
    'delivery_code', case when o.status in ('new','assigned','picked') then s.delivery_code end,
    'company', c.name,
    'support_phone', c.support_phone,
    'sla_minutes', c.sla_minutes,
    -- متوسط وقت التوصيل للشركة آخر 30 يوم (للوقت المتوقع)
    'avg_minutes', (select round(avg(extract(epoch from (x.delivered_at - x.created_at)) / 60))
                    from public.orders x where x.company_id = o.company_id and x.status = 'delivered'
                    and x.delivered_at > now() - interval '30 days'),
    'avg_last_leg', (select round(avg(extract(epoch from (x.delivered_at - x.picked_at)) / 60))
                    from public.orders x where x.company_id = o.company_id and x.status = 'delivered'
                    and x.picked_at is not null and x.delivered_at > now() - interval '30 days'),
    'rating', (select json_build_object('driver', driver_stars, 'service', service_stars) from public.ratings where order_id = o.id),
    'can_rate', o.status = 'delivered' and o.delivered_at > now() - interval '7 days'
                and not exists (select 1 from public.ratings where order_id = o.id),
    'history', (select coalesce(json_agg(h order by h.created_at desc), '[]') from (
        select x.number, x.status, x.created_at, x.amount + x.delivery_fee as total, rr.name as restaurant, x.tracking_token as token
        from public.orders x left join public.restaurants rr on rr.id = x.restaurant_id
        where x.customer_id = o.customer_id and x.company_id = o.company_id and o.customer_id is not null
          and x.created_at > now() - interval '90 days'
        order by x.created_at desc limit 20) h),
    'complaints', (select coalesce(json_agg(json_build_object('category', k.category, 'message', k.message, 'status', k.status,
                     'resolution', k.resolution, 'created_at', k.created_at) order by k.created_at desc), '[]')
                   from public.complaints k where k.company_id = o.company_id
                     and (k.order_id = o.id or (o.customer_id is not null and k.customer_id = o.customer_id))
                     and k.created_at > now() - interval '90 days')
  )
  from public.orders o
  join public.companies c on c.id = o.company_id
  left join public.restaurants r on r.id = o.restaurant_id
  left join public.drivers d on d.id = o.driver_id
  left join public.order_secrets s on s.order_id = o.id
  where o.tracking_token = p_token
    and o.created_at > now() - interval '30 days';
$$;

create or replace function public.rate_order(p_token uuid, p_driver int, p_service int, p_comment text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where tracking_token = p_token;
  if v_order.id is null or v_order.status <> 'delivered' or v_order.delivered_at < now() - interval '7 days' then
    raise exception 'cannot rate';
  end if;
  insert into public.ratings (order_id, company_id, driver_id, driver_stars, service_stars, comment)
  values (v_order.id, v_order.company_id, v_order.driver_id, greatest(1, least(5, p_driver)), greatest(1, least(5, p_service)),
          nullif(left(trim(coalesce(p_comment, '')), 500), ''));
  if p_driver <= 2 and v_order.driver_id is not null then
    insert into public.violations (company_id, driver_id, order_id, type, note, points)
    values (v_order.company_id, v_order.driver_id, v_order.id, 'low_rating', 'تقييم ' || p_driver || '/5', 1);
  end if;
  perform public.send_push(public.company_managers(v_order.company_id), '⭐ تقييم جديد لطلب #' || v_order.number,
    'السائق ' || p_driver || '/5 · الخدمة ' || p_service || '/5', jsonb_build_object('orderId', v_order.id));
end;
$$;

create or replace function public.submit_complaint(p_token uuid, p_category text, p_message text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where tracking_token = p_token and created_at > now() - interval '30 days';
  if v_order.id is null then raise exception 'not found'; end if;
  if coalesce(trim(p_message), '') = '' then raise exception 'message required'; end if;
  -- حماية بسيطة من الإغراق: 5 شكاوى كحد أقصى لكل طلب
  if (select count(*) from public.complaints where order_id = v_order.id) >= 5 then raise exception 'too many'; end if;
  insert into public.complaints (company_id, order_id, customer_id, driver_id, source, category, message)
  values (v_order.company_id, v_order.id, v_order.customer_id, v_order.driver_id, 'customer',
          case when p_category in ('late','driver','order','payment','other') then p_category else 'other' end,
          left(trim(p_message), 1000));
  perform public.send_push(public.company_managers(v_order.company_id), '📣 شكوى جديدة على طلب #' || v_order.number,
    left(trim(p_message), 100), jsonb_build_object('orderId', v_order.id));
end;
$$;

-- ===== إدارة المنصة =====
create or replace function public.platform_overview() returns json
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  return (select coalesce(json_agg(x order by x.created_at desc), '[]') from (
    select c.id, c.name, c.active, c.invite_code, c.support_phone, c.created_at,
      (select count(*) from public.staff s where s.company_id = c.id and s.approved) as staff,
      (select count(*) from public.drivers d where d.company_id = c.id) as drivers,
      (select count(*) from public.orders o where o.company_id = c.id and o.created_at > now() - interval '30 days') as orders_30d,
      (select coalesce(sum(o.delivery_fee), 0) from public.orders o where o.company_id = c.id and o.status = 'delivered'
         and o.created_at > now() - interval '30 days') as fees_30d,
      (select round(avg((r.driver_stars + r.service_stars) / 2.0), 2) from public.ratings r where r.company_id = c.id) as rating,
      (select count(*) from public.complaints k where k.company_id = c.id and k.status <> 'resolved') as open_complaints,
      (select email from public.staff s where s.company_id = c.id and s.role = 'owner' limit 1) as owner_email
    from public.companies c) x);
end;
$$;

create or replace function public.platform_set_company_active(p_company uuid, p_active boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  update public.companies set active = p_active where id = p_company;
end;
$$;

-- ===== صلاحيات تنفيذ الدوال =====
revoke execute on function public.send_push(uuid[], text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.company_managers(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_driver_status(uuid) from public, anon, authenticated;
revoke execute on function public.create_company(text, text) from anon;
revoke execute on function public.join_company(text, boolean, text) from anon;
revoke execute on function public.approve_staff(uuid, text, uuid, text) from anon;
revoke execute on function public.driver_respond(uuid, boolean, text) from anon;
revoke execute on function public.driver_pickup(uuid) from anon;
revoke execute on function public.driver_ping(double precision, double precision, text) from anon;
revoke execute on function public.confirm_delivery(uuid, text, text, text, double precision, double precision) from anon;
revoke execute on function public.get_delivery_code(uuid) from anon;
revoke execute on function public.platform_overview() from anon;
revoke execute on function public.platform_set_company_active(uuid, boolean) from anon;
grant execute on function public.track_order(uuid) to anon, authenticated;
grant execute on function public.rate_order(uuid, int, int, text) to anon, authenticated;
grant execute on function public.submit_complaint(uuid, text, text) to anon, authenticated;

-- ===== صور إثبات التسليم (Storage) =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs', 'proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy proofs_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'proofs' and (storage.foldername(name))[1] = (select public.my_company())::text and (select public.is_staff()));
create policy proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'proofs' and (storage.foldername(name))[1] = (select public.my_company())::text and (select public.is_staff()));

-- ===== التحديث المباشر =====
alter publication supabase_realtime add table public.companies, public.complaints, public.ratings, public.violations, public.delivery_proofs, public.order_events;
