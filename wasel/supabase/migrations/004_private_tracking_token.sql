-- رابط التتبع يفتح رمز التسليم للعميل، فلازم ما يوصله السائق.
-- ننقل رمز التتبع من جدول الطلبات (اللي يقرأه السائق) إلى order_secrets (بدون صلاحيات قراءة مباشرة).

alter table public.order_secrets add column if not exists tracking_token uuid not null default gen_random_uuid();
update public.order_secrets s set tracking_token = o.tracking_token
  from public.orders o where o.id = s.order_id and o.tracking_token is not null;
create unique index if not exists order_secrets_tracking_token_key on public.order_secrets (tracking_token);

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
        select x.number, x.status, x.created_at, x.amount + x.delivery_fee as total, rr.name as restaurant, xs.tracking_token as token
        from public.orders x left join public.restaurants rr on rr.id = x.restaurant_id
        left join public.order_secrets xs on xs.order_id = x.id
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
  where s.tracking_token = p_token
    and o.created_at > now() - interval '30 days';
$$;

create or replace function public.rate_order(p_token uuid, p_driver int, p_service int, p_comment text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_order public.orders;
begin
  select o.* into v_order from public.orders o join public.order_secrets s on s.order_id = o.id where s.tracking_token = p_token;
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
  select o.* into v_order from public.orders o join public.order_secrets s on s.order_id = o.id
  where s.tracking_token = p_token and o.created_at > now() - interval '30 days';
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


alter table public.orders drop column if exists tracking_token;

-- المدير يجيب رابط التتبع لطلب من شركته
create or replace function public.get_tracking_token(p_order uuid) returns uuid
language sql stable security definer set search_path to 'public' as $$
  select s.tracking_token from public.order_secrets s join public.orders o on o.id = s.order_id
  where s.order_id = p_order and o.company_id = public.my_company() and public.is_manager();
$$;

revoke execute on function public.get_tracking_token(uuid) from public, anon;
grant execute on function public.get_tracking_token(uuid) to authenticated;
revoke execute on function public.track_order(uuid) from public;
grant execute on function public.track_order(uuid) to anon, authenticated;
