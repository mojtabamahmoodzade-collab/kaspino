alter table public.guest_booking_requests add column if not exists customer_message text;
drop policy if exists "staff read own guest booking requests" on public.guest_booking_requests;
create policy "staff read own guest booking requests" on public.guest_booking_requests for select to authenticated
using (salon_id=(select private.current_salon_id()) and exists(select 1 from public.salon_staff ss where ss.id=guest_booking_requests.staff_id and ss.salon_id=guest_booking_requests.salon_id and ss.profile_id=(select auth.uid()) and ss.is_active=true));
create or replace function public.vida_public_catalog(p_salon_slug text)
returns table(service_id uuid,category text,service_name text,description text,price numeric,price_text text,duration_minutes integer,is_active boolean,staff_id uuid,specialist_name text,job_title text,staff_profile_ready boolean)
language sql stable security definer set search_path='pg_catalog','public' as $function$
select s.id,s.category,s.name,s.description,s.price,s.price_text,s.duration_minutes,s.is_active,ss.id,ss.full_name,ss.job_title,(ss.profile_id is not null and ss.is_active=true)
from public.services s join public.salons a on a.id=s.salon_id
left join public.staff_service_links l on l.service_id=s.id and l.salon_id=s.salon_id
left join public.salon_staff ss on ss.id=l.staff_id and ss.salon_id=s.salon_id and ss.is_active=true
where a.slug=p_salon_slug and a.slug='vida-mehran'
order by s.category,s.sort_order,s.name,ss.full_name;
$function$;
grant execute on function public.vida_public_catalog(text) to anon,authenticated;
create or replace function public.vida_guest_booking(p_salon_slug text,p_customer_name text,p_phone text,p_service_id uuid,p_staff_id uuid,p_starts_at timestamptz,p_message text)
returns uuid language plpgsql security definer set search_path='pg_catalog','public' as $function$
declare v_salon_id uuid;v_service public.services%rowtype;v_staff public.salon_staff%rowtype;v_request_id uuid;v_phone text;v_message text;
begin
if p_salon_slug<>'vida-mehran' then raise exception 'سالن معتبر نیست.';end if;
v_phone:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');v_message:=left(trim(coalesce(p_message,'')),500);
if char_length(trim(coalesce(p_customer_name,'')))<2 or char_length(trim(p_customer_name))>100 then raise exception 'نام مشتری معتبر نیست.';end if;
if char_length(v_phone)<10 or char_length(v_phone)>15 then raise exception 'شماره تماس معتبر نیست.';end if;
if p_starts_at is null or p_starts_at<now()+interval '1 hour' or p_starts_at>now()+interval '90 days' then raise exception 'زمان نوبت باید حداقل یک ساعت بعد و حداکثر تا ۹۰ روز آینده باشد.';end if;
select id into v_salon_id from public.salons where slug=p_salon_slug;if v_salon_id is null then raise exception 'سالن پیدا نشد.';end if;
select * into v_service from public.services where id=p_service_id and salon_id=v_salon_id and is_active=true;
if not found or v_service.duration_minutes is null then raise exception 'خدمت یا مدت اجرای آن معتبر نیست.';end if;
select * into v_staff from public.salon_staff where id=p_staff_id and salon_id=v_salon_id and is_active=true;
if not found or v_staff.profile_id is null then raise exception 'حساب کاربری متخصص برای دریافت درخواست فعال نیست.';end if;
if not exists(select 1 from public.staff_service_links where salon_id=v_salon_id and staff_id=v_staff.id and service_id=v_service.id) then raise exception 'این متخصص خدمت انتخاب‌شده را ارائه نمی‌کند.';end if;
perform pg_advisory_xact_lock(hashtext(p_staff_id::text),hashtext((p_starts_at at time zone 'Asia/Tehran')::date::text));
if not exists(select 1 from public.vida_available_slots(p_salon_slug,p_service_id,p_staff_id,(p_starts_at at time zone 'Asia/Tehran')::date) x where x.slot_start=p_starts_at) then raise exception 'این ساعت دیگر آزاد نیست؛ زمان دیگری انتخاب کنید.';end if;
if (select count(*) from public.guest_booking_requests where salon_id=v_salon_id and phone=v_phone and created_at>now()-interval '1 hour')>=5 then raise exception 'تعداد درخواست‌ها زیاد است؛ یک ساعت دیگر دوباره تلاش کنید.';end if;
insert into public.guest_booking_requests(salon_id,customer_name,phone,service_id,service_name,service_price,duration_minutes,starts_at,staff_id,customer_message)
values(v_salon_id,trim(p_customer_name),v_phone,v_service.id,v_service.name,v_service.price,v_service.duration_minutes,p_starts_at,v_staff.id,v_message) returning id into v_request_id;
insert into public.manager_notifications(salon_id,actor_name,event_type,message,details)
values(v_salon_id,trim(p_customer_name),'guest_booking','درخواست نوبت مهمان: '||trim(p_customer_name)||' · '||v_service.name,
jsonb_build_object('request_id',v_request_id,'phone',v_phone,'service_id',v_service.id,'service_name',v_service.name,'staff_id',v_staff.id,'staff_name',v_staff.full_name,'price',v_service.price,'starts_at',p_starts_at,'customer_message',v_message));
insert into public.staff_notifications(salon_id,recipient_profile_id,guest_request_id,title,body)
values(v_salon_id,v_staff.profile_id,v_request_id,'درخواست رزرو جدید','درخواست نوبت از طرف '||trim(p_customer_name)||' برای خدمت '||v_service.name||' در '||to_char(p_starts_at at time zone 'Asia/Tehran','YYYY/MM/DD HH24:MI')||case when v_message<>'' then ' · پیام مشتری: '||v_message else '' end);
return v_request_id;
end;
$function$;
grant execute on function public.vida_guest_booking(text,text,text,uuid,uuid,timestamptz,text) to anon,authenticated;