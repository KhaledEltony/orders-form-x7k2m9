(function () {
  'use strict';
  var ROLE = window.Shell ? Shell.require('balances', ['entry','admin']) : '';
  if (!ROLE) return;

  var D = window.DATA || { items: [] };
  var NAME_BY_CODE = {};
  (D.items || []).forEach(function (it) { NAME_BY_CODE[it.code] = it.name; });

  var STORE = 'uac_balances_v1';
  var state = load();          // {fileName, importedAt, rows:[{code,after,expected,total,computed}]}
  var search = '';
  var lastDeleted = null;

  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && Array.isArray(s.rows)) return s;
      }
    } catch (e) { }
    return null;
  }
  function save() {
    try {
      if (state) localStorage.setItem(STORE, JSON.stringify(state));
      else localStorage.removeItem(STORE);
    } catch (e) { }
  }
  function today() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function nowStamp() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* ---------- numbers ---------- */
  var AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
  function toNum(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v).replace(/[٠-٩]/g, function (c) { return String(AR.indexOf(c)); })
      .replace(/[۰-۹]/g, function (c) { return String(FA.indexOf(c)); })
      .replace(/[,\u066C\u060C\s]/g, '')
      .replace(/[^\d.\-]/g, '');
    if (!s.length) return null;
    var n = parseFloat(s);
    return isFinite(n) ? n : null;
  }
  var nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function fmt(n) { return nf.format(Number(n) || 0); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var norm = function (s) {
    return String(s || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و').replace(/گ/g, 'ك')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  };

  /* ---------- parse the uploaded workbook ---------- */
  /* رقم صارم: لو الخلية نص فيه حروف أو أكتر من رقم، مش رقم — عشان ما نقراش أرقام من الوصف */
  function strictNum(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v).replace(/[\u0660-\u0669]/g, function (c) { return String('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(c)); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String('\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9'.indexOf(c)); })
      .replace(/[,\u066C\u060C\s]/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    var n = parseFloat(s);
    return isFinite(n) ? n : null;
  }

  var CODE_HEAD = /^(item\s*(number|no|code)|code|sku|كود|رقم الصنف|رقم)/;
  var NAME_HEAD = /(description|item name|وصف|بيان|اسم)/;

  function parseAoa(aoa) {
    var hIdx = -1, cols = {};
    for (var i = 0; i < Math.min(aoa.length, 15); i++) {
      var row = aoa[i] || [];
      var found = {};
      row.forEach(function (cell, j) {
        var h = norm(cell);
        if (!h) return;
        if (found.code === undefined && (CODE_HEAD.test(h) || h.indexOf('كود') !== -1)) found.code = j;
        else if (found.name === undefined && NAME_HEAD.test(h)) found.name = j;
        else if (found.after === undefined && (h.indexOf('بعد') !== -1 || h === 'after')) found.after = j;
        else if (found.expected === undefined && (h.indexOf('متوقع') !== -1 || h === 'expected')) found.expected = j;
        else if (found.total === undefined && (h.indexOf('اجمال') !== -1 || h === 'total' || h === 'grand total')) found.total = j;
      });
      if (found.code !== undefined) {
        hIdx = i;
        /* آخر عمود فيه عنوان في صف العناوين = عمود «الإجمالي» لو العنوان مش واضح */
        var lastCol = -1;
        row.forEach(function (cell, j) { if (cell !== null && cell !== undefined && String(cell).trim() !== '') lastCol = j; });
        if (found.total === undefined) found.total = lastCol;
        cols = found;
        break;
      }
    }
    /* لو العناوين مش مفهومة: منخمّنش أعمدة بالأرقام — بنرجع فاضي والواجهة تقول للمستخدم */
    if (hIdx === -1) return { rows: [], header: {}, hasHeader: false, skipped: 0, dups: 0, headerRow: -1 };

    var rows = [], seen = {}, skipped = 0, dups = 0;
    var TOTAL_WORDS = /(اجمال|إجمال|مجموع|total|sum)/;
    for (var r = hIdx + 1; r < aoa.length; r++) {
      var line = aoa[r] || [];
      var codeRaw = line[cols.code];
      var code = (codeRaw === null || codeRaw === undefined) ? '' : String(codeRaw).replace(/\s+/g, '').trim();
      var nameRaw = cols.name !== undefined ? line[cols.name] : '';
      var name = (nameRaw === null || nameRaw === undefined) ? '' : String(nameRaw).trim();
      var after = cols.after !== undefined ? strictNum(line[cols.after]) : null;
      var expected = cols.expected !== undefined ? strictNum(line[cols.expected]) : null;
      var total = cols.total !== undefined ? strictNum(line[cols.total]) : null;
      /* صف الإجمالي اللي في آخر الشيت مش صنف — بيتشال */
      var looksTotal = TOTAL_WORDS.test(norm(code)) || TOTAL_WORDS.test(norm(name));
      if (!code || looksTotal) {
        if (code || name || total !== null) skipped++;
        continue;
      }
      if (after === null && expected === null && total === null) continue;
      after = after || 0; expected = expected || 0;
      var computed = false;
      if (total === null) { total = after + expected; computed = true; }
      if (seen[code]) {
        /* نفس الكود في أكتر من صف: بناخد صف واحد بس — مش بنجمع (الجمع هو اللي بيطلّع أرقام غريبة) */
        dups++;
        var prevRec = seen[code];
        prevRec.after = after; prevRec.expected = expected; prevRec.total = total;
        prevRec.bal = total; prevRec.computed = computed;
        if (name) prevRec.name = name;
        prevRec.dupRows = (prevRec.dupRows || 1) + 1;
        continue;
      }
      /* رصيد الصنف = «الإجمالي» بتاعه هو، من نفس الصف */
      var rec = { code: code, name: name, after: after, expected: expected, total: total, bal: total, computed: computed };
      seen[code] = rec; rows.push(rec);
    }
    return { rows: rows, header: cols, hasHeader: hIdx >= 0, skipped: skipped, dups: dups, headerRow: hIdx };
  }

  function handleFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
        var parsed = parseAoa(aoa);
        if (!parsed.rows.length) {
          toast(parsed.hasHeader
            ? 'في الملف عناوين أعمدة بس مفيش صفوف فيها كود وأرقام'
            : 'مش عرفت أقرا عناوين الأعمدة — لازم صف فيه «Item Number / كود» و«الرصيد بعد التحميل» و«الاجمالي»');
          return;
        }
        state = { fileName: file.name, importedAt: nowStamp(), sheet: wb.SheetNames[0], rows: parsed.rows, cols: parsed.header, headerRow: parsed.headerRow, dups: parsed.dups };
        save(); render();
        var computed = parsed.rows.filter(function (x) { return x.computed; }).length;
        toast('اتقرأ ' + parsed.rows.length + ' صنف من «' + file.name + '»' + (parsed.skipped ? ' — اتشال ' + parsed.skipped + ' صف إجمالي' : '') + (computed ? ' — ' + computed + ' صف الإجمالي اتحسب تلقائي' : ''));
      } catch (err) {
        toast('مش عرفت أقرا الملف: ' + (err && err.message ? err.message : 'خطأ'));
      }
    };
    reader.readAsArrayBuffer(file);
  }

  /* ---------- render ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var toastTimer = null, toastAction = null;
  function toast(msg, actionLabel, action) {
    var el = $('toast');
    el.innerHTML = '<span>' + esc(msg) + '</span>' + (actionLabel ? '<button id="toastAct">' + esc(actionLabel) + '</button>' : '');
    el.classList.remove('hidden');
    if (actionLabel) { $('toastAct').onclick = function () { action(); el.classList.add('hidden'); }; }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, actionLabel ? 7000 : 2600);
  }

  function visibleRows() {
    var q = String(search || '').trim();
    if (!q) return state.rows;
    if (window.UacSearch) {
      return state.rows.filter(function (r) {
        return UacSearch.matches(q, r.name || NAME_BY_CODE[r.code] || '', r.code);
      });
    }
    var n = norm(q);
    return state.rows.filter(function (r) {
      return norm(r.code).indexOf(n) !== -1 || norm(NAME_BY_CODE[r.code] || '').indexOf(n) !== -1;
    });
  }

  function render() {
    if (!state || !state.rows || !state.rows.length) {
      $('emptyView').classList.remove('hidden');
      $('tableView').classList.add('hidden');
      $('loadSavedBtn').style.display = 'none';
      $('fileInfo').textContent = 'ملف الأرصدة اللي الطلبيات بتشتغل عليه';
      return;
    }
    $('emptyView').classList.add('hidden');
    $('tableView').classList.remove('hidden');
    $('fileInfo').textContent = 'ملف: ' + state.fileName + ' · آخر تحديث ' + (state.importedAt || '');
    if ($('readInfo')) {
      var c = state.cols || {};
      var mapTxt = 'الأعمدة المقروءة: الكود ' + (c.code != null ? (c.code + 1) : '—') +
        ' · الوصف ' + (c.name != null ? (c.name + 1) : '—') +
        ' · بعد التحميل ' + (c.after != null ? (c.after + 1) : '—') +
        ' · متوقع ' + (c.expected != null ? (c.expected + 1) : '—') +
        ' · الإجمالي ' + (c.total != null ? (c.total + 1) : '—') +
        ' · صف العناوين ' + ((state.headerRow || 0) + 1);
      if (state.dups) mapTxt += ' · أكواد متكررة: ' + state.dups + ' (اتاخد صف واحد لكل كود) ';
      $('readInfo').textContent = mapTxt;
    }

    var rows = visibleRows();
    $('rows').innerHTML = rows.map(function (r) {
      var name = r.name || NAME_BY_CODE[r.code] || 'كود غير موجود في قائمة الأصناف';
      return '<tr data-code="' + esc(r.code) + '">' +
        '<td class="c-code"><span>' + esc(r.code) + '</span></td>' +
        '<td class="c-name">' + esc(name) + '</td>' +
        '<td class="num"><input class="num-in" data-k="after" type="text" inputmode="decimal" value="' + (r.after || '') + '" placeholder="0"></td>' +
        '<td class="num"><input class="num-in" data-k="expected" type="text" inputmode="decimal" value="' + (r.expected || '') + '" placeholder="0"></td>' +
        '<td class="num"><input class="num-in total" data-k="total" type="text" inputmode="decimal" value="' + (r.total || '') + '" placeholder="0">' +
        (r.computed ? '<div class="computed">محسوب تلقائيًا</div>' : '') + '</td>' +
        '<td class="c-act"><button class="del" title="حذف الصف">×</button></td>' +
        '</tr>';
    }).join('');

    refreshTotals();
  }

  function refreshTotals() {
    var tA = 0, tE = 0, tT = 0, computed = 0;
    state.rows.forEach(function (r) {
      tA += Number(r.after) || 0; tE += Number(r.expected) || 0; tT += Number(r.total) || 0;
      if (r.computed) computed++;
    });
    $('cCount').textContent = fmt(state.rows.length);
    $('cTotal').textContent = fmt(tT);
    $('cComputed').textContent = fmt(computed);
    $('cComputedChip').style.display = computed ? '' : 'none';
    $('fAfter').textContent = fmt(tA);
    $('fExpected').textContent = fmt(tE);
    $('fTotal').textContent = fmt(tT);
    if ($('sCount')) $('sCount').textContent = fmt(state.rows.length);
    if ($('sAfter')) $('sAfter').textContent = fmt(tA);
    if ($('sExpected')) $('sExpected').textContent = fmt(tE);
    if ($('sTotal')) $('sTotal').textContent = fmt(tT);
  }

  /* ---------- editing ---------- */
  function rowOf(code) {
    for (var i = 0; i < state.rows.length; i++) if (state.rows[i].code === code) return state.rows[i];
    return null;
  }

  $('rows').addEventListener('input', function (e) {
    var inp = e.target.closest('.num-in');
    if (!inp) return;
    var tr = inp.closest('tr');
    var rec = rowOf(tr.getAttribute('data-code'));
    if (!rec) return;
    var k = inp.getAttribute('data-k');
    var v = toNum(inp.value);
    if (v === null) v = 0;
    if (k === 'total') {
      rec.total = v; rec.bal = v; rec.computed = false;
    } else {
      rec[k] = v;
      rec.total = (Number(rec.after) || 0) + (Number(rec.expected) || 0);
      rec.bal = rec.total;
      rec.computed = true;
      var tot = tr.querySelector('[data-k="total"]');
      if (tot) tot.value = rec.total ? String(rec.total) : '';
      var mark = tr.querySelector('.computed');
      if (!mark) {
        var d = document.createElement('div');
        d.className = 'computed'; d.textContent = 'محسوب تلقائيًا';
        tr.querySelector('[data-k="total"]').parentNode.appendChild(d);
      }
    }
    save(); refreshTotals();
  });

  $('rows').addEventListener('click', function (e) {
    var b = e.target.closest('.del');
    if (!b) return;
    var tr = b.closest('tr');
    var code = tr.getAttribute('data-code');
    var idx = -1;
    for (var i = 0; i < state.rows.length; i++) if (state.rows[i].code === code) { idx = i; break; }
    if (idx < 0) return;
    lastDeleted = { row: state.rows[idx], idx: idx };
    state.rows.splice(idx, 1);
    save(); render();
    toast('اتشال الصنف ' + code, 'تراجع', function () {
      if (!lastDeleted) return;
      state.rows.splice(lastDeleted.idx, 0, lastDeleted.row);
      lastDeleted = null; save(); render();
    });
  });

  $('rowSearch').addEventListener('input', function (e) { search = e.target.value; render(); });

  $('useBtn').addEventListener('click', function () {
    save();
    toast('تم حفظ الأرصدة — سيعتمد عليها جدول الطلبيات', 'افتح الطلبيات', function () { location.href = 'matrix.html'; });
  });

  $('clearBtn').addEventListener('click', function () {
    if (!confirm('مسح جدول الأرصدة؟ جدول الطلبيات هيرجع لأرصدة ملف التوزيع.')) return;
    state = null; save(); render();
    toast('تم المسح — ستعود الطلبيات إلى أرصدة ملف التوزيع');
  });

  ['fileInput', 'fileInput2'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('change', function (e) {
      handleFile(e.target.files && e.target.files[0]);
      e.target.value = '';
    });
  });

  /* ---------- boot ---------- */
  if (state && state.rows && state.rows.length) render();
  else { state = null; render(); }
})();
