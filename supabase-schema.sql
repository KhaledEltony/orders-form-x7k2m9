-- ============================================================
--  طلبيات المناطق — مشروع العبور
--  مخطط قاعدة البيانات المشتركة (Supabase / Postgres) + سياسات RLS
--  التشغيل: SQL Editor → الصق الملف كله → Run (آمن للتكرار: if not exists)
--  القاعدة: كل جدول محمي بـRLS، والصلاحية بتتحدد من دور المستخدم في profiles
-- ============================================================

-- ---------- 0) الأنواع ----------
do $$ begin
  create type app_role as enum ('entry','ship','admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type order_status as enum ('draft','confirmed','loading','shipped','notarrived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ticket_status as enum ('open','approved','rejected');
exception when duplicate_object then null; end $$;

-- ---------- 1) الحسابات والأدوار ----------
create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  role        app_role not null default 'entry',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- دور المستخدم الحالي (security definer علشان تتقرأ من غير recursion)
create or replace function current_role_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role::text from profiles where id = auth.uid() and active), '')
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid() and active), false)
$$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select active from profiles where id = auth.uid()), false)
$$;

alter table profiles enable row level security;

drop policy if exists p_profiles_self on profiles;
create policy p_profiles_self on profiles for select to authenticated
  using (id = auth.uid() or is_admin());

drop policy if exists p_profiles_admin_write on profiles;
create policy p_profiles_admin_write on profiles for all to authenticated
  using (is_admin()) with check (is_admin());

-- ---------- 2) الأصناف والمناطق ----------
create table if not exists items (
  code     text primary key,
  name     text not null,
  category text not null default '',
  unit     text not null default 'فرط',
  active   boolean not null default true
);

create table if not exists regions (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

alter table items enable row level security;
alter table regions enable row level security;

drop policy if exists p_items_read on items;
create policy p_items_read on items for select to authenticated using (is_staff());
drop policy if exists p_items_admin on items;
create policy p_items_admin on items for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists p_regions_read on regions;
create policy p_regions_read on regions for select to authenticated using (is_staff());
drop policy if exists p_regions_admin on regions;
create policy p_regions_admin on regions for all to authenticated using (is_admin()) with check (is_admin());
drop policy if exists p_regions_entry_add on regions;
create policy p_regions_entry_add on regions for insert to authenticated
  with check (current_role_name() in ('entry','admin'));

-- ---------- 3) الطلبيات ----------
create table if not exists orders (
  id           uuid primary key default gen_random_uuid(),
  day          date not null,
  module       text not null default 'العبور',
  region_id    uuid not null references regions(id) on delete restrict,
  status       order_status not null default 'draft',
  invoice_url  text,
  created_by   uuid references profiles(id),
  confirmed_by uuid references profiles(id),
  confirmed_at timestamptz,
  ship_officer text, ship_helper text, ship_gate text,
  arrive_at    timestamptz, ship_end_at timestamptz,
  updated_at   timestamptz not null default now(),
  unique (day, module, region_id)
);

create table if not exists order_lines (
  order_id   uuid not null references orders(id) on delete cascade,
  item_code  text not null references items(code) on delete restrict,
  qty        integer not null default 0,
  skip       integer not null default 0,
  loaded     integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (order_id, item_code)
);

alter table orders enable row level security;
alter table order_lines enable row level security;

-- entry يشوف الكل، الشحن مايشوفش المسودات، الأدمن الكل
drop policy if exists p_orders_read on orders;
create policy p_orders_read on orders for select to authenticated
  using (is_admin() or current_role_name() = 'entry' or (current_role_name() = 'ship' and status <> 'draft'));

drop policy if exists p_orders_entry_write on orders;
create policy p_orders_entry_write on orders for insert to authenticated
  with check (current_role_name() in ('entry','admin'));

drop policy if exists p_orders_entry_update on orders;
create policy p_orders_entry_update on orders for update to authenticated
  using (current_role_name() = 'entry' and status = 'draft')
  with check (current_role_name() = 'entry' and status = 'draft');

drop policy if exists p_orders_confirm on orders;
create policy p_orders_confirm on orders for update to authenticated
  using (current_role_name() = 'entry' and status in ('draft','confirmed'))
  with check (current_role_name() = 'entry' and status in ('confirmed'));

drop policy if exists p_orders_ship_update on orders;
create policy p_orders_ship_update on orders for update to authenticated
  using (current_role_name() = 'ship' and status in ('confirmed','loading','shipped','notarrived'))
  with check (current_role_name() = 'ship');

drop policy if exists p_orders_admin on orders;
create policy p_orders_admin on orders for all to authenticated using (is_admin()) with check (is_admin());

-- سطور الطلبيات بتتبع الطلبية
drop policy if exists p_lines_read on order_lines;
create policy p_lines_read on order_lines for select to authenticated
  using (exists (select 1 from orders o where o.id = order_id));

drop policy if exists p_lines_write on order_lines;
create policy p_lines_write on order_lines for insert to authenticated
  with check (current_role_name() in ('entry','admin'));

drop policy if exists p_lines_update on order_lines;
create policy p_lines_update on order_lines for update to authenticated
  using (is_admin() or current_role_name() = 'entry' or current_role_name() = 'ship')
  with check (is_admin() or current_role_name() in ('entry','ship'));

-- ---------- 4) الأرصدة ----------
create table if not exists balances (
  day         date not null,
  item_code   text not null references items(code) on delete cascade,
  opening     integer not null default 0,
  drawn       integer not null default 0,
  total       integer not null default 0,
  uploaded_by uuid references profiles(id),
  updated_at  timestamptz not null default now(),
  primary key (day, item_code)
);

alter table balances enable row level security;
drop policy if exists p_bal_read on balances;
create policy p_bal_read on balances for select to authenticated using (is_staff());
drop policy if exists p_bal_write on balances;
create policy p_bal_write on balances for all to authenticated
  using (current_role_name() in ('entry','admin')) with check (current_role_name() in ('entry','admin'));

-- ---------- 5) طلبات التعديل (تيكتس) ----------
create table if not exists tickets (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders(id) on delete cascade,
  requested_by uuid references profiles(id),
  req_role    text,
  kind        text not null default 'edit',       -- edit | undo | add
  note        text,
  changes     jsonb not null default '[]'::jsonb, -- [{item_code, qty, prev}]
  status      ticket_status not null default 'open',
  decided_by  uuid references profiles(id),
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);

alter table tickets enable row level security;
drop policy if exists p_tk_read on tickets;
create policy p_tk_read on tickets for select to authenticated
  using (is_admin() or requested_by = auth.uid() or current_role_name() = 'ship');
drop policy if exists p_tk_insert on tickets;
create policy p_tk_insert on tickets for insert to authenticated
  with check (current_role_name() in ('entry','ship','admin'));
drop policy if exists p_tk_decide on tickets;
create policy p_tk_decide on tickets for update to authenticated
  using (is_admin()) with check (is_admin());

-- ---------- 6) الجرد ----------
create table if not exists inventory_sessions (
  id         uuid primary key default gen_random_uuid(),
  day        date not null,
  team       text not null check (team in ('bakery','pasta')),  -- مخبوزات | مكرونة+نودلز
  status     text not null default 'open',                      -- open | matched | mismatched | signed
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (day, team)
);

create table if not exists inventory_lines (
  session_id uuid not null references inventory_sessions(id) on delete cascade,
  item_code  text not null references items(code) on delete cascade,
  remaining  integer not null default 0,
  actual     integer,
  primary key (session_id, item_code)
);

alter table inventory_sessions enable row level security;
alter table inventory_lines enable row level security;

drop policy if exists p_inv_s_read on inventory_sessions;
create policy p_inv_s_read on inventory_sessions for select to authenticated using (is_staff());
drop policy if exists p_inv_s_write on inventory_sessions;
create policy p_inv_s_write on inventory_sessions for all to authenticated
  using (current_role_name() in ('entry','admin')) with check (current_role_name() in ('entry','admin'));

drop policy if exists p_inv_l_read on inventory_lines;
create policy p_inv_l_read on inventory_lines for select to authenticated using (is_staff());
drop policy if exists p_inv_l_write on inventory_lines;
create policy p_inv_l_write on inventory_lines for all to authenticated
  using (current_role_name() in ('entry','admin')) with check (current_role_name() in ('entry','admin'));

-- ---------- 7) الحضور ----------
create table if not exists employees (
  id      uuid primary key default gen_random_uuid(),
  name    text not null unique,
  code    text,
  team    text,
  active  boolean not null default true
);

create table if not exists attendance (
  day         date not null,
  employee_id uuid not null references employees(id) on delete cascade,
  status      text not null default 'present' check (status in ('present','absent')),
  role_shift  text,
  recorded_by uuid references profiles(id),
  created_at  timestamptz not null default now(),
  primary key (day, employee_id)
);

alter table employees enable row level security;
alter table attendance enable row level security;

drop policy if exists p_emp_read on employees;
create policy p_emp_read on employees for select to authenticated using (is_staff());
drop policy if exists p_emp_admin on employees;
create policy p_emp_admin on employees for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists p_att_read on attendance;
create policy p_att_read on attendance for select to authenticated using (is_staff());
drop policy if exists p_att_write on attendance;
create policy p_att_write on attendance for all to authenticated
  using (current_role_name() in ('entry','ship','admin')) with check (current_role_name() in ('entry','ship','admin'));

-- ---------- 8) سجل التعديلات والإشعارات ----------
create table if not exists audit_log (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  actor   uuid references profiles(id),
  role    text,
  day     date,
  region  text,
  field   text,
  key     text,
  val     jsonb,
  prev    jsonb,
  device  text,
  op_id   text unique
);

alter table audit_log enable row level security;
drop policy if exists p_audit_insert on audit_log;
create policy p_audit_insert on audit_log for insert to authenticated with check (is_staff());
drop policy if exists p_audit_read on audit_log;
create policy p_audit_read on audit_log for select to authenticated using (is_admin() or role = current_role_name());

create table if not exists notifications (
  id         uuid primary key default gen_random_uuid(),
  to_role    text not null default 'all',
  kind       text,
  body       text not null,
  day        date,
  region     text,
  created_at timestamptz not null default now(),
  read_by    uuid[] not null default '{}'
);

alter table notifications enable row level security;
drop policy if exists p_notif_read on notifications;
create policy p_notif_read on notifications for select to authenticated
  using (is_staff() and (to_role = 'all' or to_role = current_role_name() or is_admin()));
drop policy if exists p_notif_insert on notifications;
create policy p_notif_insert on notifications for insert to authenticated with check (is_staff());
drop policy if exists p_notif_update on notifications;
create policy p_notif_update on notifications for update to authenticated
  using (is_staff()) with check (is_staff());

-- ---------- 9) سجل عمليات متوافق مع نسخة التطبيق الحالية ----------
create table if not exists uac_ops (
  seq      bigserial primary key,
  id       text not null unique,
  at       timestamptz not null,
  day      date,
  region   text,
  field    text,
  key      text,
  val      jsonb,
  prev     jsonb,
  role     text,
  dev      text,
  module   text,
  actor    uuid references profiles(id),
  inserted_at timestamptz not null default now()
);

alter table uac_ops enable row level security;
drop policy if exists p_ops_read on uac_ops;
create policy p_ops_read on uac_ops for select to authenticated using (is_staff());
drop policy if exists p_ops_insert on uac_ops;
create policy p_ops_insert on uac_ops for insert to authenticated with check (is_staff());

-- ---------- 10) أول أدمن ----------
-- بعد ما تنشئ حسابك من Authentication → Users، شغّل السطر ده مرة واحدة:
-- insert into profiles (id, full_name, role) select id, 'خالد التوني', 'admin' from auth.users where email = 'khaled.eltony@gmail.com'
-- on conflict (id) do update set role = 'admin', full_name = excluded.full_name;
