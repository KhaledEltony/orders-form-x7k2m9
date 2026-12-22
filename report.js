/* report.js — تقرير آخر اليوم */
(function () {
  'use strict';
  var U = window.UacStore, ST = U.STATUS;
  var D = window.DATA || { meta: {}, items: [] };
  var BY = {};
  (D.items || []).forEach(function (i) { BY[i.code] = i; });

  var ROLE = Shell.require('report', ['admin']);
  if (!ROLE) return;

  var date = U.get().date || U.today();
  var $ = function (id) { return document.getElementById(id); };
  var nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function fmt(n) { return nf.format(Number(n) || 0); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ddmm(dstr) {
    if (!dstr) return '';
    var p = dstr.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  function timeNow() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    var h = d.getHours(), ap = h >= 12 ? (window.I18n && I18n.isEn() ? 'PM' : 'م') : (window.I18n && I18n.isEn() ? 'AM' : 'ص');
    h = h % 12; if (h === 0) h = 12;
    return p(h) + ':' + p(d.getMinutes()) + ' ' + ap;
  }
  function dayName(dstr) {
    var d = new Date(dstr + 'T00:00:00');
    return d.toLocaleDateString(window.I18n && I18n.isEn() ? 'en-GB' : 'ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  function nameOf(code) {
    var it = BY[code];
    return it && it.name ? it.name : 'صنف غير موجود في قائمة الأصناف';
  }

  function build() {
    var rs = (U.day(date).regions || []).slice();
    var asked = [], full = [], short = [], na = [], pending = [], draft = [];
    rs.forEach(function (r) {
      var st = U.status(date, r);
      if (st === 'draft') { draft.push(r); return; }
      asked.push(r);
      if (st === 'notarrived') { na.push(r); return; }
      if (st === 'shipped') {
        if (U.shortOf(date, r).length) short.push(r); else full.push(r);
      } else {
        pending.push(r);
      }
    });

    var pct = asked.length ? Math.round((full.length + short.length) / asked.length * 100) : 0;

    /* النواقص لكل منطقة + الأصناف الناقصة في أكتر من منطقة */
    var shortByRegion = {}, codeRegions = {}, codeShort = {};
    short.forEach(function (r) {
      var list = U.shortOf(date, r);
      shortByRegion[r] = list;
      list.forEach(function (x) {
        codeRegions[x.code] = (codeRegions[x.code] || 0) + 1;
        codeShort[x.code] = (codeShort[x.code] || 0) + (x.want - x.got);
      });
    });
    var multi = Object.keys(codeRegions).filter(function (c) { return codeRegions[c] >= 2; })
      .sort(function (a, b) { return codeRegions[b] - codeRegions[a]; });

    var html = '';

    html += '<div class="rhead">' +
      '<div class="co"><b>' + esc((D.meta && D.meta.company) || 'الشركة العربية المتحدة للصناعات الغذائية') + '</b>' +
      '<span>تقرير آخر اليوم — تحميل طلبيات المناطق</span></div>' +
      '<div class="dt"><b>' + esc(dayName(date)) + '</b>' +
      'طُبع: ' + timeNow() + '</div></div>';

    html += '<div class="rgrid">' +
      '<div class="rbox"><div class="n">' + asked.length + '</div><div class="l">مناطق مطلوبة</div></div>' +
      '<div class="rbox ok"><div class="n">' + full.length + '</div><div class="l">حُمّلت كاملة</div></div>' +
      '<div class="rbox short"><div class="n">' + short.length + '</div><div class="l">ناقصة</div></div>' +
      '<div class="rbox na"><div class="n">' + na.length + '</div><div class="l">لم تصل</div></div>' +
      '<div class="rbox pct"><div class="n">' + pct + '%</div><div class="l">نسبة التنفيذ</div></div>' +
      '</div>';

    /* جدول المناطق */
    var totWant = 0, totGot = 0;
    var rows = rs.map(function (r) {
      var st = U.status(date, r), stc = ST[st] || ST.draft;
      var want = U.totalOf(date, r);
      var got = 0;
      if (st === 'shipped') {
        U.loadedOf(date, r).forEach(function (x) { got += x.got; });
      }
      if (st !== 'draft') totWant += want;
      if (st === 'shipped') totGot += got;
      var note = '';
      if (st === 'shipped') note = U.shortOf(date, r).length ? ('ناقص ' + U.shortOf(date, r).length + ' صنف') : 'كاملة';
      else if (st === 'notarrived') note = 'الشاحنة لم تصل';
      else if (st === 'draft') note = 'مسودة';
      else note = 'لم تُحمّل بعد';
      return '<tr><td>' + esc(r) + '</td><td>' + U.itemsOf(date, r).length + '</td>' +
        '<td class="num">' + fmt(want) + '</td>' +
        '<td class="num">' + (st === 'shipped' ? fmt(got) : '—') + '</td>' +
        '<td>' + esc(stc.label) + '</td><td>' + esc(note) + '</td></tr>';
    }).join('');

    html += '<h3 class="sec">حالة المناطق</h3>' +
      '<table class="r"><thead><tr><th>المنطقة</th><th>أصناف</th><th>مطلوب (فرط)</th><th>تم التحميل (فرط)</th><th>الحالة</th><th>ملاحظة</th></tr></thead>' +
      '<tbody>' + rows + '<tr class="tot"><td>الإجمالي</td><td></td><td class="num">' + fmt(totWant) + '</td><td class="num">' + fmt(totGot) + '</td><td></td><td></td></tr></tbody></table>';

    /* النواقص */
    if (short.length) {
      var sh = short.map(function (r) {
        return U.shortOf(date, r).map(function (x) {
          return '<tr><td>' + esc(r) + '</td><td>' + esc(x.code) + '</td><td>' + esc(nameOf(x.code)) + '</td>' +
            '<td class="num">' + fmt(x.want) + '</td><td class="num">' + fmt(x.got) + '</td>' +
            '<td class="num">' + fmt(x.want - x.got) + '</td></tr>';
        }).join('');
      }).join('');
      html += '<h3 class="sec">النواقص (الكميات التي حُمّلت أقل من المطلوب)</h3>' +
        '<table class="r"><thead><tr><th>المنطقة</th><th>الكود</th><th>الصنف</th><th>مطلوب</th><th>تم التحميل</th><th>الناقص</th></tr></thead><tbody>' + sh + '</tbody></table>';
    }

    /* أصناف ناقصة في أكثر من منطقة */
    html += '<h3 class="sec">أصناف ناقصة في أكثر من منطقة</h3>';
    if (multi.length) {
      html += '<table class="r"><thead><tr><th>الكود</th><th>الصنف</th><th>عدد المناطق الناقصة فيها</th><th>الإجمالي الناقص (فرط)</th></tr></thead><tbody>' +
        multi.map(function (c) {
          return '<tr><td>' + esc(c) + '</td><td>' + esc(nameOf(c)) + '</td>' +
            '<td class="num">' + codeRegions[c] + '</td><td class="num">' + fmt(codeShort[c]) + '</td></tr>';
        }).join('') + '</tbody></table>';
    } else {
      html += '<div class="muted">لا يوجد صنف ناقص في أكثر من منطقة.</div>';
    }

    if (na.length) {
      html += '<h3 class="sec">مناطق لم تصل</h3><div>' + na.map(function (r) {
        return '<span class="chip red" style="margin:2px 4px 2px 0">' + esc(r) + '</span>';
      }).join('') + '</div>';
    }
    if (pending.length) {
      html += '<h3 class="sec">مناطق لم تُحمّل بعد</h3><div>' + pending.map(function (r) {
        var st = ST[U.status(date, r)] || ST.draft;
        return '<span class="chip ' + st.color + '" style="margin:2px 4px 2px 0">' + esc(r) + ' — ' + st.label + '</span>';
      }).join('') + '</div>';
    }
    if (draft.length) {
      html += '<h3 class="sec">مناطق مسودة (لم تُؤكَّد)</h3><div>' + draft.map(function (r) {
        return '<span class="chip grey" style="margin:2px 4px 2px 0">' + esc(r) + '</span>';
      }).join('') + '</div>';
    }

    html += '<div class="rfoot"><div class="sign">توقيع مسؤول الشحن</div><div class="sign">توقيع المشرف</div></div>';

    $('report').innerHTML = html;
    $('subline').textContent = dayName(date) + ' · ' + asked.length + ' منطقة مطلوبة · ' + pct + '% تنفيذ';
  }

  $('printBtn').addEventListener('click', function () { window.print(); });

  var dayInput = $('dayInput');
  dayInput.value = date;
  dayInput.addEventListener('change', function () {
    if (!dayInput.value) return;
    date = dayInput.value;
    U.get().date = date; U.save();
    build();
  });

  build();
})();
