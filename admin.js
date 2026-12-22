/* admin.js — لوحة حالة الطلبيات عند المدير النظام */
(function () {
  'use strict';
  var U = window.UacStore, ST = U.STATUS;
  var ROLE = Shell.require('admin', ['admin']);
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
    if (!iso) return '—';
    var d = new Date(iso), p = function (n) { return String(n).padStart(2, '0'); };
    var h = d.getHours(), ap = h >= 12 ? (window.I18n && I18n.isEn() ? 'PM' : 'م') : (window.I18n && I18n.isEn() ? 'AM' : 'ص');
    h = h % 12; if (h === 0) h = 12;
    return p(h) + ':' + p(d.getMinutes()) + ' ' + ap;
  }
  function dayName(dstr) {
    var d = new Date(dstr + 'T00:00:00');
    return d.toLocaleDateString(window.I18n && I18n.isEn() ? 'en-GB' : 'ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function regions() { return (U.day(date).regions || []).slice(); }

  function render() {
    var rs = regions();
    var c = { draft: 0, confirmed: 0, loading: 0, shipped: 0, notarrived: 0 };
    var fart = { draft: 0, confirmed: 0, loading: 0, shipped: 0, notarrived: 0 };
    rs.forEach(function (r) {
      var st = U.status(date, r);
      c[st] = (c[st] || 0) + 1;
      fart[st] += U.totalOf(date, r);
    });
    $('subline').textContent = dayName(date) + ' · ' + rs.length + ' منطقة في اليوم';

    $('kpis').innerHTML =
      '<div class="kpi wait"><div class="n">' + c.confirmed + '</div><div class="l">بانتظار التحميل</div></div>' +
      '<div class="kpi load"><div class="n">' + c.loading + '</div><div class="l">قيد التحميل الآن</div></div>' +
      '<div class="kpi ship"><div class="n">' + c.shipped + '</div><div class="l">تم الشحن</div></div>' +
      '<div class="kpi na"><div class="n">' + c.notarrived + '</div><div class="l">لم تصل</div></div>';

    var done = c.shipped, asked = rs.length - c.draft;
    var pct = asked ? Math.round(done / asked * 100) : 0;
    $('sum').innerHTML =
      '<div><div class="big">' + done + ' / ' + asked + '</div><div class="lbl">مناطق حُمّلت من إجمالي المؤكد</div></div>' +
      '<div><div class="big">' + pct + '%</div><div class="lbl">نسبة التنفيذ</div></div>' +
      '<div><div class="big">' + fmt(fart.shipped) + '</div><div class="lbl">فرط حُمّل</div></div>' +
      '<div><div class="big">' + fmt(fart.confirmed + fart.loading) + '</div><div class="lbl">فرط بانتظار التحميل</div></div>' +
      '<div><div class="big">' + c.draft + '</div><div class="lbl">منطقة مسودة</div></div>';

    var tabs = [{ k: 'all', l: 'الكل', n: rs.length },
      { k: 'draft', l: 'مسودة', n: c.draft },
      { k: 'confirmed', l: 'بانتظار التحميل', n: c.confirmed },
      { k: 'loading', l: 'قيد التحميل الآن', n: c.loading },
      { k: 'shipped', l: 'تم الشحن', n: c.shipped },
      { k: 'notarrived', l: 'لم تصل', n: c.notarrived }];
    $('tabs').innerHTML = tabs.map(function (t) {
      return '<button class="tab' + (filter === t.k ? ' on' : '') + '" data-f="' + t.k + '">' +
        t.l + ' <span style="opacity:.7">(' + t.n + ')</span></button>';
    }).join('');

    var shown = rs.filter(function (r) { return filter === 'all' || U.status(date, r) === filter; });
    if (!rs.length) {
      $('rows').innerHTML = '<tr><td colspan="8" style="text-align:center;color:#6b7a90;padding:24px">لا توجد مناطق في هذا اليوم.</td></tr>';
      return;
    }
    if (!shown.length) {
      $('rows').innerHTML = '<tr><td colspan="8" style="text-align:center;color:#6b7a90;padding:24px">لا توجد طلبيات في هذه الحالة.</td></tr>';
      return;
    }
    $('rows').innerHTML = shown.map(function (r) {
      var st = U.status(date, r), stc = ST[st] || ST.draft;
      var m = U.meta(date, r), inv = U.invOf(date, r);
      var n = U.itemsOf(date, r).length;
      return '<tr>' +
        '<td class="rgn">' + esc(r) + '</td>' +
        '<td class="num">' + n + '</td>' +
        '<td class="num">' + fmt(U.totalOf(date, r)) + '</td>' +
        '<td><span class="chip ' + stc.color + '">' + stc.label + '</span></td>' +
        '<td class="t">' + timeOf(m.confirmedAt) + '</td>' +
        '<td class="t">' + timeOf(m.loadingAt) + '</td>' +
        '<td class="t">' + timeOf(m.shippedAt) + '</td>' +
        '<td>' + (inv ? '<a class="invlink" href="' + esc(inv) + '" target="_blank" rel="noopener">فاتورة</a>' : '<span class="t">—</span>') + '</td>' +
        '</tr>';
    }).join('');
  }

  /* ---------------- طلبات التعديل ---------------- */
  var KIND = { qty: 'كمية', cancel: 'إلغاء صنف', code: 'كود خاطئ', other: 'تاني' };
  function ddmm(dstr) {
    if (!dstr) return '';
    var p = dstr.split('-');
    return p[2] + '/' + p[1];
  }
  function ticketHtml(t) {
    var chg = (t.changes || []).map(function (c) {
      return '<span class="chg">' + esc(c.code) + ': ' + fmt(c.from) + ' → ' + fmt(c.to) + '</span>';
    }).join('');
    var chip = t.status === 'open'
      ? '<span class="chip amber">مفتوح</span>'
      : (t.status === 'approved' ? '<span class="chip green">نُفّذ</span>' : '<span class="chip red">مرفوض</span>');
    var acts = t.status === 'open'
      ? '<div class="tk-a"><button class="btn sm green" data-ok="' + t.id + '">موافقة وتنفيذ</button>' +
        '<button class="btn sm red" data-no="' + t.id + '">رفض</button></div>'
      : '';
    return '<div class="tk ' + (t.status === 'open' ? 'open' : '') + '">' +
      '<div class="tk-h"><span class="id">#' + esc(t.id) + '</span>' +
      '<span class="rgn">' + esc(t.region) + '</span>' +
      '<span class="when">يوم ' + ddmm(t.day) + ' · ' + timeOf(t.at) + ' · ' + esc(KIND[t.kind] || t.kind) + '</span>' +
      chip + '</div>' +
      (t.note ? '<div class="tk-b">' + esc(t.note) + '</div>' : '') +
      (chg ? '<div class="tk-b">' + chg + '</div>' : '') +
      acts + '</div>';
  }
  function renderTickets() {
    var open = U.tickets({ status: 'open' });
    var decided = U.tickets().filter(function (t) { return t.status !== 'open'; }).slice(0, 5);
    $('tkCount').textContent = open.length ? ('· ' + open.length + ' مفتوح') : '· لا يوجد شيء مفتوح';
    if (!open.length && !decided.length) {
      $('tkList').innerHTML = '<div class="muted">لا توجد طلبات. أي تعديل بعد تأكيد الطلبية يصل إلى هنا.</div>';
      return;
    }
    $('tkList').innerHTML = open.map(ticketHtml).join('') +
      (decided.length ? '<div class="muted" style="margin:10px 0 6px">آخر القرارات</div>' + decided.map(ticketHtml).join('') : '');
  }
  $('tkList').addEventListener('click', function (e) {
    var ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]');
    if (ok) {
      var t = U.decideTicket(ok.getAttribute('data-ok'), 'approve');
      render(); renderTickets();
      toast(t ? ('نُفّذ التعديل على ' + t.region) : 'الطلب مش مفتوح');
      return;
    }
    if (no) {
      var t2 = U.decideTicket(no.getAttribute('data-no'), 'reject');
      renderTickets();
      toast(t2 ? ('تم رفض الطلب: ' + t2.region) : 'الطلب غير مفتوح');
    }
  });

  $('tabs').addEventListener('click', function (e) {
    var t = e.target.closest('[data-f]');
    if (!t) return;
    filter = t.getAttribute('data-f');
    render();
  });

  var dayInput = $('dayInput');
  dayInput.value = date;
  dayInput.addEventListener('change', function () {
    if (!dayInput.value) return;
    date = dayInput.value;
    U.get().date = date; U.save();
    render(); renderTickets();
  });

  render();
  renderTickets();
})();
