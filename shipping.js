/* shipping.js — صفحة مسؤول الشحن: الطلبيات المؤكدة، التحميل، الشحن */
(function () {
  'use strict';
  var U = window.UacStore, ST = U.STATUS;
  var D = window.DATA || { items: [] };
  var BY = {};
  (D.items || []).forEach(function (i) { BY[i.code] = i; });

  var ROLE = Shell.require('shipping', ['ship', 'admin']);
  if (!ROLE) return;
  var date = U.get().date || U.today();
  var filter = 'all';

  var $ = function (id) { return document.getElementById(id); };
  var nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function fmt(n) { return nf.format(Number(n) || 0); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2400);
  }
  function timeOf(iso) {
    if (!iso) return '';
    var d = new Date(iso), p = function (n) { return String(n).padStart(2, '0'); };
    var h = d.getHours(), ap = h >= 12 ? (window.I18n && I18n.isEn() ? 'PM' : 'م') : (window.I18n && I18n.isEn() ? 'AM' : 'ص');
    h = h % 12; if (h === 0) h = 12;
    return p(h) + ':' + p(d.getMinutes()) + ' ' + ap;
  }
  function dayName(dstr) {
    var d = new Date(dstr + 'T00:00:00');
    return d.toLocaleDateString(window.I18n && I18n.isEn() ? 'en-GB' : 'ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function regionsOf() {
    var d = U.day(date);
    return (d.regions || []).slice();
  }
  function itemsOf(r) {
    return U.itemsOf(date, r).map(function (x) {
      var it = BY[x.code] || {};
      return { code: x.code, qty: x.qty, name: it.name || 'صنف', std: Number(it.std) || 0 };
    });
  }

  /* ---------------- header + kpis ---------------- */
  function renderKpis() {
    var rs = regionsOf(), c = { draft: 0, confirmed: 0, loading: 0, shipped: 0, notarrived: 0 };
    rs.forEach(function (r) { c[U.status(date, r)] = (c[U.status(date, r)] || 0) + 1; });
    $('kpis').innerHTML =
      '<div class="kpi wait"><div class="n">' + c.confirmed + '</div><div class="l">بانتظار التحميل</div></div>' +
      '<div class="kpi load"><div class="n">' + c.loading + '</div><div class="l">قيد التحميل الآن</div></div>' +
      '<div class="kpi ship"><div class="n">' + c.shipped + '</div><div class="l">تم الشحن</div></div>' +
      '<div class="kpi na"><div class="n">' + c.notarrived + '</div><div class="l">لم تصل</div></div>';
    $('subline').textContent = dayName(date) + ' · ' + rs.length + ' منطقة في اليوم';
  }

  function renderTabs() {
    var rs = regionsOf(), c = { all: rs.length };
    rs.forEach(function (r) { var s = U.status(date, r); c[s] = (c[s] || 0) + 1; });
    var tabs = [
      { k: 'all', l: 'الكل' }, { k: 'confirmed', l: 'بانتظار التحميل' },
      { k: 'loading', l: 'قيد التحميل الآن' }, { k: 'shipped', l: 'تم الشحن' },
      { k: 'notarrived', l: 'لم تصل' }, { k: 'draft', l: 'بانتظار التأكيد' }
    ];
    $('tabs').innerHTML = tabs.map(function (t) {
      return '<button class="tab' + (filter === t.k ? ' on' : '') + '" data-f="' + t.k + '">' +
        t.l + ' <span style="opacity:.7">(' + (c[t.k] || 0) + ')</span></button>';
    }).join('');
  }

  /* تفكيك الكمية على هرم التغليف */
  function packSub(code, qty) {
    try {
      var p = U.packOf(code);
      if (!p.perDisplay || !p.dispPerShrink) return '';
      var b = U.breakdown(code, qty);
      return '<small>' + esc(b.text) + '</small>';
    } catch (e) { return ''; }
  }

  function rBadge(name){var t=U.regionType?U.regionType(name):'';return t==='complex'?'<span class="rtyp complex">مجمع</span>':(t==='agent'?'<span class="rtyp agent">وكيل</span>':'<span class="rtyp">غير محدد</span>');}

  /* ---------------- order cards ---------------- */
  function card(r) {
    var st = U.status(date, r), stc = ST[st] || ST.draft;
    var items = itemsOf(r);
    var tot = items.reduce(function (a, x) { return a + x.qty; }, 0);
    var m = U.meta(date, r);
    var inv = U.invOf(date, r);

    var hd = '<div class="ohd">' +
      '<div><div class="rgn">' + esc(r) + rBadge(r) + '</div>' +
      '<div class="tot">' + items.length + ' صنف · ' + fmt(tot) + ' فرط</div></div>' +
      '<div class="sp"></div>' +
      '<span class="chip ' + stc.color + '">' + stc.label + '</span>' +
      (st === 'confirmed' && m.confirmedAt ? '<span class="tot">تم التأكيد ' + timeOf(m.confirmedAt) + '</span>' : '') +
      (st === 'loading' && m.loadingAt ? '<span class="tot">بدأ التحميل ' + timeOf(m.loadingAt) + '</span>' : '') +
      (st === 'shipped' && m.shippedAt ? '<span class="tot">تم الشحن ' + timeOf(m.shippedAt) + '</span>' : '') +
      '</div>';

    if (st === 'draft') {
      return '<div class="ocard" data-region="' + esc(r) + '">' + hd +
        '<div class="waitbox">بانتظار التأكيد من مسؤول الطلبيات — مش هيظهر فيها كميات قبل كده.</div></div>';
    }

    var rows = '<div class="oline head"><div class="cd">الكود</div><div>الصنف</div><div class="qy">فرط</div><div class="sk">بالسكيب</div></div>' +
      items.map(function (x) {
        var skid = x.std ? (x.qty / x.std) : 0;
        var skidTxt = skid ? (Math.abs(skid - Math.round(skid)) < 0.005 ? String(Math.round(skid)) : skid.toFixed(2)) : '—';
        return '<div class="oline"><div class="cd">' + esc(x.code) + '</div>' +
          '<div class="nm2">' + esc(x.name) + '</div>' +
          '<div class="qy">' + fmt(x.qty) + packSub(x.code, x.qty) + '</div>' +
          '<div class="sk">' + skidTxt + '</div></div>';
      }).join('');

    var sline = '';
    if (st === 'shipped' || st === 'loading') {
      var bits = [];
      if (m.shipOfficer) bits.push('مسؤول الشحن: ' + esc(m.shipOfficer));
      if (m.shipHelper) bits.push('ساعده: ' + esc(m.shipHelper));
      if (m.shipGate) bits.push('البوابة: ' + esc(m.shipGate));
      if (m.shipArrive) bits.push('وصول السيارة: ' + esc(m.shipArrive));
      if (m.shipEnd) bits.push('انتهاء الشحن: ' + esc(m.shipEnd));
      if (bits.length) sline = '<div class="sline">' + bits.join(' · ') + '</div>';
    }

    var act = '';
    if (st === 'confirmed') {
      act = '<button class="btn sm" data-load="' + esc(r) + '">الشاحنة قيد التحميل الآن</button>' +
        '<button class="btn sm green" data-ship="' + esc(r) + '">تم الشحن</button>' +
        '<button class="btn sm red" data-na="' + esc(r) + '">لم تصل</button>';
    } else if (st === 'loading') {
      act = '<button class="btn sm green" data-ship="' + esc(r) + '">تم الشحن</button>' +
        '<button class="btn sm red" data-na="' + esc(r) + '">لم تصل</button>' +
        '<button class="btn sm ghost" data-back="' + esc(r) + '">إرجاع إلى الانتظار</button>';
    } else if (st === 'shipped') {
      act = (inv
        ? '<a class="invlink" href="' + esc(inv) + '" target="_blank" rel="noopener">فاتورة SAP</a>'
        : '<button class="btn sm ghost" data-inv="' + esc(r) + '">أضف رابط فاتورة SAP</button>') +
        '<button class="btn sm ghost" data-back="' + esc(r) + '">إرجاع إلى الانتظار</button>';
    } else if (st === 'notarrived') {
      act = '<button class="btn sm ghost" data-back="' + esc(r) + '">إرجاع إلى الانتظار</button>';
    }

    return '<div class="ocard" data-region="' + esc(r) + '">' + hd +
      '<div class="obd">' + rows + '</div>' + sline +
      '<div class="oact">' + act + '</div></div>';
  }

  function renderList() {
    var rs = regionsOf();
    var shown = rs.filter(function (r) { return filter === 'all' || U.status(date, r) === filter; });
    if (!rs.length) {
      $('list').innerHTML = '<div class="empty">لا توجد مناطق في هذا اليوم. يختار مسؤول الطلبيات المناطق من «جدول الطلبيات».</div>';
      return;
    }
    if (!shown.length) {
      $('list').innerHTML = '<div class="empty">لا توجد طلبيات في هذه الحالة.</div>';
      return;
    }
    /* المؤكدة واللي بتتحمل الأول */
    var order = { loading: 0, confirmed: 1, shipped: 2, notarrived: 3, draft: 4 };
    shown.sort(function (a, b) { return order[U.status(date, a)] - order[U.status(date, b)]; });
    $('list').innerHTML = shown.map(card).join('');
  }

  function renderAll() { renderKpis(); renderTabs(); renderList(); }

  /* ---------------- actions ---------------- */
  var shipRegion = null;

  function openShipModal(r) {
    shipRegion = r;
    $('smRegion').textContent = r;
    $('smInv').value = U.invOf(date, r) || '';
    var mm = U.meta(date, r) || {};
    var lastOfficer = '';
    try { lastOfficer = localStorage.getItem('uac_last_officer_v1') || ''; } catch (e) { }
    $('smOfficer').value = mm.shipOfficer || lastOfficer || '';
    $('smHelper').value = mm.shipHelper || '';
    $('smGate').value = mm.shipGate || '';
    $('smArrive').value = mm.shipArrive || '';
    $('smEnd').value = mm.shipEnd || '';
    var items = itemsOf(r);
    $('smRows').innerHTML = items.map(function (x) {
      return '<div class="qrow" data-code="' + esc(x.code) + '">' +
        '<div class="cd" style="font-weight:800;direction:ltr">' + esc(x.code) + '</div>' +
        '<div class="nm2">' + esc(x.name) + ' <span style="color:#6b7a90">(المطلوب ' + fmt(x.qty) + ')</span></div>' +
        '<input type="text" inputmode="decimal" value="' + x.qty + '">' +
        '</div>';
    }).join('');
    $('shipModal').classList.remove('hidden');
    setTimeout(function () {
      var first = $('smRows').querySelector('input');
      if (first) { first.focus(); first.select(); }
    }, 60);
  }
  function closeShipModal() { $('shipModal').classList.add('hidden'); shipRegion = null; }

  $('smSave').addEventListener('click', function () {
    if (!shipRegion) return;
    var rows = Array.prototype.slice.call($('smRows').querySelectorAll('.qrow'));
    rows.forEach(function (row) {
      var code = row.getAttribute('data-code');
      var v = parseFloat(String(row.querySelector('input').value).replace(/[^\d.]/g, ''));
      U.setShipQty(date, shipRegion, code, isFinite(v) ? v : 0);
    });
    var url = String($('smInv').value || '').trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    U.setInv(date, shipRegion, url);
    var officer = String($('smOfficer').value || '').trim();
    U.setMeta(date, shipRegion, 'shipOfficer', officer);
    U.setMeta(date, shipRegion, 'shipHelper', String($('smHelper').value || '').trim());
    U.setMeta(date, shipRegion, 'shipGate', String($('smGate').value || '').trim());
    U.setMeta(date, shipRegion, 'shipArrive', String($('smArrive').value || '').trim());
    U.setMeta(date, shipRegion, 'shipEnd', String($('smEnd').value || '').trim());
    try { if (officer) localStorage.setItem('uac_last_officer_v1', officer); } catch (e) { }
    U.setStatus(date, shipRegion, 'shipped');
    var rgn = shipRegion;
    var short = U.shortOf(date, rgn).length;
    closeShipModal();
    renderAll();
    toast(short ? ('تم الشحن ' + rgn + ' — ناقص ' + short + ' صنف') : ('تم الشحن ' + rgn + ' كاملة ✓'));
  });
  $('smCancel').addEventListener('click', closeShipModal);
  $('smClose').addEventListener('click', closeShipModal);

  var listEl = $('list');
  listEl.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-load]'))) {
      var r1 = b.getAttribute('data-load');
      U.setStatus(date, r1, 'loading');
      renderAll();
      toast('الشاحنة قيد التحميل الآن: ' + r1);
      return;
    }
    if ((b = e.target.closest('[data-ship]'))) { openShipModal(b.getAttribute('data-ship')); return; }
    if ((b = e.target.closest('[data-na]'))) {
      var r3 = b.getAttribute('data-na');
      if (!confirm('تعلّم «' + r3 + '» إنها لم تصل؟')) return;
      U.setStatus(date, r3, 'notarrived');
      renderAll();
      toast('تم تعليم ' + r3 + ' كـ«لم تصل»');
      return;
    }
    if ((b = e.target.closest('[data-back]'))) {
      var r4 = b.getAttribute('data-back');
      if (!confirm('ترجّع «' + r4 + '» لحالة «بانتظار التحميل»؟')) return;
      U.setStatus(date, r4, 'confirmed');
      renderAll();
      toast('أُرجعت إلى الانتظار: ' + r4);
      return;
    }
    if ((b = e.target.closest('[data-inv]'))) {
      var r5 = b.getAttribute('data-inv');
      var url = prompt('رابط فاتورة SAP لمنطقة ' + r5 + ':');
      if (url == null) return;
      url = String(url).trim();
      if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
      U.setInv(date, r5, url);
      renderAll();
      toast(url ? ('تم حفظ رابط فاتورة ' + r5) : ('تم مسح رابط فاتورة ' + r5));
      return;
    }
  });

  $('tabs').addEventListener('click', function (e) {
    var t = e.target.closest('[data-f]');
    if (!t) return;
    filter = t.getAttribute('data-f');
    renderAll();
  });

  var dayInput = $('dayInput');
  dayInput.value = date;
  dayInput.addEventListener('change', function () {
    var v = dayInput.value;
    if (!v) return;
    date = v;
    U.get().date = v; U.save();
    renderAll();
  });

  window.addEventListener('uac:remote', function () { U.reload(); renderAll(); });

  renderAll();
})();
