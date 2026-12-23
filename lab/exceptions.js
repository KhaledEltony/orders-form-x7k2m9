/* ============================================================
   exceptions.js — حساب الاستثناءات اللي بتظهر في مركز القيادة
   بيقرأ من UacStore + ملف الأرصدة المحلي، ويرجّع ٣ قوائم قصيرة.
   مفيش أي حساب فلوس هنا: أعداد ووحدات بس.
   ============================================================ */
(function () {
  'use strict';
  var BAL_KEY = 'uac_balances_v1';

  function U() { return window.UacStore || {}; }
  function names() {
    var D = window.DATA || { items: [] }, m = {};
    (D.items || []).forEach(function (i) { if (i && i.code != null) m[String(i.code)] = i.name || ''; });
    return m;
  }
  function balances() {
    try {
      var r = JSON.parse(localStorage.getItem(BAL_KEY) || 'null');
      if (!r || !Array.isArray(r.rows)) return null;
      var m = {};
      r.rows.forEach(function (x) {
        if (!x || x.code == null) return;
        m[String(x.code)] = Number(x.bal != null ? x.bal : x.total) || 0;
      });
      return m;
    } catch (e) { return null; }
  }

  /* dstr: التاريخ، افتراضيًا تاريخ اليوم في المتجر */
  function list(dstr) {
    var u = U();
    var date = dstr || (u.get && u.get().date) || new Date().toISOString().slice(0, 10);
    var d = (u.day ? u.day(date) : null) || { regions: [], qty: {}, status: {}, meta: {}, ship: {} };
    var bal = balances(), NM = names();
    var regions = (d.regions || []).slice();
    var orders = [], stock = [], ship = [], blockers = [], edited = [];
    /* آخر تأكيد وآخر تعديل لكل منطقة من السجل نفسه */
    var lastConf = {}, lastEdit = {};
    try {
      (u.audit ? u.audit(null) : []).forEach(function (a) {
        if (!a || !a.region) return;
        var t = Date.parse(a.at) || 0;
        if (a.field === 'status' && a.val === 'confirmed') { if (!lastConf[a.region] || t > lastConf[a.region]) lastConf[a.region] = t; }
        if (a.field === 'qty' || a.field === 'ship' || a.field === 'meta') { if (!lastEdit[a.region] || t > lastEdit[a.region]) lastEdit[a.region] = t; }
      });
    } catch (err) { }

    if (!regions.length) blockers.push({ why: 'noregions' });
    if (bal === null) blockers.push({ why: 'nobalances' });

    regions.forEach(function (r) {
      var st = (d.status || {})[r] || 'draft';
      var q = (d.qty || {})[r] || {};
      var codes = Object.keys(q).filter(function (c) { return Number(q[c]) > 0; });

      /* ١) طلبية محتاجة تدخل: فيها كميات ولسه مسودة (مستنية تأكيد) */
      if (st === 'draft' && codes.length) {
        orders.push({
          region: r, why: 'draft', codes: codes.length,
          units: codes.reduce(function (s, c) { return s + Number(q[c] || 0); }, 0)
        });
      }
      /* ١ب) طلبية اتعدلت بعد التأكيد */
      if (st === 'confirmed' && lastConf[r] && lastEdit[r] && lastEdit[r] > lastConf[r]) {
        edited.push({ region: r, why: 'edited', at: lastEdit[r] });
      }
      /* ٢) نقص مخزون: المطلوب أكبر من المتاح في ملف الأرصدة */
      if (bal) {
        codes.forEach(function (c) {
          var need = Number(q[c] || 0), have = bal[String(c)];
          if (have != null && need > have) {
            stock.push({ region: r, code: c, name: NM[String(c)] || '', need: need, have: have, short: need - have });
          }
        });
      }
      /* ٣) خطأ شحن: ناقص عن الطلب، أو بيانات شحن ناقصة */
      if (st === 'shipped') {
        var short = (u.shortOf ? u.shortOf(date, r) : []) || [];
        var m = (d.meta || {})[r] || {};
        if (short.length) {
          ship.push({
            region: r, why: 'short', lines: short.length,
            units: short.reduce(function (s, x) { return s + (Number(x.want || 0) - Number(x.got || 0)); }, 0)
          });
        }
        if (!m.shipOfficer || !m.shipGate || !m.shipArrive || !m.shipEnd) ship.push({ region: r, why: 'missing' });
      }
    });

    return {
      date: date, orders: orders, edited: edited, stock: stock, ship: ship, blockers: blockers,
      count: orders.length + edited.length + stock.length + ship.length + blockers.length
    };
  }

  window.UacExceptions = { list: list };
})();
