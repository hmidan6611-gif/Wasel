-- لوحة المنصة: الباقة وحالة الاشتراك والفواتير المعلقة لكل شركة
create or replace function public.platform_overview() returns json
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  return (select coalesce(json_agg(x order by x.created_at desc), '[]') from (
    select c.id, c.name, c.active, c.invite_code, c.support_phone, c.created_at,
      c.plan, c.billing_cycle, c.trial_ends_at, c.paid_until, c.custom_price,
      public.subscription_state(c.id) as state,
      (select count(*) from public.staff s where s.company_id = c.id and s.approved) as staff,
      (select count(*) from public.drivers d where d.company_id = c.id) as drivers,
      (select count(*) from public.orders o where o.company_id = c.id and o.created_at > now() - interval '30 days') as orders_30d,
      (select coalesce(sum(o.delivery_fee), 0) from public.orders o where o.company_id = c.id and o.status = 'delivered'
         and o.created_at > now() - interval '30 days') as fees_30d,
      (select round(avg((r.driver_stars + r.service_stars) / 2.0), 2) from public.ratings r where r.company_id = c.id) as rating,
      (select count(*) from public.complaints k where k.company_id = c.id and k.status <> 'resolved') as open_complaints,
      (select email from public.staff s where s.company_id = c.id and s.role = 'owner' limit 1) as owner_email,
      (select coalesce(sum(i.amount), 0) from public.invoices i where i.company_id = c.id and i.status = 'paid') as revenue,
      (select json_build_object('id', i.id, 'number', i.number, 'plan', i.plan, 'cycle', i.cycle, 'amount', i.amount,
              'method', i.method, 'created_at', i.created_at)
         from public.invoices i where i.company_id = c.id and i.status = 'pending'
         order by i.created_at desc limit 1) as pending_invoice
    from public.companies c) x);
end;
$$;
