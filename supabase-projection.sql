-- ============================================================
--  project_op(): يحوّل كل عملية (op) تيجي من التطبيق إلى صفوف
--  في الجداول المنظمة: orders / order_lines / balances / tickets /
--  notifications / audit_log.  التطبيق يفضل يبعت ops زي ما هو،
--  والقاعدة هي اللي تفرّدها — فالواجهة والأوفلاين ما اتغيروش.
-- ============================================================
create or replace function public.project_op() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d date := coalesce(new.day, current_date);
  mod text := coalesce(nullif(new.module,''), 'ubour');
  rid uuid;
  oid uuid;
  vtxt text := coalesce(new.val #>> '{}', '');
  vnum integer := null;
  tk jsonb;
begin
  if vtxt ~ '^-?[0-9]+$' then vnum := vtxt::integer; end if;

  /* --- المنطقة --- */
  if coalesce(new.region,'') <> '' and new.field in ('qty','status','ship','inv','meta','region','ticket') then
    insert into regions(name) values (new.region) on conflict (name) do nothing;
    select id into rid from regions where name = new.region;
  end if;

  /* --- الطلبية --- */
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

  /* --- سجل التعديلات --- */
  insert into audit_log(at, actor, role, day, region, field, key, val, prev, device, op_id)
  values (new.at, new.actor, new.role, new.day, new.region, new.field, new.key, new.val, new.prev, new.dev, new.id)
  on conflict (op_id) do nothing;

  return new;
end $$;

drop trigger if exists trg_project_op on public.uac_ops;
create trigger trg_project_op after insert on public.uac_ops
for each row execute function public.project_op();
