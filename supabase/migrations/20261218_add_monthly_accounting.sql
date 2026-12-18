-- KASPINO monthly salon accounting
create table if not exists public.financial_entries (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons(id) on delete cascade,
  entry_type text not null check (entry_type in ('income','expense')),
  category text not null check (category in ('service','materials','other')),
  amount numeric(14,2) not null check (amount > 0),
  staff_profile_id uuid null references public.profiles(id) on delete set null,
  entry_date date not null default current_date,
  description text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists financial_entries_salon_date_idx on public.financial_entries(salon_id, entry_date desc);
alter table public.financial_entries enable row level security;
grant select, insert, update, delete on public.financial_entries to authenticated;
create policy "owners manage financial entries" on public.financial_entries
for all to authenticated
using (salon_id=(select private.current_salon_id()) and (select private.current_profile_role())='owner')
with check (salon_id=(select private.current_salon_id()) and (select private.current_profile_role())='owner');

create table if not exists public.salon_staff (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons(id) on delete cascade,
  full_name text not null,
  job_title text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (salon_id, full_name)
);
alter table public.financial_entries add column if not exists staff_member_id uuid references public.salon_staff(id) on delete set null;
alter table public.financial_entries drop constraint if exists financial_entry_category_type;
alter table public.financial_entries add constraint financial_entry_category_type check (
  (entry_type='income' and category='service' and staff_member_id is not null)
  or (entry_type='expense' and category in ('materials','other') and staff_member_id is null)
);
create index if not exists financial_entries_staff_member_date_idx on public.financial_entries(salon_id, staff_member_id, entry_date desc);
alter table public.salon_staff enable row level security;
grant select, insert, update, delete on public.salon_staff to authenticated;
create policy "owners manage salon staff directory" on public.salon_staff
for all to authenticated
using (salon_id=(select private.current_salon_id()) and (select private.current_profile_role())='owner')
with check (salon_id=(select private.current_salon_id()) and (select private.current_profile_role())='owner');
insert into public.salon_staff (salon_id,full_name,job_title)
select s.id,v.full_name,v.job_title from public.salons s
cross join (values
 ('آرزو آشوری','سالن‌دار ارشد'),
 ('زهرا بهرامی','لاین رنگ'),
 ('فاطی بهرامی','لاین ناخن'),
 ('رویا شاهمحمدی','لاین بافت')
) as v(full_name,job_title)
where s.slug='vida-mehran'
on conflict (salon_id,full_name) do update set job_title=excluded.job_title;

alter table public.payments add column if not exists staff_member_id uuid references public.salon_staff(id) on delete set null;
create index if not exists payments_salon_staff_paid_at_idx on public.payments(salon_id, staff_member_id, paid_at desc);
