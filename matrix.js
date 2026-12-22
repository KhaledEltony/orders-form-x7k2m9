(function () {
  'use strict';

  var D = window.DATA || { meta: {}, regions: [], items: [] };
  var ITEMS = D.items, REGIONS = D.regions;
  var BY_CODE = new Map(ITEMS.map(function (i) { return [i.code, i]; }));
  var STORE = 'uac_grid_v1';

  var state = load();
  var regionFilter = '', itemFilter = '', showAll = false;

  /* ---------------- state ---------------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === 'object' && Array.isArray(s.regions)) {
          if (!s.qty) s.qty = {};
          if (!s.date) s.date = (D.meta && D.meta.date) || today();
          return s;
        }
      }
    } catch (e) { }
    return { date: (D.meta && D.meta.date) || today(), regions: [], qty: {} };
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { }
  }
  function today() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function regionQty(name) {
    if (!state.qty[name]) state.qty[name] = {};
    return state.qty[name];
  }

  /* ---------------- helpers ---------------- */
  var nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function fmt(n) { return nf.format(Number(n) || 0); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ddmm(dstr) {
    if (!dstr) return '';
    var p = String(dstr).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : dstr;
  }
  var norm = function (s) {
    return String(s || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و').replace(/گ/g, 'ك')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  };
  var ITEM_TOKENS = ITEMS.map(function (it) {
    return { it: it, code: norm(it.code).replace(/\s/g, ''), toks: norm(it.name).split(' ').filter(Boolean) };
  });
  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    var prev = new Array(n + 1), cur = new Array(n + 1), i, j, t, cost;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }
  function wordMatch(qw, tw) {
    if (tw.indexOf(qw) !== -1) return true;
    if (tw.length >= 3 && qw.indexOf(tw) !== -1) return true;
    var d = lev(qw, tw);
    if (qw.length >= 7 && d <= 2) return true;
    if (qw.length >= 4 && d <= 1) return true;
    return false;
  }
  function searchItems(q) {
    var words = norm(q).split(' ').filter(function (w) { return w.length; });
    if (!words.length) return ITEMS.slice();
    var qcode = words.join(''), out = [];
    ITEM_TOKENS.forEach(function (rec) {
      var ok = true;
      for (var k = 0; k < words.length; k++) {
        var w = words[k];
        if (rec.code.indexOf(w) !== -1) continue;
        if (!rec.toks.some(function (t) { return wordMatch(w, t); })) { ok = false; break; }
      }
      if (ok) out.push(rec.it);
      else if (qcode.length >= 4 && rec.code.indexOf(qcode) !== -1) out.push(rec.it);
    });
    return out;
  }
  function hasAnyQty(code) {
    return state.regions.some(function (r) { return Number((state.qty[r] || {})[code]) > 0; });
  }
  function visibleItems() {
    var list = searchItems(itemFilter);
    if (!showAll) {
      list = list.filter(function (it) { return (Number(it.bal) || 0) > 0 || hasAnyQty(it.code); });
    }
    return list;
  }

  /* ---------------- dom ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2200);
  }

  /* ---------------- pick screen ---------------- */
  function renderPick() {
    var q = norm(regionFilter);
    var list = REGIONS.filter(function (r) { return !q || norm(r.name).indexOf(q) !== -1; });
    var grid = $('regionGrid');
    if (!list.length) { grid.innerHTML = '<div style="grid-column:1/-1;color:#6b7a90;padding:20px;text-align:center">مفيش منطقة بالاسم ده</div>'; }
    else {
      grid.innerHTML = list.map(function (r) {
        var on = state.regions.indexOf(r.name) !== -1;
        var n = Object.keys(state.qty[r.name] || {}).filter(function (c) { return Number(state.qty[r.name][c]) > 0; }).length;
        return '<button class="regbtn' + (on ? ' on' : '') + '" data-r="' + esc(r.name) + '">' +
          '<span class="chk">' + (on ? '✓' : '') + '</span>' +
          '<span class="nm">' + esc(r.name) +
          (r.phone ? '<span class="mt">☎ ' + esc(r.phone) + '</span>' : '') +
          '</span>' +
          (n ? '<span class="n">' + n + '</span>' : '') +
          '</button>';
      }).join('');
    }
    var c = state.regions.length;
    $('pickCount').textContent = c ? (c + ' منطقة مختارة') : 'مفيش مناطق مختارة';
    $('pickInfo').textContent = c ? (c + ' منطقة مختارة') : '0 منطقة مختارة';
    $('startBtn').disabled = !c;
    $('startBtn').textContent = c ? 'ابدأ الإدخال (' + c + ')' : 'ابدأ الإدخال';
  }

  $('regionGrid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-r]');
    if (!b) return;
    var name = b.getAttribute('data-r');
    var i = state.regions.indexOf(name);
    if (i === -1) state.regions.push(name); else state.regions.splice(i, 1);
    save(); renderPick();
  });
  $('regionSearch').addEventListener('input', function (e) { regionFilter = e.target.value; renderPick(); });
  $('clearPick').addEventListener('click', function () {
    if (!state.regions.length) return;
    if (!confirm('مسح اختيار المناطق؟ الكميات المكتوبة هتفضل محفوظة.')) return;
    state.regions = []; save(); renderPick();
  });
  $('startBtn').addEventListener('click', function () {
    if (!state.regions.length) return;
    showMatrix();
  });

  /* ---------------- matrix ---------------- */
  function showMatrix() {
    $('pickView').classList.add('hidden');
    $('matrixView').classList.remove('hidden');
    renderMatrix();
    window.scrollTo(0, 0);
  }
  function showPick() {
    $('matrixView').classList.add('hidden');
    $('pickView').classList.remove('hidden');
    renderPick();
  }
  $('backBtn').addEventListener('click', showPick);
  $('itemSearch').addEventListener('input', function (e) { itemFilter = e.target.value; renderMatrix(); });
  $('showAllBtn').addEventListener('click', function () {
    showAll = !showAll;
    $('showAllBtn').classList.toggle('on', showAll);
    $('showAllBtn').textContent = showAll ? 'إظهار اللي ليه رصيد بس' : 'إظهار كل الأصناف';
    renderMatrix();
  });

  function renderMatrix() {
    var regions = state.regions;
    var rows = visibleItems();
    var table = $('matrix');

    var head = '<thead><tr><th class="itemcol">الصنف</th><th class="rtotcol">إجمالي</th>' + regions.map(function (r) {
      return '<th data-r="' + esc(r) + '">' + esc(r) + '<span class="cn" data-rcount="' + esc(r) + '">' + regionFilled(r) + ' صنف</span></th>';
    }).join('') + '</tr></thead>';

    var body = '<tbody>' + rows.map(function (it) {
      var cells = regions.map(function (r) {
        var v = Number((state.qty[r] || {})[it.code]) || 0;
        return '<td class="cell' + (v > 0 ? ' on' : '') + '"><input class="qin" type="text" inputmode="decimal" autocomplete="off"' +
          ' data-r="' + esc(r) + '" data-c="' + esc(it.code) + '" value="' + (v > 0 ? v : '') + '" placeholder="—"></td>';
      }).join('');
      var bal = Number(it.bal) || 0;
      return '<tr data-code="' + esc(it.code) + '">' +
        '<td class="itemcol"><span class="cd">' + esc(it.code) + '</span>' +
        '<div class="nm">' + esc(it.name) + '</div>' +
        '<div class="bal">' + (bal > 0 ? 'المتاح <b>' + fmt(bal) + '</b>' : 'رصيد المعمل فاضي') + '</div></td>' +
        '<td class="rtot" data-rowtot="' + esc(it.code) + '">' + fmt(rowTotal(it.code)) + '</td>' +
        cells +
        '</tr>';
    }).join('') + '</tbody>';

    var foot = '<tfoot><tr><th class="itemcol">إجمالي كل المناطق: <b data-grand="1">' + fmt(grandTotal()) + '</b> فرط</th><td class="rtotblank"></td>' + regions.map(function (r) {
      return '<td data-coltot="' + esc(r) + '">' + fmt(regionTotal(r)) + '</td>';
    }).join('') + '</tr></tfoot>';

    table.innerHTML = head + body + foot;
    fitCells();
    updateStats();
  }

  function fitCells() {
    var wrap = $('mwrap');
    var n = state.regions.length;
    if (!wrap || !n) return;
    var itemw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--itemw')) || 246;
    var avail = wrap.clientWidth - 2;
    var w = Math.floor((avail - itemw - 84) / n);
    w = Math.max(64, Math.min(100, w));
    var t = $('matrix');
    t.style.setProperty('--cellw', w + 'px');
    t.style.width = Math.max(avail, itemw + 84 + n * w + 1) + 'px';
  }
  window.addEventListener('resize', function () {
    if (!$('matrixView').classList.contains('hidden')) fitCells();
  });

  function regionQtyValues(r) { return state.qty[r] || {}; }
  function regionTotal(r) {
    var o = regionQtyValues(r), s = 0;
    Object.keys(o).forEach(function (c) { s += Number(o[c]) || 0; });
    return s;
  }
  function regionFilled(r) {
    var o = regionQtyValues(r), n = 0;
    Object.keys(o).forEach(function (c) { if (Number(o[c]) > 0) n++; });
    return n;
  }
  function rowTotal(code) {
    var s = 0;
    state.regions.forEach(function (r) { s += Number((state.qty[r] || {})[code]) || 0; });
    return s;
  }
  function grandTotal() {
    var s = 0;
    state.regions.forEach(function (r) { s += regionTotal(r); });
    return s;
  }
  function updateStats() {
    var filled = 0, seen = {};
    state.regions.forEach(function (r) {
      var o = state.qty[r] || {};
      Object.keys(o).forEach(function (c) { if (Number(o[c]) > 0) seen[c] = 1; });
    });
    filled = Object.keys(seen).length;
    $('mStat').innerHTML = '<b>' + state.regions.length + '</b> منطقة · <b>' + filled + '</b> صنف متعبّى · الإجمالي <b>' + fmt(grandTotal()) + '</b> فرط';
  }
  function refreshTotals() {
    state.regions.forEach(function (r) {
      var col = document.querySelector('[data-coltot="' + cssEsc(r) + '"]');
      if (col) col.textContent = fmt(regionTotal(r));
      var hc = document.querySelector('[data-rcount="' + cssEsc(r) + '"]');
      if (hc) hc.textContent = regionFilled(r) + ' صنف';
    });
    document.querySelectorAll('[data-rowtot]').forEach(function (td) {
      td.textContent = fmt(rowTotal(td.getAttribute('data-rowtot')));
    });
    var g = document.querySelector('[data-grand]');
    if (g) g.textContent = fmt(grandTotal());
    updateStats();
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  /* ---------------- cell editing ---------------- */
  var table = $('matrix');
  table.addEventListener('input', function (e) {
    var inp = e.target.closest('.qin');
    if (!inp) return;
    var r = inp.getAttribute('data-r'), code = inp.getAttribute('data-c');
    var raw = String(inp.value).replace(/[^\d.]/g, '');
    var v = parseFloat(raw);
    var o = regionQty(r);
    if (isFinite(v) && v > 0) { o[code] = Math.round(v * 100) / 100; inp.value = String(o[code]); }
    else { delete o[code]; }
    inp.closest('td').classList.toggle('on', isFinite(v) && v > 0);
    save(); refreshTotals();
  });

  table.addEventListener('keydown', function (e) {
    var inp = e.target.closest('.qin');
    if (!inp) return;
    var td = inp.closest('td');
    var tr = td.closest('tr');
    var rows = Array.prototype.slice.call(table.querySelectorAll('tbody tr'));
    var ri = rows.indexOf(tr);
    var cells = Array.prototype.slice.call(tr.querySelectorAll('td.cell'));
    var ci = cells.indexOf(td);
    var target = null, next;
    if (e.key === 'Enter') {
      e.preventDefault();
      next = rows[ri + 1];
      target = next ? next.querySelectorAll('td.cell')[ci].querySelector('input') : null;
      if (!target) { inp.blur(); return; }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault(); next = rows[ri + 1];
      if (next) target = next.querySelectorAll('td.cell')[ci].querySelector('input');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault(); next = rows[ri - 1];
      if (next) target = next.querySelectorAll('td.cell')[ci].querySelector('input');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (cells[ci - 1]) target = cells[ci - 1].querySelector('input');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (cells[ci + 1]) target = cells[ci + 1].querySelector('input');
    } else if (e.key === 'Escape') {
      inp.blur(); return;
    }
    if (target) { target.focus(); target.select(); }
  });

  /* ---------------- boot ---------------- */
  function boot() {
    $('fileDate').textContent = 'بيانات ملف ' + ddmm(D.meta.date) + ' — نسخة تجريبية';
    $('orderDate').value = state.date;
    $('orderDate').addEventListener('change', function (e) { state.date = e.target.value || today(); save(); });
    if (state.regions.length) showMatrix();
    else { renderPick(); }
  }
  boot();
})();
