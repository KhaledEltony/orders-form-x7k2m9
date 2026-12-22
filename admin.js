/* admin.js — لوحة حالة الطلبيات عند الأدمن */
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
  function timeOf(iso) {
    if (!iso) return '—';
    var d = new Date(iso), p = function (n) { return String(n).padStart(2, '0'); };
    var h = d.getHours(), ap = h >= 12 ? 'م' : 'ص';
    h = h % 12; if (h === 0) h = 12;
    return p(h) + ':' + p(d.getMinutes()) + ' ' + ap;
  }
  function dayName(dstr) {
    var d = new Date(dstr + 'T00:00:00');
    return d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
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
      '<div class="kpi wait"><div class="n">' + c.confirmed + '</div><div class="l">مستنية التحميل</div></div>' +
      '<div class="kpi load"><div class="n">' + c.loading + '</div><div class="l">بتتحمل الآن</div></div>' +
      '<div class="kpi ship"><div class="n">' + c.shipped + '</div><div class="l">شحنت</div></div>' +
      '<div class="kpi na"><div class="n">' + c.notarrived + '</div><div class="l">ما جاتش</div></div>';

    var done = c.shipped, asked = rs.length - c.draft;
    var pct = asked ? Math.round(done / asked * 100) : 0;
    $('sum').innerHTML =
      '<div><div class="big">' + done + ' / ' + asked + '</div><div class="lbl">مناطق اتحملت من إجمالي المؤكد</div></div>' +
      '<div><div class="big">' + pct + '%</div><div class="lbl">نسبة التنفيذ</div></div>' +
      '<div><div class="big">' + fmt(fart.shipped) + '</div><div class="lbl">فرط اتحمل</div></div>' +
      '<div><div class="big">' + fmt(fart.confirmed + fart.loading) + '</div><div class="lbl">فرط لسه مستني</div></div>' +
      '<div><div class="big">' + c.draft + '</div><div class="lbl">منطقة لسه مسودة</div></div>';

    var tabs = [{ k: 'all', l: 'الكل', n: rs.length },
      { k: 'draft', l: 'مسودة', n: c.draft },
      { k: 'confirmed', l: 'مستنية', n: c.confirmed },
      { k: 'loading', l: 'بتتحمل الآن', n: c.loading },
      { k: 'shipped', l: 'شحنت', n: c.shipped },
      { k: 'notarrived', l: 'ما جاتش', n: c.notarrived }];
    $('tabs').innerHTML = tabs.map(function (t) {
      return '<button class="tab' + (filter === t.k ? ' on' : '') + '" data-f="' + t.k + '">' +
        t.l + ' <span style="opacity:.7">(' + t.n + ')</span></button>';
    }).join('');

    var shown = rs.filter(function (r) { return filter === 'all' || U.status(date, r) === filter; });
    if (!rs.length) {
      $('rows').innerHTML = '<tr><td colspan="8" style="text-align:center;color:#6b7a90;padding:24px">مفيش مناطق في اليوم ده.</td></tr>';
      return;
    }
    if (!shown.length) {
      $('rows').innerHTML = '<tr><td colspan="8" style="text-align:center;color:#6b7a90;padding:24px">مفيش طلبيات في الحالة دي.</td></tr>';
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
        '<td>' + (inv ? '<a class="invlink" href="' + esc(inv) + '" target="_blank" rel="noopener">🔗 فاتورة</a>' : '<span class="t">—</span>') + '</td>' +
        '</tr>';
    }).join('');
  }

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
    render();
  });

  render();
})();
