-- إغلاق تنفيذ الدوال الداخلية عن الزوار (anon): الصلاحية الافتراضية تجي من PUBLIC
do $$
declare f text;
begin
  foreach f in array array[
    'approve_staff(uuid, text, uuid, text)', 'confirm_delivery(uuid, text, text, text, double precision, double precision)',
    'create_company(text, text)', 'driver_pickup(uuid)', 'driver_ping(double precision, double precision, text)',
    'driver_respond(uuid, boolean, text)', 'get_delivery_code(uuid)', 'join_company(text, boolean, text)',
    'leave_pending_company()', 'platform_overview()', 'platform_set_company_active(uuid, boolean)',
    'is_admin()', 'is_manager()', 'is_platform_admin()', 'is_staff()', 'my_company()', 'my_driver_id()', 'my_role()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
