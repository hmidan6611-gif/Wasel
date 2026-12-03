-- =====================================================================
-- واصل — هيكل قاعدة البيانات (Supabase / Postgres)
-- نسخة مطابقة لمشروع wasel-delivery الحالي، للتوثيق ولإنشاء مشروع جديد.
-- لإنشاء مشروع جديد: افتح SQL Editor في Supabase والصق الملف كامل.
-- =====================================================================

-- ===== الجداول =====
create table if not exists public.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  approved boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text,
  phone text default '',
  address text default '',
  lat double precision default 29.3759,
  lng double precision default 47.9774,
  created_at timestamptz default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text,
  phone text default '',
  address text default '',
  created_at timestamptz default now()
);

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  name text,
  phone text default '',
  vehicle text default '',
  status text default 'offline' check (status in ('available','busy','offline')),
  lat double precision default 29.3759,
  lng double precision default 47.9774,
  last_seen timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 1001) unique,
  customer_id uuid references public.customers(id) on delete set null,
  restaurant_id uuid references public.restaurants(id) on delete set null,
  driver_id uuid references public.drivers(id) on delete set null,
  items text,
  amount numeric default 0,
  delivery_fee numeric default 0,
  address text default '',
  notes text,
  status text default 'new' check (status in ('new','assigned','picked','delivered','cancelled')),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  delivered_at timestamptz,
  tracking_token uuid default gen_random_uuid()
);

-- ===== الصلاحيات =====
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and approved);
$$;

-- أول حساب يتسجّل يصير معتمد (المدير)، والباقي ينتظرون الموافقة
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.staff (user_id, email, approved)
  values (new.id, coalesce(new.email, ''), not exists (select 1 from public.staff where approved));
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.staff enable row level security;
alter table public.restaurants enable row level security;
alter table public.customers enable row level security;
alter table public.drivers enable row level security;
alter table public.orders enable row level security;

create policy staff_select on public.staff for select using ((user_id = (select auth.uid())) or (select public.is_staff()));
create policy staff_update on public.staff for update using ((select public.is_staff())) with check ((select public.is_staff()));
create policy staff_delete on public.staff for delete using ((select public.is_staff()) and user_id <> (select auth.uid()));
create policy restaurants_all on public.restaurants for all using ((select public.is_staff())) with check ((select public.is_staff()));
create policy customers_all on public.customers for all using ((select public.is_staff())) with check ((select public.is_staff()));
create policy drivers_all on public.drivers for all using ((select public.is_staff())) with check ((select public.is_staff()));
create policy orders_all on public.orders for all using ((select public.is_staff())) with check ((select public.is_staff()));

-- ===== منطق الطلبات التلقائي =====
create or replace function public.orders_before_write() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  new.updated_at := now();
  if new.driver_id is not null and new.status = 'new' then new.status := 'assigned'; end if;
  if new.driver_id is null and new.status in ('assigned','picked') then new.status := 'new'; end if;
  if new.status = 'delivered' and new.delivered_at is null then new.delivered_at := now(); end if;
  return new;
end;
$$;

create or replace function public.refresh_driver_status(p_driver uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_driver is null then return; end if;
  if exists (select 1 from public.orders where driver_id = p_driver and status in ('assigned','picked')) then
    update public.drivers set status = 'busy' where id = p_driver and status <> 'busy';
  else
    update public.drivers set status = 'available' where id = p_driver and status = 'busy';
  end if;
end;
$$;

create or replace function public.orders_after_write() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.refresh_driver_status(new.driver_id);
  if tg_op = 'UPDATE' and old.driver_id is distinct from new.driver_id then
    perform public.refresh_driver_status(old.driver_id);
  end if;
  return null;
end;
$$;

create trigger orders_before_write before insert or update on public.orders for each row execute function public.orders_before_write();
create trigger orders_after_write after insert or update on public.orders for each row execute function public.orders_after_write();

-- ===== صفحة تتبع العميل (بدون تسجيل دخول، بالرمز السري، صالحة يومين) =====
create or replace function public.track_order(p_token uuid) returns json
language sql stable security definer set search_path to 'public' as $$
  select json_build_object(
    'number', o.number,
    'status', o.status,
    'created_at', o.created_at,
    'delivered_at', o.delivered_at,
    'restaurant', r.name,
    'restaurant_lat', r.lat,
    'restaurant_lng', r.lng,
    'driver', case when o.status in ('assigned','picked') then split_part(d.name, ' ', 1) end,
    'driver_lat', case when o.status = 'picked' then d.lat end,
    'driver_lng', case when o.status = 'picked' then d.lng end,
    'driver_seen', case when o.status = 'picked' then d.last_seen end
  )
  from public.orders o
  left join public.restaurants r on r.id = o.restaurant_id
  left join public.drivers d on d.id = o.driver_id
  where o.tracking_token = p_token
    and o.created_at > now() - interval '2 days';
$$;

-- ===== التحديث المباشر (Realtime) =====
alter publication supabase_realtime add table public.restaurants, public.customers, public.drivers, public.orders;
