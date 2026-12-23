/* ============================================================
   confirm.js — شاشة تأكيد الطلبيات واحدة واحدة (wizard)
   - تاريخ اليوم فوق.
   - «السابق» و«التالي» للتنقل بين طلبيات المناطق.
   - كل طلبية بجدولها: الصنف · المطلوب (فرط) · بالسكيب · بالفرط.
   - تعديل الكمية من نفس الشاشة ثم «تأكيد» — تتأكد هي بس وينتقل للي بعدها.
   - في الآخر: جدول مراجعة لكل الطلبيات + اسم للدفعة + «إقفال التأكيد نهائي».
   التخزين كله من store.js (UacStore) زي باقي الصفحات.
   ============================================================ */
(function () {
  'use strict';

  var U = window.UacStore;
  if (!U) return;
  var D = window.DATA || { items: [], regions: [] };
  var ROLE = window.Shell ? Shell.require('confirm', ['entry', 'admin']) : U.role();
  if (!ROLE) return;

  var EN = function () { return window.I18n && I18n.lang() === 'en'; };
  function T(s) { return (EN() && window.I18n) ? I18n.T(s) : s; }

  var IT = {}, STD = {};
  (D.items || []).forEach(function (i) { IT[i.code] = i.name; STD[i.code] = Number(i.std) || 0; });
  /* ستاندرد الباليت من إعدادات الأصناف — نفس المصدر الوحيد */
  function stdOf(code) {
    var c = U.itemCfg ? U.itemCfg(code) : {};
    var n = Number(c && c.palletStd);
    if (n > 0) return n;
    return STD[code] || 0;
  }

  var state = { date: U.get().date || U.today(), idx: 0 };

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function fmt(n) { n = Number(n) || 0; return n.toLocaleString('en-US'); }
  function num2(n) { var s = (Number(n) || 0).toFixed(2); return s.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1'); }
  function skidOf(fart, std) { return std ? (Number(fart) || 0) / std : 0; }
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._h);
    toast._h = setTimeout(function () { t.classList.add('hidden'); }, 2400);
  }
  function day() { return U.day(state.date); }
  function locked() { var d = day(); return !!(d && d.lock && d.lock.at); }
  function orders() {
    var d = day();
    return (d.regions || []).filter(function (r) { return U.itemsOf(state.date, r).length > 0; });
  }
  function stOf(r) { return U.status(state.date, r); }
  function chipCls(st) { return st === 'draft' ? 'grey' : (st === 'confirmed' ? 'amber' : (st === 'loading' ? 'blue' : (st === 'shipped' ? 'green' : 'red'))); }
  function stLabel(st) { return T((U.STATUS[st] || U.STATUS.draft).long); }

  /* ---------- render: header + progress ---------- */
  function renderTop(list) {
    var d = day();
    var zone = $('lockZone');
    if (locked()) {
      var L = d.lock;
      zone.innerHTML = '<div class="lockbar"><span>' + T('تم إقفال التأكيد نهائيًا') + ': «' + esc(L.name) + '»</span>' +
        '<span class="muted" style="color:inherit">' + esc(L.atTxt || '') + ' · ' + fmt(L.orders ? L.orders.length : 0) + ' ' + T('طلبية') + '</span>' +
        '<span class="sp"></span><button type="button" class="btn sm ghost" id="reopenBtn">إعادة فتح التأكيد</button></div>';
    } else {
      zone.innerHTML = '';
    }
    var conf = list.filter(function (r) { return stOf(r) !== 'draft'; }).length;
    var pct = list.length ? Math.round(conf / list.length * 100) : 0;
    $('cztop').innerHTML = '<div class="prog"><div class="t">' + T('الطلبية') + ' ' + (list.length ? (state.idx + 1) : 0) + ' ' + T('من') + ' ' + list.length +
      ' · <span class="muted">' + T('مؤكدة') + ' ' + conf + ' ' + T('من') + ' ' + list.length + '</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div></div>' +
      '<button type="button" class="btn ghost sm" id="reviewBtn">' + T('مراجعة كل الطلبيات') + '</button>';
  }

  /* ---------- render: one order ---------- */
  function renderOrder(list) {
    var card = $('orderCard');
    if (!list.length) {
      card.innerHTML = '<div class="empty">' + T('لا توجد طلبيات بكميات في هذا اليوم.') +
        '<br><br><a class="btn" href="matrix.html">' + T('اذهب إلى جدول الطلبيات') + '</a></div>';
      $('czbar').innerHTML = '';
      return;
    }
    var r = list[state.idx];
    var st = stOf(r);
    var items = U.itemsOf(state.date, r);
    var isLocked = locked();
    var ro = isLocked || st !== 'draft';

    var fart = 0, skid = 0;
    items.forEach(function (x) { fart += x.qty; skid += skidOf(x.qty, stdOf(x.code)); });

    var rows = items.map(function (x, i) {
      var std = stdOf(x.code);
      var sk = skidOf(x.qty, std);
      var full = Math.floor(sk + 1e-9);
      var rem = Math.round(x.qty - full * std);
      var sub = std ? (rem > 0 ? (full + ' ' + T('سكيب') + ' + ' + fmt(rem) + ' ' + T('فرط')) : (full + ' ' + T('سكيب كامل')))
        : T('لا يوجد STD');
      return '<tr data-row="' + esc(x.code) + '">' +
        '<td class="it"><span>' + (i + 1) + '. ' + esc(IT[x.code] || T('صنف غير موجود في قائمة الأصناف')) + '</span><span class="cd">' + esc(x.code) + '</span></td>' +
        '<td style="text-align:center"><input class="qin" type="number" inputmode="numeric" min="0" step="1" data-code="' + esc(x.code) + '" value="' + x.qty + '"' + (ro ? ' disabled' : '') + '></td>' +
        '<td class="sk" data-sk="' + esc(x.code) + '">' + num2(sk) + '<small>' + sub + '</small></td>' +
        '<td class="num" data-fart="' + esc(x.code) + '">' + fmt(x.qty) + fartSub(x.code, x.qty) + '</td>' +
        '</tr>';
    }).join('');

    var inv = U.invOf(state.date, r);
    card.innerHTML =
      '<div class="ordhd">' +
        '<div><div class="no">' + T('طلبية') + ' ' + (state.idx + 1) + ' ' + T('من') + ' ' + list.length + '</div>' +
        '<div class="nm">' + esc(r) + '</div></div>' +
        '<span class="chip ' + chipCls(st) + '">' + stLabel(st) + '</span>' +
        '<span class="sp"></span>' +
        (inv ? '<a class="btn sm ghost" href="' + esc(inv) + '" target="_blank" rel="noopener">' + T('فاتورة SAP') + '</a>' : '') +
      '</div>' +
      (ro ? '<div class="lockbar warn" style="margin-bottom:10px">' + (isLocked
        ? T('التأكيد مقفول — لا يمكن تعديل الكميات. افتح التأكيد لو لازم تعدّل.')
        : T('هذه الطلبية مؤكدة — التعديل بعد التأكيد يكون بطلب تعديل من جدول الطلبيات.')) + '</div>' : '') +
      '<div style="overflow:auto"><table class="cz-t"><thead><tr>' +
        '<th>' + T('الصنف') + '</th><th style="text-align:center">' + T('المطلوب (فرط)') + '</th>' +
        '<th style="text-align:center">' + T('بالسكيب') + '</th><th style="text-align:center">' + T('بالفرط') + '</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="czfoot">' +
        '<div><div class="k">' + T('عدد الأصناف') + '</div><div class="v" id="totItems">' + items.length + '</div></div>' +
        '<div><div class="k">' + T('إجمالي الفرط') + '</div><div class="v" id="totFart">' + fmt(fart) + '</div></div>' +
        '<div><div class="k">' + T('إجمالي السكيب') + '</div><div class="v" id="totSkid">' + num2(skid) + '</div></div>' +
      '</div>';

    /* bottom bar */
    var canPrev = state.idx > 0;
    var canNext = state.idx < list.length - 1;
    var confirmTxt = st === 'draft' ? T('تأكيد هذه الطلبية والانتقال للتالية') : (canNext ? T('التالية') : T('مراجعة الكل'));
    $('czbar').innerHTML = '<div class="inner">' +
      '<button type="button" class="btn ghost" id="prevBtn"' + (canPrev ? '' : ' disabled') + '>' + T('السابق') + '</button>' +
      '<button type="button" class="btn ok' + (st === 'draft' ? '' : ' ghost') + '" id="mainBtn"' + (isLocked ? ' disabled' : '') + '>' + confirmTxt + '</button>' +
      '<button type="button" class="btn ghost" id="nextBtn"' + (canNext ? '' : ' disabled') + '>' + T('التالي') + '</button>' +
    '</div>';
  }

  function render() {
    var list = orders();
    if (state.idx > list.length - 1) state.idx = Math.max(0, list.length - 1);
    if (state.idx < 0) state.idx = 0;
    $('dayInput').value = state.date;
    renderTop(list);
    renderOrder(list);
    wire();
  }

  /* تفكيك الكمية على هرم التغليف (شرينكة / ديسبلاي / وحدة) */
  function fartSub(code, qty) {
    try {
      var p = U.packOf(code);
      if (!p.perDisplay || !p.dispPerShrink) return '';
      var b = U.breakdown(code, qty);
      return '<small>' + esc(b.text) + '</small>';
    } catch (e) { return ''; }
  }

  /* ---------- live recalculation while typing ---------- */
  function recalcRow(code) {
    var v = Number((document.querySelector('.qin[data-code="' + code + '"]') || {}).value) || 0;
    var std = stdOf(code);
    var sk = skidOf(v, std);
    var full = Math.floor(sk + 1e-9);
    var rem = Math.round(v - full * std);
    var sub = std ? (rem > 0 ? (full + ' ' + T('سكيب') + ' + ' + fmt(rem) + ' ' + T('فرط')) : (full + ' ' + T('سكيب كامل'))) : T('لا يوجد STD');
    var skEl = document.querySelector('[data-sk="' + code + '"]');
    if (skEl) skEl.innerHTML = num2(sk) + '<small>' + sub + '</small>';
    var fEl = document.querySelector('[data-fart="' + code + '"]');
    if (fEl) fEl.innerHTML = fmt(v) + fartSub(code, v);
    recalcTotals();
  }
  function recalcTotals() {
    var fart = 0, skid = 0, n = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.qin'), function (inp) {
      var v = Number(inp.value) || 0;
      if (v > 0) { n++; fart += v; skid += skidOf(v, stdOf(inp.getAttribute('data-code'))); }
    });
    if ($('totItems')) $('totItems').textContent = n;
    if ($('totFart')) $('totFart').textContent = fmt(fart);
    if ($('totSkid')) $('totSkid').textContent = num2(skid);
  }

  /* ---------- events ---------- */
  function wire() {
    var card = $('orderCard');
    Array.prototype.forEach.call(card.querySelectorAll('.qin'), function (inp) {
      inp.addEventListener('input', function () {
        var code = inp.getAttribute('data-code');
        var v = Math.max(0, Math.round(Number(inp.value) || 0));
        U.setQty(state.date, orders()[state.idx], code, v);
        recalcRow(code);
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
      });
    });
    var p = $('prevBtn'); if (p) p.addEventListener('click', function () { state.idx--; render(); window.scrollTo(0, 0); });
    var n = $('nextBtn'); if (n) n.addEventListener('click', function () { state.idx++; render(); window.scrollTo(0, 0); });
    var m = $('mainBtn'); if (m) m.addEventListener('click', mainAction);
    var rv = $('reviewBtn'); if (rv) rv.addEventListener('click', openReview);
    var ro = $('reopenBtn'); if (ro) ro.addEventListener('click', reopen);
  }

  function mainAction() {
    var list = orders();
    if (!list.length) return;
    var r = list[state.idx];
    var st = stOf(r);
    if (st === 'draft') {
      if (!U.itemsOf(state.date, r).length) { toast(T('لا توجد كميات في هذه الطلبية')); return; }
      U.setStatus(state.date, r, 'confirmed');
      toast(T('تم تأكيد طلبية') + ' ' + r);
      if (state.idx < list.length - 1) { state.idx++; render(); window.scrollTo(0, 0); }
      else { render(); openReview(); }
      return;
    }
    if (state.idx < list.length - 1) { state.idx++; render(); window.scrollTo(0, 0); }
    else openReview();
  }

  /* ---------- review window ---------- */
  function orderStats(r) {
    var items = U.itemsOf(state.date, r), fart = 0, skid = 0;
    items.forEach(function (x) { fart += x.qty; skid += skidOf(x.qty, stdOf(x.code)); });
    return { n: items.length, fart: fart, skid: skid };
  }

  function openReview() {
    var list = orders();
    var d = day();
    var L = d.lock && d.lock.at ? d.lock : null;
    var conf = list.filter(function (r) { return stOf(r) !== 'draft'; });
    var totalFart = 0, totalSkid = 0;
    list.forEach(function (r) { var s = orderStats(r); totalFart += s.fart; totalSkid += s.skid; });

    var rows = list.map(function (r, i) {
      var s = orderStats(r), st = stOf(r);
      return '<tr class="' + (st === 'draft' ? 'na' : '') + '">' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td class="nm">' + esc(r) + '</td>' +
        '<td class="num">' + s.n + '</td>' +
        '<td class="num">' + fmt(s.fart) + '</td>' +
        '<td class="num">' + num2(s.skid) + '</td>' +
        '<td>' + (st === 'draft'
          ? '<span class="chip grey">' + T('لم تؤكد بعد') + '</span>'
          : '<span class="chip green">' + T('مؤكدة') + '</span>') + '</td>' +
        '</tr>';
    }).join('');

    var body =
      '<div class="muted" style="margin-bottom:10px">' + T('هذه كل طلبيات اليوم. راجعها قبل ما تقفل التأكيد — بعد الإقفال ما ينفعش تعديل إلا بفتح التأكيد.') + '</div>' +
      '<div class="rvwscroll"><table class="rvw"><thead><tr>' +
        '<th>#</th><th>' + T('المنطقة') + '</th><th>' + T('أصناف') + '</th><th>' + T('فرط') + '</th><th>' + T('سكيب') + '</th><th>' + T('الحالة') + '</th>' +
      '</tr></thead><tbody>' + rows +
        '<tr class="sum"><td></td><td>' + T('الإجمالي') + '</td><td class="num">' + list.reduce(function (a, r) { return a + orderStats(r).n; }, 0) + '</td>' +
        '<td class="num">' + fmt(totalFart) + '</td><td class="num">' + num2(totalSkid) + '</td>' +
        '<td>' + conf.length + ' / ' + list.length + '</td></tr>' +
      '</tbody></table></div>' +
      '<div class="field" style="margin-top:12px"><label>' + T('اسم دفعة التأكيد') + '</label>' +
        '<input type="text" id="batchName" value="' + esc(L ? L.name : (T('تأكيد طلبيات') + ' ' + state.date)) + '"' + (L ? ' disabled' : '') + '></div>';

    var foot = L
      ? '<span class="muted" style="flex:1">' + T('مقفولة') + ' · ' + esc(L.atTxt || '') + '</span>' +
        '<button type="button" class="btn ghost" data-x="close">' + T('إغلاق') + '</button>'
      : '<button type="button" class="btn ghost" data-x="close">' + T('رجوع للتأكيد') + '</button>' +
        '<span style="flex:1"></span>' +
        '<button type="button" class="btn green" id="closeBatch">' + T('إقفال التأكيد نهائي') + '</button>';

    showModal(T('مراجعة التأكيد') + ' — ' + state.date, body, foot);

    var cb = document.getElementById('closeBatch');
    if (cb) cb.addEventListener('click', function () {
      var nameEl = document.getElementById('batchName');
      var name = (nameEl && nameEl.value.trim()) || (T('تأكيد طلبيات') + ' ' + state.date);
      var pending = list.length - conf.length;
      if (pending > 0 && !window.confirm(T('يوجد') + ' ' + pending + ' ' + T('طلبية لم تُؤكد بعد. هل تريد إقفال التأكيد على أي حال؟'))) return;
      if (!window.confirm(T('إقفال التأكيد نهائيًا باسم') + ' «' + name + '»؟')) return;
      var dd = day();
      U.setLock(state.date, {
        name: name,
        at: U.nowISO(),
        atTxt: new Date().toLocaleString(EN() ? 'en-GB' : 'ar-EG', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }),
        by: U.role(),
        orders: list.map(function (r) { var s = orderStats(r); return { region: r, items: s.n, fart: s.fart, skid: Number(s.skid.toFixed(2)), status: stOf(r) }; }),
        totalFart: totalFart,
        totalSkid: Number(totalSkid.toFixed(2)),
        confirmed: conf.length,
        total: list.length
      });
      hideModal();
      render();
      toast(T('تم إقفال التأكيد') + ' — ' + name);
    });
  }

  function reopen() {
    var L = day().lock;
    if (!L) return;
    if (!window.confirm(T('إعادة فتح التأكيد؟') + ' «' + L.name + '» — ' + T('ستتمكن من تعديل الكميات مرة أخرى.'))) return;
    U.setLock(state.date, null);
    render();
    toast(T('تم إعادة فتح التأكيد'));
  }

  /* ---------- tiny modal ---------- */
  function showModal(title, bodyHtml, footHtml) {
    hideModal();
    var m = document.createElement('div');
    m.className = 'modal';
    m.id = 'czModal';
    m.innerHTML = '<div class="modal-card" style="max-width:820px">' +
      '<div class="modal-hd"><h2>' + title + '</h2><button type="button" class="modal-x" data-x="close">×</button></div>' +
      '<div class="modal-bd">' + bodyHtml + '</div>' +
      '<div class="modal-ft">' + footHtml + '</div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      if (e.target === m || (e.target.getAttribute && e.target.getAttribute('data-x') === 'close')) hideModal();
    });
  }
  function hideModal() { var m = document.getElementById('czModal'); if (m) m.remove(); }

  /* ---------- date ---------- */
  $('dayInput').addEventListener('change', function () {
    var v = this.value;
    if (!v) return;
    state.date = v;
    state.idx = 0;
    var s = U.get(); s.date = v; U.save();
    render();
  });

  window.addEventListener('uac:remote', function () { U.reload(); render(); });

  render();
})();
