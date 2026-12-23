/* ============================================================
   store.js — طبقة التخزين الوحيدة للتطبيق
   كل الصفحات بتقرأ وتكتب من هنا بس.
   - الحفظ محلي أول بأول (localStorage) — الشغل ما يضيعش لو النت قطع.
   - كل تغيير بيتسجل كـ«عملية» (op) في سجل: مين غيّر إيه وامتى.
   - نفس العمليات بتتبعت للسحابة (cloud.js) لما القاعدة المشتركة تتظبط،
     فالتلات أجهزة بيشوفوا نفس الشغل.
   ============================================================ */
(function () {
  var KEY = 'uac_store_v2';
  var OLD = 'uac_grid_v1';
  var ROLE_KEY = 'uac_role_v1';
  var MODULE_KEY = 'uac_module_v1';
  var OUT_KEY = 'uac_outbox_v1';
  var DEV_KEY = 'uac_device_v1';
  var READ_KEY = 'uac_notif_read_v1';
  var SEEN_KEY = 'uac_seen_ops_v1';
  var MODULES = [
    { id: 'ubour', name: 'العبور' },
    { id: 'direct', name: 'البيع المباشر' }
  ];
  var DEFAULT_MODULE = 'العبور';

  var STATUS = {
    draft: { key: 'draft', label: 'مسودة', long: 'قيد التجهيز', color: 'grey' },
    confirmed: { key: 'confirmed', label: 'بانتظار التحميل', long: 'بانتظار التحميل', color: 'amber' },
    loading: { key: 'loading', label: 'قيد التحميل الآن', long: 'قيد التحميل الآن', color: 'blue' },
    shipped: { key: 'shipped', label: 'تم الشحن', long: 'تم الشحن', color: 'green' },
    notarrived: { key: 'notarrived', label: 'لم تصل', long: 'لم تصل', color: 'red' }
  };

  /* ---------------- تخزين آمن ---------------- */
  var storageWarn = '';
  function lsGet(k) {
    try { return localStorage.getItem(k); } catch (e) { storageWarn = 'المتصفح رافض التخزين — الشغل مش محفوظ'; return null; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, v); return true; }
    catch (e) {
      storageWarn = 'مساحة التخزين اتملّت — نزّل نسخة احتياطية';
      return false;
    }
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function nowISO() { return new Date().toISOString(); }

  function moduleName() { return lsGet(MODULE_KEY) || DEFAULT_MODULE; }
  function setModule(n) {
    lsSet(MODULE_KEY, n || DEFAULT_MODULE);
    var s = get(); s.module = n || DEFAULT_MODULE;
    save();
  }

  /* ---------------- الجهاز ---------------- */
  function devId() {
    var d = lsGet(DEV_KEY);
    if (!d) {
      d = 'dev-' + Math.random().toString(36).slice(2, 6);
      lsSet(DEV_KEY, d);
    }
    return d;
  }
  function setDevName(n) {
    lsSet(DEV_KEY, String(n || '').trim() || devId());
  }

  /* ---------------- الدور ---------------- */
  function role() { return lsGet(ROLE_KEY) || ''; }
  function setRole(r) { lsSet(ROLE_KEY, r || ''); }
  var ROLE_NAME = { entry: 'إدخال الطلبيات', ship: 'تأكيد الشحن', admin: 'مدير النظام' };

  /* ---------------- الشكل ---------------- */
  function blankDay() {
    return { module: moduleName(), regions: [], qty: {}, inv: {}, status: {}, meta: {}, ship: {} };
  }
  function normDay(d) {
    d = d || {};
    d.regions = Array.isArray(d.regions) ? d.regions : [];
    d.qty = (d.qty && typeof d.qty === 'object') ? d.qty : {};
    d.inv = (d.inv && typeof d.inv === 'object') ? d.inv : {};
    d.status = (d.status && typeof d.status === 'object') ? d.status : {};
    d.meta = (d.meta && typeof d.meta === 'object') ? d.meta : {};
    d.ship = (d.ship && typeof d.ship === 'object') ? d.ship : {};
    if (!d.module) d.module = DEFAULT_MODULE;
    return d;
  }

  function migrate() {
    var out = { version: 3, date: today(), module: DEFAULT_MODULE, days: {}, tickets: [], seq: 1, audit: [], notifs: [] };
    try {
      var raw = lsGet(OLD);
      if (raw) {
        var s = JSON.parse(raw) || {};
        if (s.days && typeof s.days === 'object') {
          Object.keys(s.days).forEach(function (k) { out.days[k] = normDay(s.days[k]); });
        } else if (Array.isArray(s.regions)) {
          var d = s.date || today();
          out.days[d] = normDay({ regions: s.regions, qty: s.qty || {}, inv: s.inv || {} });
        }
        if (s.date) out.date = s.date;
      }
    } catch (e) { }
    return out;
  }

  var S = null;
  function get() {
    if (S) return S;
    var raw = lsGet(KEY);
    if (raw) {
      try {
        var s = JSON.parse(raw);
        if (s && typeof s === 'object' && s.days) {
          S = s;
          S.version = 3;
          S.tickets = Array.isArray(S.tickets) ? S.tickets : [];
          S.audit = Array.isArray(S.audit) ? S.audit : [];
          S.notifs = Array.isArray(S.notifs) ? S.notifs : [];
          S.invCounts = Array.isArray(S.invCounts) ? S.invCounts : [];
          S.employees = Array.isArray(S.employees) ? S.employees : [];
          S.attendance = (S.attendance && typeof S.attendance === 'object') ? S.attendance : {};
          S.itemsCfg = (S.itemsCfg && typeof S.itemsCfg === 'object') ? S.itemsCfg : {};
          S.regionTypes = (S.regionTypes && typeof S.regionTypes === 'object') ? S.regionTypes : {};
          S.seq = S.seq || 1;
          if (!S.module) S.module = DEFAULT_MODULE;
          if (!S.date) S.date = today();
          Object.keys(S.days).forEach(function (k) { S.days[k] = normDay(S.days[k]); });
          return S;
        }
      } catch (e) { }
    }
    S = migrate();
    save();
    return S;
  }
  function save() {
    var s = get();
    if (s.audit && s.audit.length > 1500) s.audit = s.audit.slice(-1500);
    if (s.notifs && s.notifs.length > 300) s.notifs = s.notifs.slice(-300);
    lsSet(KEY, JSON.stringify(s));
  }
  function reload() { S = null; return get(); }

  function day(dstr) {
    var s = get();
    dstr = dstr || s.date || today();
    if (!s.days[dstr]) s.days[dstr] = blankDay();
    s.days[dstr] = normDay(s.days[dstr]);
    return s.days[dstr];
  }
  function dayList() {
    var s = get(), out = [];
    Object.keys(s.days).forEach(function (k) {
      var d = s.days[k];
      var items = 0, fart = 0, conf = 0;
      Object.keys(d.qty || {}).forEach(function (r) {
        Object.keys(d.qty[r] || {}).forEach(function (c) {
          var n = Number(d.qty[r][c]) || 0;
          if (n > 0) { items++; fart += n; }
        });
      });
      (d.regions || []).forEach(function (r) { if (d.status[r] && d.status[r] !== 'draft') conf++; });
      out.push({ date: k, regions: (d.regions || []).length, items: items, fart: fart, confirmed: conf });
    });
    out.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    return out;
  }

  /* ============================================================
     سجل العمليات (ops) — الأساس بتاع السجل والمزامنة
     ============================================================ */
  function outbox() {
    try { var a = JSON.parse(lsGet(OUT_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function saveOutbox(a) { lsSet(OUT_KEY, JSON.stringify(a.slice(-4000))); }
  function seenIds() {
    try { var a = JSON.parse(lsGet(SEEN_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function markSeen(id) {
    var a = seenIds();
    if (a.indexOf(id) === -1) { a.push(id); if (a.length > 3000) a = a.slice(-3000); lsSet(SEEN_KEY, JSON.stringify(a)); }
  }

  var seqLocal = 0;
  function newOpId() {
    seqLocal++;
    return 'o' + Date.now().toString(36) + '-' + devId().replace(/[^a-z0-9]/gi, '') + '-' + seqLocal;
  }

  /* يسجل العملية محليًا + يحطها في طابور الإرسال */
  function logOp(field, dayStr, region, key, val, prev) {
    var op = {
      id: newOpId(),
      at: nowISO(),
      day: dayStr || get().date || today(),
      region: region || '',
      field: field,
      key: key == null ? '' : String(key),
      val: val == null ? null : val,
      prev: prev == null ? null : prev,
      role: role() || '',
      dev: devId(),
      module: moduleName()
    };
    /* دمج ضغطات الكيبورد المتتابعة على نفس الخانة في عملية واحدة */
    var q = outbox();
    var last = q[q.length - 1];
    var quick = last && last.field === op.field && last.day === op.day && last.region === op.region &&
      last.key === op.key && last.dev === op.dev && (Date.parse(op.at) - Date.parse(last.at) < 6000);
    if (quick && (field === 'qty' || field === 'ship')) {
      last.val = op.val; last.at = op.at;
      saveOutbox(q);
    } else {
      q.push(op); saveOutbox(q);
    }
    pushAudit(op);
    if (window.UacCloud) UacCloud.schedule(1200);
    return op;
  }

  function pushAudit(op) {
    if (op.field === 'notif') return;
    var s = get();
    s.audit.push({
      at: op.at, day: op.day, region: op.region, field: op.field,
      key: op.key, val: op.val, prev: op.prev, role: op.role, dev: op.dev, id: op.id
    });
    if (s.audit.length > 1500) s.audit = s.audit.slice(-1500);
  }

  /* تطبيق عملية على الحالة المحلية (محلي أو جاي من جهاز تاني) */
  function applyOp(op) {
    if (!op || !op.id) return;
    var s = get();
    var d = day(op.day);
    var val = op.val;
    if (op.field === 'qty') {
      if (!d.qty[op.region]) d.qty[op.region] = {};
      var n = Number(val) || 0;
      if (n > 0) d.qty[op.region][op.key] = n; else delete d.qty[op.region][op.key];
    } else if (op.field === 'ship') {
      if (!d.ship[op.region]) d.ship[op.region] = {};
      var m = Number(val) || 0;
      if (m > 0 || val === 0) d.ship[op.region][op.key] = m; else delete d.ship[op.region][op.key];
    } else if (op.field === 'status') {
      d.status[op.region] = val;
      if (!d.meta[op.region]) d.meta[op.region] = {};
      var st = nowISO();
      var keyMap = { confirmed: 'confirmedAt', loading: 'loadingAt', shipped: 'shippedAt', notarrived: 'notArrivedAt' };
      if (keyMap[val]) d.meta[op.region][keyMap[val]] = op.at || st;
      if (val === 'draft') { d.meta[op.region].confirmedAt = null; d.meta[op.region].loadingAt = null; d.meta[op.region].shippedAt = null; }
    } else if (op.field === 'inv') {
      if (val) d.inv[op.region] = val; else delete d.inv[op.region];
    } else if (op.field === 'meta') {
      if (!d.meta[op.region]) d.meta[op.region] = {};
      d.meta[op.region][op.key] = val;
    } else if (op.field === 'region') {
      var i = d.regions.indexOf(op.region);
      if (val === true && i === -1) d.regions.push(op.region);
      if (val === false && i !== -1) d.regions.splice(i, 1);
    } else if (op.field === 'lock') {
      if (val) d.lock = val; else delete d.lock;
    } else if (op.field === 'ticket') {
      var list = s.tickets || (s.tickets = []);
      var found = false;
      for (var t = 0; t < list.length; t++) {
        if (list[t].id === op.key) { list[t] = val; found = true; break; }
      }
      if (!found) list.push(val);
    } else if (op.field === 'notif') {
      var ns = s.notifs || (s.notifs = []);
      var hit = false;
      for (var j = 0; j < ns.length; j++) {
        if (ns[j].id === op.key) { ns[j] = val; hit = true; break; }
      }
      if (!hit) ns.push(val);
      if (ns.length > 300) s.notifs = ns.slice(-300);
    }
  }

  /* عملية جاية من السحابة */
  function applyRemote(op) {
    var seen = seenIds();
    if (seen.indexOf(op.id) !== -1) return false;
    markSeen(op.id);
    applyOp(op);
    /* لو العملية من جهاز تاني، تتسجل في السجل المحلي كذلك */
    if (op.field !== 'notif') {
      var s = get();
      s.audit.push({
        at: op.at, day: op.day, region: op.region, field: op.field, key: op.key,
        val: op.val, prev: op.prev, role: op.role, dev: op.dev, id: op.id
      });
    }
    save();
    return true;
  }

  /* ============================================================
     إشعارات بين الأدوار — جوه التطبيق بس (مفيش إرسال لأي حد)
     ============================================================ */
  function notifKey(kind, dayStr) { return kind + '-' + dayStr; }
  function notify(to, kind, text, dayStr, region) {
    var s = get();
    var id = notifKey(kind, dayStr || get().date);
    var cur = null;
    (s.notifs || []).forEach(function (n) { if (n.id === id) cur = n; });
    var obj = {
      id: id, at: nowISO(), to: to, kind: kind, text: text,
      day: dayStr || get().date, region: region || '',
      count: (cur && cur.kind === kind ? (cur.count || 1) + 1 : 1)
    };
    applyOp({ id: newOpId(), at: obj.at, day: obj.day, region: obj.region, field: 'notif', key: id, val: obj, prev: null, role: role(), dev: devId() });
    logOpNoAudit(obj);
    save();
    return obj;
  }
  function logOpNoAudit(obj) {
    var q = outbox();
    q.push({
      id: newOpId(), at: obj.at, day: obj.day, region: obj.region, field: 'notif',
      key: obj.id, val: obj, prev: null, role: role(), dev: devId(), module: moduleName()
    });
    saveOutbox(q);
    if (window.UacCloud) UacCloud.schedule(1200);
  }

  function notifs(filter) {
    var s = get();
    var me = role();
    var read = readIds();
    var list = (s.notifs || []).filter(function (n) {
      if (filter && filter.to && n.to !== filter.to && n.to !== 'all') return false;
      return true;
    });
    list.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    return list.map(function (n) {
      var c = {};
      Object.keys(n).forEach(function (k) { c[k] = n[k]; });
      c.unread = read.indexOf(n.id) === -1 && (n.to === me || n.to === 'all' || me === 'admin');
      c.mine = (n.to === me || n.to === 'all');
      return c;
    });
  }
  function readIds() {
    try { var a = JSON.parse(lsGet(READ_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function markRead(id) {
    var a = readIds();
    if (id) { if (a.indexOf(id) === -1) a.push(id); }
    else { (get().notifs || []).forEach(function (n) { if (a.indexOf(n.id) === -1) a.push(n.id); }); }
    lsSet(READ_KEY, JSON.stringify(a));
  }
  function unreadCount() {
    var me = role();
    return notifs().filter(function (n) { return n.unread && (n.to === me || n.to === 'all'); }).length;
  }

  /* ============================================================
     الطلبيات
     ============================================================ */
  function status(dstr, region) {
    var d = day(dstr);
    return d.status[region] || 'draft';
  }
  function setStatus(dstr, region, st, extra) {
    var d = day(dstr);
    var prev = d.status[region] || 'draft';
    d.status[region] = st;
    if (!d.meta[region]) d.meta[region] = {};
    var m = d.meta[region];
    var stamp = nowISO();
    if (st === 'confirmed') m.confirmedAt = stamp;
    if (st === 'loading') m.loadingAt = stamp;
    if (st === 'shipped') m.shippedAt = stamp;
    if (st === 'notarrived') m.notArrivedAt = stamp;
    if (st === 'draft') { m.confirmedAt = null; m.loadingAt = null; m.shippedAt = null; m.notArrivedAt = null; }
    if (extra) Object.keys(extra).forEach(function (k) { m[k] = extra[k]; });
    logOp('status', dstr, region, '', st, prev);
    save();
    afterStatusChange(dstr, region, st);
    return d.status[region];
  }

  function afterStatusChange(dstr, region, st) {
    var d = day(dstr);
    var regions = (d.regions || []).slice();
    var conf = 0, shipped = 0;
    regions.forEach(function (r) {
      var s = d.status[r] || 'draft';
      if (s !== 'draft') conf++;
      if (s === 'shipped') shipped++;
    });
    if (st === 'confirmed') {
      notify('ship', 'ready', 'طلبيات جاهزة للتحميل — ' + conf + ' منطقة (' + dstr + ')', dstr);
    }
    if (st === 'shipped' || st === 'notarrived') {
      var done = shipped;
      var txt = (done >= conf && conf > 0)
        ? 'التحميل خلص — ' + done + ' من ' + conf + ' منطقة (' + dstr + ')'
        : 'التحميل شغال — ' + done + ' من ' + conf + ' منطقة (' + dstr + ')';
      notify('admin', 'loaddone', txt, dstr);
      notify('ship', 'loadprogress', txt, dstr);
    }
  }

  function meta(dstr, region) { return day(dstr).meta[region] || {}; }
  function setMeta(dstr, region, key, val) {
    var d = day(dstr);
    if (!d.meta[region]) d.meta[region] = {};
    var prev = d.meta[region][key];
    if (prev === val) return;
    d.meta[region][key] = val;
    logOp('meta', dstr, region, key, val, prev == null ? null : prev);
    save();
  }
  function qty(dstr, region) {
    var d = day(dstr);
    return d.qty[region] || (d.qty[region] = {});
  }
  function itemsOf(dstr, region) {
    var o = qty(dstr, region), out = [];
    Object.keys(o).forEach(function (c) {
      var n = Number(o[c]) || 0;
      if (n > 0) out.push({ code: c, qty: n });
    });
    out.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
    return out;
  }
  function totalOf(dstr, region) {
    var t = 0;
    itemsOf(dstr, region).forEach(function (x) { t += x.qty; });
    return t;
  }
  function setQty(dstr, region, code, n, quiet) {
    var o = qty(dstr, region);
    var prev = Number(o[code]) || 0;
    n = Number(n) || 0;
    if (prev === n) return;
    if (n > 0) o[code] = n; else delete o[code];
    logOp('qty', dstr, region, code, n, prev);
    save();
  }
  function invOf(dstr, region) { return day(dstr).inv[region] || ''; }
  function setInv(dstr, region, url) {
    var d = day(dstr);
    var prev = d.inv[region] || '';
    if (url) d.inv[region] = url; else delete d.inv[region];
    logOp('inv', dstr, region, '', url || '', prev);
    save();
  }

  /* أعضاء اليوم (المناطق المختارة) */
  function regionSet(dstr, name, present) {
    var d = day(dstr);
    var i = d.regions.indexOf(name);
    if (present && i === -1) d.regions.push(name);
    if (!present && i !== -1) d.regions.splice(i, 1);
    logOp('region', dstr, name, '', !!present, i !== -1);
    save();
  }

  /* ---------------- نوع العميل/المنطقة: مجمع | وكيل ---------------- */
  function regionTypes() { var s = get(); if (!s.regionTypes || typeof s.regionTypes !== 'object') s.regionTypes = {}; return s.regionTypes; }
  function regionType(name) { return regionTypes()[name] || ''; }
  function setRegionType(name, type) {
    var t = regionTypes();
    var prev = t[name] || '';
    if (type) t[name] = type; else delete t[name];
    logOp('regtype', get().date, name, '', type || null, prev || null);
    save();
    return type || '';
  }
  var REGION_TYPE_NAME = { complex: 'مجمع', agent: 'وكيل', '': 'غير محدد' };

  /* ---------------- كميات الشحن ---------------- */
  function shipQty(dstr, region) {
    var d = day(dstr);
    if (!d.ship[region]) d.ship[region] = {};
    return d.ship[region];
  }
  function setShipQty(dstr, region, code, n) {
    var o = shipQty(dstr, region);
    var prev = Object.prototype.hasOwnProperty.call(o, code) ? Number(o[code]) : null;
    n = Number(n) || 0;
    if (prev === n) return;
    if (n > 0 || n === 0) o[code] = n; else delete o[code];
    logOp('ship', dstr, region, code, n, prev);
    save();
  }
  function loadedOf(dstr, region) {
    var d = day(dstr);
    var s = d.ship[region];
    var items = itemsOf(dstr, region);
    return items.map(function (x) {
      var has = s && Object.prototype.hasOwnProperty.call(s, x.code);
      return { code: x.code, want: x.qty, got: has ? Number(s[x.code]) || 0 : x.qty };
    });
  }
  function shortOf(dstr, region) {
    return loadedOf(dstr, region).filter(function (x) { return x.got < x.want; });
  }

  /* ---------------- طلبات التعديل ---------------- */
  function tickets(filter) {
    var s = get();
    var list = (s.tickets || []).slice();
    if (filter && filter.status) list = list.filter(function (t) { return t.status === filter.status; });
    if (filter && filter.day) list = list.filter(function (t) { return t.day === filter.day; });
    return list.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }
  function addTicket(t) {
    var s = get();
    s.seq = (s.seq || 1) + 1;
    var tick = {
      id: 'T' + s.seq, at: nowISO(), day: t.day, region: t.region,
      kind: t.kind || 'edit', note: t.note || '', changes: t.changes || [],
      by: role() || 'entry', status: 'open', decidedAt: null, decisionNote: ''
    };
    s.tickets.push(tick);
    logOp('ticket', t.day, t.region, tick.id, tick, null);
    save();
    notify('admin', 'ticket-' + tick.id, 'طلب تعديل من ' + (ROLE_NAME[tick.by] || tick.by) + ' على ' + t.region + ' (' + t.day + ')', t.day, t.region);
    return tick;
  }
  function decideTicket(id, decision, note) {
    var s = get();
    var t = (s.tickets || []).filter(function (x) { return x.id === id; })[0];
    if (!t || t.status !== 'open') return null;
    var prev = { status: t.status };
    t.status = decision === 'approve' ? 'approved' : 'rejected';
    t.decidedAt = nowISO();
    t.decisionNote = note || '';
    if (t.status === 'approved') {
      var d = day(t.day);
      if (!d.qty[t.region]) d.qty[t.region] = {};
      (t.changes || []).forEach(function (c) {
        var n = Number(c.to) || 0;
        var old = Number(d.qty[t.region][c.code]) || 0;
        if (n > 0) d.qty[t.region][c.code] = n; else delete d.qty[t.region][c.code];
        logOp('qty', t.day, t.region, c.code, n, old);
      });
      if (d.status[t.region] === 'loading') d.status[t.region] = 'confirmed';
    }
    logOp('ticket', t.day, t.region, t.id, t, prev);
    save();
    notify(t.by || 'entry', 'ticketdec-' + t.id, (t.status === 'approved' ? 'نُفّذ طلب التعديل على ' : 'رُفض طلب التعديل على ') + t.region, t.day, t.region);
    return t;
  }

  /* ---------------- إقفال الدفعة ---------------- */
  function setLock(dstr, lockObj) {
    var d = day(dstr);
    var prev = d.lock || null;
    if (lockObj) d.lock = lockObj; else delete d.lock;
    logOp('lock', dstr, '', '', lockObj || null, prev);
    save();
    if (lockObj) {
      var conf = (d.regions || []).filter(function (r) { return (d.status[r] || 'draft') !== 'draft'; }).length;
      notify('ship', 'batch', 'أُقفل تأكيد دفعة «' + (lockObj.name || '') + '» — ' + conf + ' طلبية (' + dstr + ')', dstr);
      notify('admin', 'batch', 'أُقفل تأكيد دفعة «' + (lockObj.name || '') + '» — ' + conf + ' طلبية (' + dstr + ')', dstr);
    }
  }

  /* ---------------- سجل التعديلات ---------------- */
  function audit(filter) {
    var s = get();
    var list = (s.audit || []).slice();
    if (filter && filter.day) list = list.filter(function (x) { return x.day === filter.day; });
    if (filter && filter.field) list = list.filter(function (x) { return x.field === filter.field; });
    list.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    return list;
  }

  function storageOk() { return !storageWarn; }
  function storageNote() { return storageWarn; }

  /* ============================================================
     الجرد — طلب جرد بأكواد، عدّ فعلي، ومطابقة مع SAP
     الرصيد اللي بيتعرض هو رصيد «بعد التحميل» من ملف الأرصدة،
     ولو مفيش ملف أرصدة بنعرض رصيد ملف التوزيع. SAP هو المرجع النهائي.
     ============================================================ */
  function invCounts() { var s = get(); if (!Array.isArray(s.invCounts)) s.invCounts = []; return s.invCounts; }
  function invById(id) { return invCounts().filter(function (x) { return x.id === id; })[0] || null; }
  function saveInvCount(req) { logOp('invcount', req.day, '', req.id, req, null); save(); return req; }
  function addInvCount(t) {
    var s = get(); s.seq = (s.seq || 1) + 1;
    var req = {
      id: 'INV' + s.seq, at: nowISO(), day: t.day || get().date,
      team: t.team || '', teamLabel: t.teamLabel || '', by: t.by || '', note: t.note || '',
      codes: (t.codes || []).slice(), lines: {},
      status: 'open', filledAt: null, decidedAt: null, decision: '', signer: '', signature: '', decisionNote: ''
    };
    (t.codes || []).forEach(function (c) {
      req.lines[c] = { bal: (t.bal && t.bal[c] != null) ? Number(t.bal[c]) : 0, actual: null };
    });
    invCounts().push(req);
    saveInvCount(req);
    save();
    notify('admin', 'inv-new-' + req.id, 'طلب جرد جديد (' + (req.teamLabel || req.team) + ') — ' + req.codes.length + ' صنف' + (req.by ? ' · ' + req.by : ''), req.day, '');
    return req;
  }
  function setInvActual(id, code, actual) {
    var r = invById(id);
    if (!r || r.status !== 'open') return null;
    if (!r.lines[code]) r.lines[code] = { bal: 0, actual: null };
    r.lines[code].actual = (actual === '' || actual === null || actual === undefined) ? null : Number(actual);
    return saveInvCount(r);
  }
  function finishInv(id) {
    var r = invById(id);
    if (!r || r.status !== 'open') return null;
    r.status = 'filled'; r.filledAt = nowISO();
    saveInvCount(r);
    notify('admin', 'inv-filled-' + r.id, 'خلص عدّ ' + (r.teamLabel || r.team) + ' — ' + r.codes.length + ' صنف بانتظار المطابقة مع SAP', r.day, '');
    return r;
  }
  function decideInv(id, decision, signer, signature, note) {
    var r = invById(id);
    if (!r || (r.status !== 'filled' && r.status !== 'open')) return null;
    r.decision = decision === 'match' ? 'match' : 'diff';
    r.status = r.decision === 'match' ? 'matched' : 'diff';
    r.decidedAt = nowISO();
    r.signer = signer || '';
    r.signature = signature || '';
    r.decisionNote = note || '';
    saveInvCount(r);
    notify('entry', 'inv-decided-' + r.id, 'نتيجة مطابقة الجرد (' + (r.teamLabel || r.team) + '): ' + (r.decision === 'match' ? 'مطابق' : 'غير مطابق'), r.day, '');
    return r;
  }

  /* ============================================================
     إعدادات الأصناف — الوصف وتقسيم التغليف
     هرم التغليف: وحدة ← ديسبلاي ← شرينكة ← باليت
     ============================================================ */
  function itemsCfg() { var s = get(); if (!s.itemsCfg || typeof s.itemsCfg !== 'object') s.itemsCfg = {}; return s.itemsCfg; }
  function itemCfg(code) { return itemsCfg()[code] || {}; }
  function setItemCfg(code, patch) {
    var all = itemsCfg();
    var cur = all[code] || {};
    Object.keys(patch || {}).forEach(function (k) { cur[k] = patch[k]; });
    all[code] = cur;
    logOp('itemcfg', get().date, '', code, cur, null);
    save();
    return cur;
  }
  function packOf(code) {
    var c = itemCfg(code);
    return {
      perDisplay: Number(c.perDisplay) || 0,
      dispPerShrink: Number(c.dispPerShrink) || 0,
      palletStd: Number(c.palletStd) || 0
    };
  }
  /* يفكك كمية الفرط على هرم التغليف: كام شرينكة + كام ديسبلاي + كام وحدة فرط */
  function breakdown(code, qty) {
    var p = packOf(code), n = Math.abs(Number(qty) || 0);
    var out = { shrinks: 0, displays: 0, units: n, ok: true, perShrink: 0, perDisplay: p.perDisplay, pallets: 0, text: '' };
    if (p.perDisplay > 0 && p.dispPerShrink > 0) {
      var perShrink = p.perDisplay * p.dispPerShrink;
      out.perShrink = perShrink;
      out.shrinks = Math.floor(n / perShrink);
      var rem = n - out.shrinks * perShrink;
      out.displays = Math.floor(rem / p.perDisplay);
      out.units = rem - out.displays * p.perDisplay;
      out.ok = (out.units === 0);
    }
    if (p.palletStd > 0) out.pallets = Math.floor(n / p.palletStd);
    var parts = [];
    if (out.shrinks) parts.push(out.shrinks + ' شرينكة');
    if (out.displays) parts.push(out.displays + ' ديسبلاي');
    if (out.units) parts.push(out.units + ' وحدة');
    out.text = (p.perDisplay > 0 && p.dispPerShrink > 0)
      ? (parts.length ? parts.join(' + ') : 'صفر')
      : 'التقسيم مش متظبط';
    return out;
  }

  /* ============================================================
     الفريق والحضور — أسماء الفريق + حضور كل يوم
     ============================================================ */
  function employees() { var s = get(); if (!Array.isArray(s.employees)) s.employees = []; return s.employees; }
  function addEmployee(name, team, note) {
    var s = get(); s.seq = (s.seq || 1) + 1;
    var e = { id: 'E' + s.seq, name: name || '', team: team || '', note: note || '', at: nowISO() };
    employees().push(e);
    logOp('emp', get().date, '', e.id, e, null);
    save();
    return e;
  }
  function removeEmployee(id) {
    var s = get();
    var e = employees().filter(function (x) { return x.id === id; })[0];
    s.employees = employees().filter(function (x) { return x.id !== id; });
    logOp('emp', get().date, '', id, null, e || null);
    save();
    return true;
  }
  function attendance(dayStr) {
    var s = get();
    if (!s.attendance || typeof s.attendance !== 'object') s.attendance = {};
    var d = dayStr || get().date;
    if (!s.attendance[d]) s.attendance[d] = {};
    return s.attendance[d];
  }
  function setAttendance(dayStr, empId, patch) {
    var a = attendance(dayStr);
    var cur = a[empId] || {};
    Object.keys(patch || {}).forEach(function (k) { cur[k] = patch[k]; });
    a[empId] = cur;
    logOp('att', dayStr || get().date, '', empId, cur, null);
    save();
    return cur;
  }

  window.UacStore = {
    KEY: KEY, STATUS: STATUS, today: today, nowISO: nowISO,
    get: get, save: save, reload: reload,
    day: day, dayList: dayList,
    status: status, setStatus: setStatus, meta: meta, setMeta: setMeta,
    qty: qty, itemsOf: itemsOf, totalOf: totalOf, setQty: setQty,
    invOf: invOf, setInv: setInv, regionSet: regionSet,
    regionTypes: regionTypes, regionType: regionType, setRegionType: setRegionType, REGION_TYPE_NAME: REGION_TYPE_NAME,
    shipQty: shipQty, setShipQty: setShipQty, loadedOf: loadedOf, shortOf: shortOf,
    tickets: tickets, addTicket: addTicket, decideTicket: decideTicket,
    setLock: setLock,
    role: role, setRole: setRole, roleName: function (r) { return ROLE_NAME[r] || r; },
    MODULES: MODULES, moduleName: moduleName, setModule: setModule,
    devId: devId, setDevName: setDevName,
    notifs: notifs, unreadCount: unreadCount, markRead: markRead, notify: notify,
    audit: audit,
    itemsCfg: itemsCfg, itemCfg: itemCfg, setItemCfg: setItemCfg, packOf: packOf, breakdown: breakdown,
    invCounts: invCounts, invById: invById, addInvCount: addInvCount, setInvActual: setInvActual,
    finishInv: finishInv, decideInv: decideInv,
    employees: employees, addEmployee: addEmployee, removeEmployee: removeEmployee,
    attendance: attendance, setAttendance: setAttendance,
    outbox: outbox, saveOutbox: saveOutbox, applyOp: applyOp, applyRemote: applyRemote, markSeen: markSeen, seenIds: seenIds,
    storageOk: storageOk, storageNote: storageNote
  };
})();
