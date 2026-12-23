-- ============================================================
--  توسيع الجرد والحضور: أعمدة ناقصة + ربط عمليات التطبيق بالجداول
--  (شغّله مرة واحدة في SQL Editor)
-- ============================================================

alter table inventory_sessions add column if not exists app_id text;
alter table inventory_sessions add column if not exists signer text;
alter table inventory_sessions add column if not exists signature text;
alter table inventory_sessions add column if not exists note text;
alter table inventory_sessions add column if not exists decided_at timestamptz;
alter table inventory_sessions add column if not exists filled_at timestamptz;
create unique index if not exists ux_inv_app on inventory_sessions(app_id);

alter table inventory_lines add column if not exists item_name text;

alter table employees add column if not exists app_id text;
alter table employees add column if not exists note text;
create unique index if not exists ux_emp_app on employees(app_id);

alter table attendance add column if not exists state text;
alter table attendance add column if not exists in_time text;
alter table attendance add column if not exists out_time text;
alter table attendance add column if not exists note text;
alter table attendance drop constraint if exists attendance_status_check;

create or replace function public.project_op() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d date := coalesce(new.day, current_date);
  mod text := coalesce(nullif(new.module,''), 'ubour');
  rid uuid;
  oid uuid;
  sid uuid;
  eid uuid;
  vtxt text := coalesce(new.val #>> '{}', '');
  vnum integer := null;
  tk jsonb;
  v jsonb;
  c text;
  st text;
begin
  if vtxt ~ '^-?[0-9]+$' then vnum := vtxt::integer; end if;

  if coalesce(new.region,'') <> '' and new.field in ('qty','status','ship','inv','meta','region','ticket') then
    insert into regions(name) values (new.region) on conflict (name) do nothing;
    select id into rid from regions where name = new.region;
  end if;

  if rid is not null and new.field in ('qty','status','ship','inv','meta') then
    insert into orders(day, module, region_id, created_by)
    values (d, mod, rid, new.actor)
    on conflict (day, module, region_id) do nothing;
    select id into oid from orders where day = d and module = mod and region_id = rid;
  end if;

  if new.field = 'qty' and oid is not null and coalesce(new.key,'') <> '' then
    insert into items(code, name) values (new.key, new.key) on conflict (code) do nothing;
    if coalesce(vnum,0) > 0 then
      insert into order_lines(order_id, item_code, qty)
      values (oid, new.key, vnum)
      on conflict (order_id, item_code) do update set qty = excluded.qty, updated_at = now();
    else
      delete from order_lines where order_id = oid and item_code = new.key;
    end if;

  elsif new.field = 'ship' and oid is not null and coalesce(new.key,'') <> '' then
    insert into items(code, name) values (new.key, new.key) on conflict (code) do nothing;
    insert into order_lines(order_id, item_code, loaded)
    values (oid, new.key, coalesce(vnum,0))
    on conflict (order_id, item_code) do update set loaded = excluded.loaded, updated_at = now();

  elsif new.field = 'status' and oid is not null and vtxt in ('draft','confirmed','loading','shipped','notarrived') then
    update orders set status = vtxt::order_status, updated_at = now(),
      confirmed_at = case when vtxt = 'confirmed' then now() else confirmed_at end,
      confirmed_by = case when vtxt = 'confirmed' then new.actor else confirmed_by end
    where id = oid;

  elsif new.field = 'inv' and oid is not null then
    update orders set invoice_url = nullif(vtxt,''), updated_at = now() where id = oid;

  elsif new.field = 'meta' and oid is not null then
    update orders set updated_at = now(),
      ship_officer = case when new.key = 'shipOfficer' then nullif(vtxt,'') else ship_officer end,
      ship_helper  = case when new.key = 'shipHelper'  then nullif(vtxt,'') else ship_helper  end,
      ship_gate    = case when new.key = 'shipGate'    then nullif(vtxt,'') else ship_gate    end,
      arrive_at    = case when new.key = 'arriveAt'  and vtxt <> '' then vtxt::timestamptz else arrive_at end,
      ship_end_at  = case when new.key = 'shipEndAt' and vtxt <> '' then vtxt::timestamptz else ship_end_at end
    where id = oid;

  elsif new.field = 'ticket' then
    tk := new.val;
    if tk is not null and tk ? 'id' then
      insert into tickets(id, order_id, requested_by, req_role, kind, note, changes, status, decided_at)
      values (
        (tk->>'id')::uuid,
        nullif(tk->>'orderId','')::uuid,
        new.actor,
        nullif(tk->>'role',''),
        coalesce(nullif(tk->>'kind',''), 'edit'),
        nullif(tk->>'note',''),
        coalesce(tk->'changes','[]'::jsonb),
        (case when tk->>'status' in ('open','approved','rejected') then tk->>'status' else 'open' end)::ticket_status,
        nullif(tk->>'decidedAt','')::timestamptz
      )
      on conflict (id) do update set status = excluded.status, note = excluded.note,
        changes = excluded.changes, decided_at = excluded.decided_at, decided_by = new.actor;
    end if;

  elsif new.field = 'notif' then
    if coalesce(new.region,'') <> '' or vtxt <> '' then
      insert into notifications(to_role, kind, body, day, region)
      values (coalesce(new.key,'all'), 'op', coalesce(nullif(vtxt,''), new.field), d, nullif(new.region,''));
    end if;
  end if;

  /* ---------- الجرد: طلب + بنود + مطابقة ---------- */
  if new.field = 'invcount' and new.val is not null and (new.val ? 'id') then
    v := new.val;
    st := coalesce(v->>'status','open');
    if coalesce(v->>'team','') in ('bakery','pasta') then
      insert into inventory_sessions(day, team, status, app_id, signer, signature, note, decided_at, filled_at, created_at)
      values (
        coalesce(nullif(v->>'day','')::date, d),
        v->>'team',
        case when st = 'matched' then 'matched' when st = 'diff' then 'mismatched' else 'open' end,
        v->>'id',
        nullif(v->>'signer',''),
        nullif(v->>'signature',''),
        nullif(v->>'note',''),
        nullif(v->>'decidedAt','')::timestamptz,
        nullif(v->>'filledAt','')::timestamptz,
        coalesce(nullif(v->>'at','')::timestamptz, now())
      )
      on conflict (day, team) do update set
        status = excluded.status, app_id = excluded.app_id, signer = excluded.signer,
        signature = excluded.signature, note = excluded.note,
        decided_at = excluded.decided_at, filled_at = excluded.filled_at
      returning id into sid;

      if sid is not null and v ? 'codes' then
        for c in select jsonb_array_elements_text(v->'codes') loop
          insert into items(code, name) values (c, c) on conflict (code) do nothing;
          insert into inventory_lines(session_id, item_code, remaining, actual)
          values (
            sid, c,
            coalesce((v->'lines'->c->>'bal')::integer, 0),
            nullif(v->'lines'->c->>'actual','')::integer
          )
          on conflict (session_id, item_code) do update set
            remaining = excluded.remaining, actual = excluded.actual;
        end loop;
      end if;
    end if;
  end if;

  /* ---------- الفريق: إضافة / حذف ---------- */
  if new.field = 'emp' and coalesce(new.key,'') <> '' then
    if new.val is null then
      update employees set active = false where app_id = new.key;
    else
      insert into employees(name, team, note, app_id, active)
      values (
        coalesce(nullif(new.val->>'name',''), new.key),
        nullif(new.val->>'team',''),
        nullif(new.val->>'note',''),
        new.key, true
      )
      on conflict (name) do update set
        team = excluded.team, note = excluded.note, app_id = excluded.app_id, active = true;
    end if;
  end if;

  /* ---------- الحضور ---------- */
  if new.field = 'att' and coalesce(new.key,'') <> '' and new.val is not null then
    select id into eid from employees where app_id = new.key;
    if eid is not null then
      insert into attendance(day, employee_id, status, state, in_time, out_time, note, recorded_by)
      values (
        d, eid,
        case when coalesce(new.val->>'state','') in ('absent','leave') then 'absent' else 'present' end,
        nullif(new.val->>'state',''),
        nullif(new.val->>'in',''),
        nullif(new.val->>'out',''),
        nullif(new.val->>'note',''),
        new.actor
      )
      on conflict (day, employee_id) do update set
        status = excluded.status, state = excluded.state,
        in_time = excluded.in_time, out_time = excluded.out_time, note = excluded.note;
    end if;
  end if;

  insert into audit_log(at, actor, role, day, region, field, key, val, prev, device, op_id)
  values (new.at, new.actor, new.role, new.day, new.region, new.field, new.key, new.val, new.prev, new.dev, new.id)
  on conflict (op_id) do nothing;

  return new;
end $$;

drop trigger if exists trg_project_op on public.uac_ops;
create trigger trg_project_op after insert on public.uac_ops
for each row execute function public.project_op();
