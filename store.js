/* ============================================================
   store.js — طبقة التخزين الوحيدة للتطبيق
   كل الصفحات (جدول الطلبيات · الشحن · الأدمن · التقرير) بتقرأ وتكتب
   من هنا بس. لما الشيت المشترك يجهز، بنستبدل الدوال اللي تحت بس
   (get/save + القراءة والكتابة) وكل الصفحات تفضل زي ما هي.
   ============================================================ */
(function () {
  var KEY = 'uac_store_v2';
  /* المشروع (الموديول). التطبيق الحالي بيشتغل على «العبور» بس،
     لكن كل يوم/طلبية محفوظة بتحمل اسمها عشان نضيف موديول جديد بعدين
     (البيع المباشر · أي مشروع تاني) من غير إعادة بناء الصفحات. */
  var MODULE_KEY = 'uac_module_v1';
  var MODULES = [
    { id: 'ubour', name: 'العبور' },
    { id: 'direct', name: 'البيع المباشر' }
  ];
  var DEFAULT_MODULE = 'العبور';
  function moduleName() {
    try { return localStorage.getItem(MODULE_KEY) || DEFAULT_MODULE; } catch (e) { return DEFAULT_MODULE; }
  }
  function setModule(n) {
    try { localStorage.setItem(MODULE_KEY, n || DEFAULT_MODULE); } catch (e) { }
    var s = get(); s.module = n || DEFAULT_MODULE;
    Object.keys(s.days || {}).forEach(function (k) { s.days[k].module = n || DEFAULT_MODULE; });
    save();
  }
  var OLD = 'uac_grid_v1';          // نسخة قديمة — بتهاجر مرة واحدة
  var ROLE_KEY = 'uac_role_v1';

  var STATUS = {
    draft: { key: 'draft', label: 'مسودة', long: 'قيد التجهيز', color: 'grey' },
    confirmed: { key: 'confirmed', label: 'بانتظار التحميل', long: 'بانتظار التحميل', color: 'amber' },
    loading: { key: 'loading', label: 'قيد التحميل الآن', long: 'قيد التحميل الآن', color: 'blue' },
    shipped: { key: 'shipped', label: 'تم الشحن', long: 'تم الشحن', color: 'green' },
    notarrived: { key: 'notarrived', label: 'لم تصل', long: 'لم تصل', color: 'red' }
  };

  function pad(n) { return String(n).padStart(2, '0'); }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function nowISO() { return new Date().toISOString(); }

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
    if (!d.module) d.module = DEFAULT_MODULE;   /* الأيام القديمة = العبور */
    return d;
  }

  /* ---------- migration from the old flat/grid shape ---------- */
  function migrate() {
    var out = { version: 2, date: today(), module: DEFAULT_MODULE, days: {}, tickets: [], seq: 1 };
    try {
      var raw = localStorage.getItem(OLD);
      if (raw) {
        var s = JSON.parse(raw) || {};
        if (s.days && typeof s.days === 'object') {
          Object.keys(s.days).forEach(function (k) {
            out.days[k] = normDay(s.days[k]);
          });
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
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === 'object' && s.days) {
          S = s;
          S.version = 2;
          S.tickets = Array.isArray(S.tickets) ? S.tickets : [];
          S.seq = S.seq || 1;
          if (!S.module) S.module = DEFAULT_MODULE;
          if (!S.date) S.date = today();
          Object.keys(S.days).forEach(function (k) { S.days[k] = normDay(S.days[k]); });
          return S;
        }
      }
    } catch (e) { }
    S = migrate();
    save();
    return S;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(get())); } catch (e) { }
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

  /* ---------- orders ---------- */
  function status(dstr, region) {
    var d = day(dstr);
    return d.status[region] || 'draft';
  }
  function setStatus(dstr, region, st, extra) {
    var d = day(dstr);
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
    save();
    return d.status[region];
  }
  function meta(dstr, region) {
    var d = day(dstr);
    return d.meta[region] || {};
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
  function setQty(dstr, region, code, n) {
    var o = qty(dstr, region);
    n = Number(n) || 0;
    if (n > 0) o[code] = n; else delete o[code];
    save();
  }
  function invOf(dstr, region) {
    var d = day(dstr);
    return d.inv[region] || '';
  }
  function setInv(dstr, region, url) {
    var d = day(dstr);
    if (url) d.inv[region] = url; else delete d.inv[region];
    save();
  }

  /* ---------- shipped (actual loaded) quantities ---------- */
  function shipQty(dstr, region) {
    var d = day(dstr);
    if (!d.ship[region]) d.ship[region] = {};
    return d.ship[region];
  }
  function setShipQty(dstr, region, code, n) {
    var o = shipQty(dstr, region);
    n = Number(n) || 0;
    if (n > 0) o[code] = n; else delete o[code];
    save();
  }
  /* كميات الشحن: لو مسؤول الشحن مدخلش حاجة، بنفترض إنها اتحملت كاملة */
  function loadedOf(dstr, region) {
    var d = day(dstr);
    var s = d.ship[region];
    var items = itemsOf(dstr, region);
    var out = items.map(function (x) {
      var has = s && Object.prototype.hasOwnProperty.call(s, x.code);
      return { code: x.code, want: x.qty, got: has ? Number(s[x.code]) || 0 : x.qty };
    });
    return out;
  }
  function shortOf(dstr, region) {
    var list = loadedOf(dstr, region), short = [];
    list.forEach(function (x) { if (x.got < x.want) short.push(x); });
    return short;
  }

  /* ---------- tickets ---------- */
  function tickets(filter) {
    var s = get();
    var list = s.tickets || [];
    if (filter && filter.status) list = list.filter(function (t) { return t.status === filter.status; });
    if (filter && filter.day) list = list.filter(function (t) { return t.day === filter.day; });
    return list.slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }
  function addTicket(t) {
    var s = get();
    s.seq = (s.seq || 1) + 1;
    var tick = {
      id: 'T' + s.seq,
      at: nowISO(),
      day: t.day,
      region: t.region,
      kind: t.kind || 'edit',            // edit | cancel
      note: t.note || '',
      changes: t.changes || [],          // [{code, from, to}]
      by: t.by || 'entry',
      status: 'open',
      decidedAt: null,
      decisionNote: ''
    };
    s.tickets.push(tick);
    save();
    return tick;
  }
  function decideTicket(id, decision, note) {
    var s = get();
    var t = (s.tickets || []).filter(function (x) { return x.id === id; })[0];
    if (!t || t.status !== 'open') return null;
    t.status = decision === 'approve' ? 'approved' : 'rejected';
    t.decidedAt = nowISO();
    t.decisionNote = note || '';
    if (t.status === 'approved') {
      var d = day(t.day);
      if (!d.qty[t.region]) d.qty[t.region] = {};
      (t.changes || []).forEach(function (c) {
        var n = Number(c.to) || 0;
        if (n > 0) d.qty[t.region][c.code] = n; else delete d.qty[t.region][c.code];
      });
      /* التعديل المعتمد بيرجّع الطلبية لحالة «مستنية» لو كانت لسه ما اتحملتش */
      if (d.status[t.region] === 'loading') d.status[t.region] = 'confirmed';
    }
    save();
    return t;
  }

  /* ---------- role ---------- */
  function role() {
    try { return localStorage.getItem(ROLE_KEY) || ''; } catch (e) { return ''; }
  }
  function setRole(r) {
    try { localStorage.setItem(ROLE_KEY, r || ''); } catch (e) { }
  }

  window.UacStore = {
    KEY: KEY, STATUS: STATUS, today: today, nowISO: nowISO,
    get: get, save: save, reload: reload,
    day: day, dayList: dayList,
    status: status, setStatus: setStatus, meta: meta,
    qty: qty, itemsOf: itemsOf, totalOf: totalOf, setQty: setQty,
    invOf: invOf, setInv: setInv,
    shipQty: shipQty, setShipQty: setShipQty, loadedOf: loadedOf, shortOf: shortOf,
    tickets: tickets, addTicket: addTicket, decideTicket: decideTicket,
    role: role, setRole: setRole,
    MODULES: MODULES, moduleName: moduleName, setModule: setModule
  };
})();
