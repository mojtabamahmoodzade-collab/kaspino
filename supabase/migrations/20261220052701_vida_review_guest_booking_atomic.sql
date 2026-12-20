create or replace function public.vida_review_guest_booking(
  p_request_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_manager public.profiles%rowtype;
  v_request public.guest_booking_requests%rowtype;
  v_staff public.salon_staff%rowtype;
  v_service public.services%rowtype;
  v_customer_id uuid;
  v_appointment_id uuid;
  v_duration integer;
begin
  select * into v_manager
  from public.profiles
  where id = auth.uid()
    and role = 'owner'
    and is_active = true;

  if not found then
    raise exception 'فقط مدیر فعال سالن می‌تواند درخواست رزرو را بررسی کند.';
  end if;

  if p_decision is null or p_decision not in ('confirmed', 'rejected') then
    raise exception 'وضعیت انتخاب‌شده معتبر نیست.';
  end if;

  select * into v_request
  from public.guest_booking_requests
  where id = p_request_id
    and salon_id = v_manager.salon_id
  for update;

  if not found then
    raise exception 'درخواست رزرو در این سالن پیدا نشد.';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'این درخواست قبلاً بررسی شده است.';
  end if;

  if p_decision = 'rejected' then
    update public.guest_booking_requests
    set status = 'rejected'
    where id = v_request.id and salon_id = v_manager.salon_id;
    return jsonb_build_object('success', true, 'status', 'rejected');
  end if;

  select * into v_staff
  from public.salon_staff
  where id = v_request.staff_id
    and salon_id = v_manager.salon_id
    and is_active = true
    and profile_id is not null;

  if not found then
    raise exception 'حساب متخصص برای این رزرو فعال نیست.';
  end if;

  select * into v_service
  from public.services
  where id = v_request.service_id
    and salon_id = v_manager.salon_id
    and is_active = true;

  if not found then
    raise exception 'خدمت انتخاب‌شده دیگر فعال نیست.';
  end if;

  v_duration := coalesce(v_request.duration_minutes, v_service.duration_minutes, 60);

  if exists (
    select 1
    from public.appointments a
    where a.salon_id = v_manager.salon_id
      and a.staff_profile_id = v_staff.profile_id
      and a.status not in ('cancelled', 'no_show')
      and a.starts_at < v_request.starts_at + make_interval(mins => v_duration)
      and coalesce(a.ends_at, a.starts_at + interval '60 minutes') > v_request.starts_at
  ) then
    raise exception 'این ساعت توسط نوبت دیگری اشغال شده است؛ درخواست را رد کنید و زمان دیگری پیشنهاد دهید.';
  end if;

  select id into v_customer_id
  from public.customers
  where salon_id = v_manager.salon_id
    and phone = v_request.phone
  order by created_at asc
  limit 1;

  if v_customer_id is null then
    insert into public.customers(salon_id, full_name, phone)
    values(v_manager.salon_id, v_request.customer_name, v_request.phone)
    returning id into v_customer_id;
  end if;

  insert into public.appointments(
    salon_id, customer_id, service_id, staff_profile_id,
    starts_at, ends_at, status, notes, created_by
  )
  values(
    v_manager.salon_id, v_customer_id, v_service.id, v_staff.profile_id,
    v_request.starts_at,
    v_request.starts_at + make_interval(mins => v_duration),
    'confirmed',
    'رزرو ثبت‌شده از پنل مهمان',
    auth.uid()
  )
  returning id into v_appointment_id;

  update public.guest_booking_requests
  set status = 'confirmed'
  where id = v_request.id
    and salon_id = v_manager.salon_id
    and status = 'pending';

  if not found then
    raise exception 'وضعیت درخواست تغییر کرد؛ عملیات لغو شد.';
  end if;

  return jsonb_build_object(
    'success', true,
    'status', 'confirmed',
    'appointment_id', v_appointment_id
  );
end;
$function$;

revoke all on function public.vida_review_guest_booking(uuid, text) from public;
revoke all on function public.vida_review_guest_booking(uuid, text) from anon;
grant execute on function public.vida_review_guest_booking(uuid, text) to authenticated;
