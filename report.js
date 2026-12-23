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
  function rBadge(name) {
    var t = U.regionType ? U.regionType(name) : '';
    return t === 'complex' ? '<span class="rtyp complex">مجمع</span>' : (t === 'agent' ? '<span class="rtyp agent">وكيل</span>' : '<span class="rtyp">غير محدد</span>');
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
      return '<tr><td>' + esc(r) + rBadge(r) + '</td><td>' + U.itemsOf(date, r).length + '</td>' +
        '<td class="num">' + fmt(want) + '</td>' +
        '<td class="num">' + (st === 'shipped' ? fmt(got) : '—') + '</td>' +
        '<td>' + esc(stc.label) + '</td><td>' + esc(note) + '</td></tr>';
    }).join('');

    html += '<h3 class="sec">حالة المناطق</h3>' +
      '<table class="r"><thead><tr><th>المنطقة</th><th>أصناف</th><th>مطلوب (فرط)</th><th>تم التحميل (فرط)</th><th>الحالة</th><th>ملاحظة</th></tr></thead>' +
      '<tbody>' + rows + '<tr class="tot"><td>الإجمالي</td><td></td><td class="num">' + fmt(totWant) + '</td><td class="num">' + fmt(totGot) + '</td><td></td><td></td></tr></tbody></table>';

    /* تفكيك الكميات على هرم التغليف (شرينكة / ديسبلاي / وحدة) */
    var byCode = {};
    rs.forEach(function (r) {
      if (U.status(date, r) === 'draft') return;
      U.itemsOf(date, r).forEach(function (x) {
        byCode[x.code] = (byCode[x.code] || 0) + (Number(x.qty) || 0);
      });
    });
    function stdOf(code) {
      var c = U.itemCfg(code);
      var n = Number(c && c.palletStd);
      if (n > 0) return n;
      var it = BY[code];
      return (it && Number(it.std) > 0) ? Number(it.std) : 0;
    }
    var packRows = Object.keys(byCode).filter(function (c) {
      var p = U.packOf(c);
      return (p.perDisplay > 0 && p.dispPerShrink > 0) || stdOf(c) > 0;
    }).sort().map(function (c) {
      var b = U.breakdown(c, byCode[c]);
      var st = stdOf(c);
      var pal = st ? (byCode[c] / st) : 0;
      var palTxt = st ? ((Math.abs(pal - Math.round(pal)) < 0.005) ? String(Math.round(pal)) : pal.toFixed(2)) : '—';
      var cfg = U.packOf(c);
      var hasPack = cfg.perDisplay > 0 && cfg.dispPerShrink > 0;
      return '<tr><td>' + esc(c) + '</td><td>' + esc(nameOf(c)) + '</td>' +
        '<td class="num">' + fmt(byCode[c]) + '</td>' +
        '<td class="num">' + (hasPack ? b.shrinks : '—') + '</td>' +
        '<td class="num">' + (hasPack ? b.displays : '—') + '</td>' +
        '<td class="num">' + (hasPack ? b.units : '—') + '</td>' +
        '<td class="num">' + palTxt + '</td></tr>';
    }).join('');
    if (packRows) {
      html += '<h3 class="sec">تفكيك الكميات على التغليف</h3>' +
        '<table class="r"><thead><tr><th>الكود</th><th>الصنف</th><th>المطلوب (فرط)</th><th>شرينكات</th><th>ديسبلاي</th><th>وحدات</th><th>باليت</th></tr></thead>' +
        '<tbody>' + packRows + '</tbody></table>';
    }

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
    renderDoneBar();
  }

  $('printBtn').addEventListener('click', function () { window.print(); });

  /* ---------- إشعار «التحميل خلص» + إرسال يدوي ---------- */
  function summaryText() {
    var rs = (U.day(date).regions || []).slice();
    var asked = 0, shipped = 0, shortN = 0, na = 0, fart = 0, got = 0;
    rs.forEach(function (r) {
      var st = U.status(date, r);
      if (st === 'draft') return;
      asked++;
      if (st === 'notarrived') na++;
      if (st === 'shipped') {
        shipped++;
        if (U.shortOf(date, r).length) shortN++;
        U.loadedOf(date, r).forEach(function (x) { got += x.got; });
      }
      fart += U.totalOf(date, r);
    });
    var lines = [
      'تقرير آخر اليوم — ' + date,
      'مناطق مطلوبة: ' + asked + ' · تم شحنها: ' + shipped + ' · ناقصة: ' + shortN + ' · لم تصل: ' + na,
      'إجمالي المطلوب: ' + fmt(fart) + ' فرط · تم تحميله: ' + fmt(got) + ' فرط'
    ];
    if (shortN) lines.push('فيه ' + shortN + ' منطقة ناقصة — التفاصيل في التقرير.');
    lines.push('من إعداد: ' + (U.roleName(U.role()) || '') + ' — ' + date);
    return lines.join('\n');
  }
  function renderDoneBar() {
    var bar = $('doneBar');
    if (!bar) return;
    var rs = (U.day(date).regions || []).slice();
    var asked = 0, shipped = 0;
    rs.forEach(function (r) {
      var st = U.status(date, r);
      if (st !== 'draft') asked++;
      if (st === 'shipped') shipped++;
    });
    if (!asked || shipped < asked) { bar.classList.add('hidden'); bar.innerHTML = ''; return; }
    bar.classList.remove('hidden');
    bar.innerHTML = '<div class="dbx"><div><b>التحميل خلص</b> — ' + shipped + ' من ' + asked + ' منطقة اتشحنتوا (' + ddmm(date) + ').</div>' +
      '<span class="dbnote">الإرسال يدوي: راجع الأرقام، وبعدين انسخ الملخص أو شاركه بنفسك.</span>' +
      '<span style="flex:1"></span>' +
      '<button class="btn sm" id="dbCopy">نسخ الملخص</button>' +
      '<button class="btn sm ghost" id="dbShare">مشاركة</button></div>';
    var c = $('dbCopy'), sh = $('dbShare');
    if (c) c.addEventListener('click', copySummary);
    if (sh) sh.addEventListener('click', shareSummary);
  }
  function copySummary() {
    var t = summaryText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { alert('تم نسخ الملخص — الصقه في واتساب أو أي مكان.'); },
        function () { window.prompt('انسخ الملخص:', t); });
    } else { window.prompt('انسخ الملخص:', t); }
  }
  function shareSummary() {
    var t = summaryText();
    if (navigator.share) {
      navigator.share({ title: 'تقرير آخر اليوم — ' + date, text: t }).catch(function () { });
    } else copySummary();
  }
  var cb = $('copyBtn'); if (cb) cb.addEventListener('click', copySummary);
  var sb = $('shareBtn'); if (sb) sb.addEventListener('click', shareSummary);

  window.addEventListener('uac:remote', function () { U.reload(); build(); renderDoneBar(); });

  var dayInput = $('dayInput');
  dayInput.value = date;
  dayInput.addEventListener('change', function () {
    if (!dayInput.value) return;
    date = dayInput.value;
    U.get().date = date; U.save();
    build(); renderDoneBar();
  });

  build();
})();
