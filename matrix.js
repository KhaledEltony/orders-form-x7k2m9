(function () {
  'use strict';

  var D = window.DATA || { meta: {}, regions: [], items: [] };
  var ITEMS = D.items, REGIONS = D.regions;

  /* ---- عملاء/مناطق جديدة يضيفها المستخدم بنفسه (محفوظة على الجهاز) ---- */
  var EXTRA_KEY = 'uac_regions_extra_v1';
  function loadExtras() {
    try {
      var raw = localStorage.getItem(EXTRA_KEY);
      if (!raw) return [];
      var a = JSON.parse(raw);
      return Array.isArray(a) ? a.filter(function (x) { return x && x.name; }) : [];
    } catch (e) { return []; }
  }
  function saveExtras(a) {
    try { localStorage.setItem(EXTRA_KEY, JSON.stringify(a)); } catch (e) { }
  }
  var EXTRAS = loadExtras();
  (function () {
    var seen = {};
    REGIONS.forEach(function (r) { seen[String(r.name).trim()] = 1; });
    EXTRAS.forEach(function (x) {
      var nm = String(x.name).trim();
      if (!nm || seen[nm]) return;
      seen[nm] = 1;
      REGIONS.push({ id: 'x-' + nm, name: nm, phone: '', load: '', extra: true, addedAt: x.at || null });
    });
  })();

  /* ---- balances file (if uploaded) overrides the lab balance ---- */
  var BAL = null, BALINFO = null;
  (function () {
    try {
      var raw = localStorage.getItem('uac_balances_v1');
      if (!raw) return;
      var b = JSON.parse(raw);
      if (!b || !Array.isArray(b.rows) || !b.rows.length) return;
      BAL = {}; BALINFO = b;
      b.rows.forEach(function (r) { BAL[r.code] = Number(r.total) || 0; });
    } catch (e) { }
  })();
  if (BAL) {
    var known = {};
    ITEMS.forEach(function (i) { known[i.code] = 1; });
    Object.keys(BAL).forEach(function (code) {
      if (!known[code]) ITEMS.push({ code: code, name: 'صنف غير موجود في قائمة الأصناف', bal: BAL[code], std: 0, type: 'other' });
    });
    ITEMS.forEach(function (i) { if (Object.prototype.hasOwnProperty.call(BAL, i.code)) i.bal = BAL[i.code]; });
  }

  var BY_CODE = new Map(ITEMS.map(function (i) { return [i.code, i]; }));
  var U = window.UacStore;
  var ST = U.STATUS;
  var ROLE = window.Shell ? Shell.require('matrix', ['entry', 'admin']) : U.role();
  if (!ROLE) return;

  var state = U.get();
  var regionFilter = '', itemFilter = '', showAll = false;

  /* ---------------- state (التخزين كله في store.js) ---------------- */
  function ensureDay(dstr) {
    var d = U.day(dstr);
    state.days[dstr] = d;
    return d;
  }
  function bindDay() {
    var d = ensureDay(state.date);
    state.regions = d.regions;
    state.qty = d.qty;
    state.inv = d.inv;
    state.status = d.status;
    state.meta = d.meta;
  }
  bindDay();

  function save() {
    var d = ensureDay(state.date);
    d.regions = state.regions;
    d.qty = state.qty;
    d.inv = state.inv;
    U.save();
  }
  function invOf(r) { return (state.inv && state.inv[r]) || ''; }
  function stOf(r) { return (state.status && state.status[r]) || 'draft'; }
  function isLocked(r) { return stOf(r) !== 'draft'; }
  function setStatus(r, st) {
    var d = ensureDay(state.date);
    d.status[r] = st;
    if (!d.meta[r]) d.meta[r] = {};
    var stamp = U.nowISO();
    if (st === 'confirmed') d.meta[r].confirmedAt = stamp;
    if (st === 'draft') { d.meta[r].confirmedAt = null; }
    state.status = d.status; state.meta = d.meta;
    U.save();
  }
  function dayFilled(dstr) {
    var day = state.days[dstr];
    if (!day || !day.qty) return 0;
    var n = 0;
    Object.keys(day.qty).forEach(function (r) {
      Object.keys(day.qty[r] || {}).forEach(function (c) { if (Number(day.qty[r][c]) > 0) n++; });
    });
    return n;
  }
  function dayTotal(dstr) {
    var day = state.days[dstr], t = 0;
    if (!day || !day.qty) return 0;
    Object.keys(day.qty).forEach(function (r) {
      Object.keys(day.qty[r] || {}).forEach(function (c) { t += Number(day.qty[r][c]) || 0; });
    });
    return t;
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
    if (!list.length) { grid.innerHTML = '<div style="grid-column:1/-1;color:#6b7a90;padding:20px;text-align:center">لا توجد منطقة بهذا الاسم</div>'; }
    else {
      grid.innerHTML = list.map(function (r) {
        var on = state.regions.indexOf(r.name) !== -1;
        var n = Object.keys(state.qty[r.name] || {}).filter(function (c) { return Number(state.qty[r.name][c]) > 0; }).length;
        return '<button class="regbtn' + (on ? ' on' : '') + '" data-r="' + esc(r.name) + '">' +
          '<span class="chk">' + (on ? '✓' : '') + '</span>' +
          '<span class="nm">' + esc(r.name) + (r.extra ? '<span class="newtag">جديد</span>' : '') +
          (r.phone ? '<span class="mt">☎ ' + esc(r.phone) + '</span>' : '') +
          '</span>' +
          (n ? '<span class="n">' + n + '</span>' : '') +
          '</button>';
      }).join('');
    }
    var c = state.regions.length;
    $('pickCount').textContent = c ? (c + ' منطقة مختارة') : 'لا توجد مناطق مختارة';
    $('pickInfo').textContent = c ? (c + ' منطقة مختارة') : 'لا توجد مناطق مختارة';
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

  /* ---- إضافة عميل/منطقة جديدة ---- */
  function addRegion() {
    var inp = $('newRegionName');
    if (!inp) return;
    var name = String(inp.value || '').replace(/\s+/g, ' ').trim();
    if (!name) { toast('اكتب اسم العميل أو المنطقة أولًا'); inp.focus(); return; }
    var key = norm(name);
    var dup = REGIONS.filter(function (r) { return norm(r.name) === key; })[0];
    if (dup) {
      toast('هذا الاسم موجود بالفعل في القائمة');
      if (state.regions.indexOf(dup.name) === -1) { state.regions.push(dup.name); save(); renderPick(); }
      inp.value = '';
      return;
    }
    var rec = { name: name, at: new Date().toISOString() };
    EXTRAS.push(rec); saveExtras(EXTRAS);
    REGIONS.push({ id: 'x-' + name, name: name, phone: '', load: '', extra: true, addedAt: rec.at });
    if (state.regions.indexOf(name) === -1) state.regions.push(name);
    save();
    inp.value = '';
    regionFilter = '';
    var rs = $('regionSearch'); if (rs) rs.value = '';
    renderPick();
    toast('تمت إضافة العميل / المنطقة الجديدة واختيارها');
  }
  var addBtn = $('addRegionBtn');
  if (addBtn) addBtn.addEventListener('click', addRegion);
  var newInp = $('newRegionName');
  if (newInp) newInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addRegion(); } });
  $('clearPick').addEventListener('click', function () {
    if (!state.regions.length) return;
    if (!confirm('مسح اختيار المناطق؟ الكميات المكتوبة ستبقى محفوظة.')) return;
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

    var head = '<thead><tr><th class="itemcol">الصنف</th><th class="rtotcol">الإجمالي</th>' + regions.map(function (r) {
      var inv = invOf(r);
      var stc = ST[stOf(r)] || ST.draft;
      return '<th data-r="' + esc(r) + '">' + esc(r) +
        '<span class="hchip ' + stc.color + '">' + stc.label + '</span>' +
        '<span class="cn" data-rcount="' + esc(r) + '">' + regionFilled(r) + ' صنف</span>' +
        '<button class="invbtn' + (inv ? ' has' : '') + '" data-inv="' + esc(r) + '" title="' + (inv ? 'فاتورة SAP محفوظة' : 'أضف رابط فاتورة SAP') + '">' +
        '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg>' +
        (inv ? 'فاتورة' : 'فاتورة') + '</button></th>';
    }).join('') + '</tr></thead>';

    var body = '<tbody>' + rows.map(function (it) {
      var cells = regions.map(function (r) {
        var v = Number((state.qty[r] || {})[it.code]) || 0;
        var lk = isLocked(r);
        return '<td class="cell' + (v > 0 ? ' on' : '') + (lk ? ' locked' : '') + '"><input class="qin" type="text" inputmode="decimal" autocomplete="off"' +
          ' data-r="' + esc(r) + '" data-c="' + esc(it.code) + '" value="' + (v > 0 ? v : '') + '" placeholder="—"' +
          (lk ? ' readonly tabindex="-1"' : '') + '></td>';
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
    renderConfirmBar();
  }

  /* ---------------- تأكيد الطلبيات ---------------- */
  var PILL = { draft: '', confirmed: 'done', loading: 'load', shipped: 'ship', notarrived: 'na' };
  function renderConfirmBar() {
    var bar = $('confirmBar');
    if (!bar) return;
    var regions = state.regions;
    if (!regions.length) { bar.innerHTML = ''; return; }
    var conf = 0;
    regions.forEach(function (r) { if (stOf(r) !== 'draft') conf++; });
    var html = '<span class="ttl">تأكيد الطلبيات ' + conf + ' / ' + regions.length + '</span>';
    html += regions.map(function (r) {
      var st = stOf(r), stc = ST[st] || ST.draft, n = regionFilled(r);
      var act = '';
      if (st === 'draft') {
        act = '<button type="button" data-cf="' + esc(r) + '">تأكيد</button>';
      } else {
        if (st === 'confirmed') act = '<button type="button" class="gh" data-uc="' + esc(r) + '">تراجع</button>';
        act += '<button type="button" class="gh" data-tk="' + esc(r) + '">طلب تعديل</button>';
      }
      var openTk = U.tickets({ status: 'open' }).filter(function (t) {
        return t.day === state.date && t.region === r;
      }).length;
      return '<span class="rpill ' + PILL[st] + '">' +
        '<span class="nm">' + esc(r) + '</span>' +
        '<span class="q">' + n + ' صنف · ' + fmt(regionTotal(r)) + '</span>' +
        '<span class="q" style="font-weight:800">' + stc.label + '</span>' +
        (openTk ? '<span class="tkflag">طلب</span>' : '') + act + '</span>';
    }).join('');
    html += '<span class="grow"></span>';
    if (conf < regions.length) {
      html += '<button type="button" class="btn sm" id="confirmAllBtn" style="flex:none">تأكيد كل المناطق</button>';
    }
    bar.innerHTML = html;
  }

  function confirmRegion(r) {
    if (!regionFilled(r)) { toast('لا توجد كميات في ' + r + ' — أدخل الطلب أولًا'); return; }
    setStatus(r, 'confirmed');
    renderMatrix();
    toast('تم التأكيد طلبية ' + r + ' — بقت عند الشحن');
  }
  function unconfirmRegion(r) {
    var st = stOf(r);
    if (st === 'loading' || st === 'shipped') { toast('الطلبية ' + (ST[st] || ST.draft).long + ' — لا يمكن إرجاعها إلى مسودة'); return; }
    setStatus(r, 'draft');
    renderMatrix();
    toast('أُرجعت إلى مسودة: ' + r);
  }
  function confirmAll() {
    var n = 0, skipped = 0;
    state.regions.forEach(function (r) {
      if (stOf(r) !== 'draft') return;
      if (regionFilled(r)) { setStatus(r, 'confirmed'); n++; } else skipped++;
    });
    renderMatrix();
    toast(n ? ('تم تأكيد ' + n + ' منطقة' + (skipped ? (' · ' + skipped + ' من دون كميات') : '')) : 'لا توجد مناطق بها كميات للتأكيد');
  }

  var cbar = $('confirmBar');
  if (cbar) {
    cbar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cf]');
      if (b) { confirmRegion(b.getAttribute('data-cf')); return; }
      var u = e.target.closest('[data-uc]');
      if (u) { unconfirmRegion(u.getAttribute('data-uc')); return; }
      var k = e.target.closest('[data-tk]');
      if (k) { openTicket(k.getAttribute('data-tk')); return; }
      if (e.target.closest('#confirmAllBtn')) confirmAll();
    });
  }

  /* ---------------- طلب تعديل بعد التأكيد ---------------- */
  var tkRegion = null;
  function openTicket(r) {
    tkRegion = r;
    $('tkRegion').textContent = r;
    $('tkKind').value = 'qty';
    $('tkNote').value = '';
    var list = regionItems(r);
    $('tkRows').innerHTML = list.map(function (x) {
      return '<div class="tkrow" data-code="' + esc(x.it.code) + '" data-cur="' + x.fart + '">' +
        '<div class="cd">' + esc(x.it.code) + '</div>' +
        '<div style="color:#3b4a63">' + esc(x.it.name) + '</div>' +
        '<div class="cur">' + fmt(x.fart) + '</div>' +
        '<input type="text" inputmode="decimal" value="' + x.fart + '">' +
        '</div>';
    }).join('');
    $('ticketModal').classList.remove('hidden');
  }
  function sendTicket() {
    if (!tkRegion) return;
    var changes = [];
    Array.prototype.forEach.call($('tkRows').querySelectorAll('.tkrow'), function (row) {
      var code = row.getAttribute('data-code'), cur = Number(row.getAttribute('data-cur')) || 0;
      var v = parseFloat(String(row.querySelector('input').value).replace(/[^\d.]/g, ''));
      var n = isFinite(v) ? v : 0;
      if (Math.round(n * 100) !== Math.round(cur * 100)) changes.push({ code: code, from: cur, to: n });
    });
    var note = $('tkNote').value.trim();
    if (!changes.length && !note) { toast('اكتب المطلوب أو غيّر كمية الأول'); return; }
    U.addTicket({ day: state.date, region: tkRegion, kind: $('tkKind').value, note: note, changes: changes });
    $('ticketModal').classList.add('hidden');
    renderMatrix();
    toast('أُرسل طلب تعديل لـ ' + tkRegion + ' — بانتظار موافقة المدير');
    tkRegion = null;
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
    $('mStat').innerHTML = '<b>' + state.regions.length + '</b> منطقة · <b>' + filled + '</b> صنف مُدخل · الإجمالي <b>' + fmt(grandTotal()) + '</b> فرط';
  }
  function refreshTotals() {
    if (typeof renderConfirmBar === 'function') { try { renderConfirmBar(); } catch (e) { } }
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
    refreshExportBtns();
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  /* ---------------- cell editing ---------------- */
  var table = $('matrix');
  table.addEventListener('input', function (e) {
    var inp = e.target.closest('.qin');
    if (!inp) return;
    if (inp.hasAttribute('readonly')) {
      var rr = inp.getAttribute('data-r');
      toast('الطلبية ' + rr + ' ' + (ST[stOf(rr)] || ST.draft).long + ' — لا يوجد تعديل مباشر');
      return;
    }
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

  /* ---------------- shipping fields ---------------- */
  var REMAP = { FG60011: 'FG60003', FG60010: 'FG60001', FG60009: 'FG60004' };

  function skidOf(fart, std) { return std ? (Number(fart) || 0) / std : 0; }
  function skidTxt(s) {
    if (!s) return '0';
    return Math.abs(s - Math.round(s)) < 0.005 ? String(Math.round(s)) : s.toFixed(2);
  }
  function pl(n, one, few) { n = Number(n) || 0; return n === 1 ? one : (n >= 2 && n <= 10 ? few : one); }
  function nowStamp() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    var h = d.getHours(), ap = h >= 12 ? 'م' : 'ص';
    h = h % 12; if (h === 0) h = 12;
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' — ' + p(h) + ':' + p(d.getMinutes()) + ' ' + ap;
  }
  function regionItems(name) {
    var o = state.qty[name] || {};
    return ITEMS.filter(function (it) { return Number(o[it.code]) > 0; })
      .map(function (it) { return { it: it, fart: Number(o[it.code]) }; })
      .sort(function (a, b) { return a.it.code < b.it.code ? -1 : (a.it.code > b.it.code ? 1 : 0); });
  }
  function regionStats(name) {
    var list = regionItems(name), fart = 0, skid = 0, nb = 0, np = 0;
    list.forEach(function (x) {
      fart += x.fart; skid += skidOf(x.fart, x.it.std);
      if (x.it.type === 'bakery') nb++; else np++;
    });
    return { list: list, fart: fart, skid: skid, nb: nb, np: np, count: list.length };
  }
  function exportNames() {
    return state.regions.filter(function (r) { return regionItems(r).length > 0; });
  }
  function refreshExportBtns() {
    var on = exportNames().length > 0;
    var a = $('pdfBtn'), b = $('xlsBtn');
    if (a) a.disabled = !on;
    if (b) b.disabled = !on;
  }

  function sheetHTML(name) {
    var st = regionStats(name);
    var r = REGIONS.filter(function (x) { return x.name === name; })[0] || {};
    var ship = state.ship || {};
    var mix;
    if (st.nb && st.np) mix = 'يوجد في هذه الشحنة بيكري وباستا';
    else if (st.nb) mix = 'يوجد في هذه الشحنة بيكري فقط';
    else mix = 'يوجد في هذه الشحنة باستا فقط';
    var counts = 'أصناف البيكري: ' + st.nb + ' · أصناف الباستا: ' + st.np + ' · الإجمالي: ' + st.count + ' ' + pl(st.count, 'صنف', 'أصناف');
    var rows = st.list.map(function (x, i) {
      var code = x.it.code;
      var remapped = REMAP[code];
      return '<tr><td>' + (i + 1) + '</td>' +
        '<td class="code' + (remapped ? ' remap' : '') + '">' + esc(code) + '</td>' +
        '<td class="nm">' + esc(x.it.name) + '</td>' +
        '<td>' + fmt(x.fart) + '</td>' +
        '<td>' + skidTxt(skidOf(x.fart, x.it.std)) + '</td>' +
        '<td></td></tr>';
    }).join('');
    var val = function (v) { return v ? esc(v) : '&nbsp;'; };
    var side = (r.phone || r.load)
      ? '<div class="p-side">' + (r.phone ? '☎ ' + esc(r.phone) : '') + (r.phone && r.load ? '<br>' : '') + (r.load ? esc(r.load) : '') + '</div>'
      : '';
    return '<div class="paper">' +
      '<div class="p-head"><div>' + esc(D.meta.source || 'توزيع منتجات اليوم') + '</div>' +
      '<div>طُبع: ' + nowStamp() + '</div></div>' +
      '<div class="p-co">' + esc(D.meta.company) + '</div>' +
      '<div class="p-sub">إدارة المخازن — ورقة طلبية منطقة</div>' +
      side +
      '<div class="p-region">' + esc(name) + '</div>' +
      '<div class="p-mix">' + mix + '</div>' +
      '<div class="p-counts">' + counts + '</div>' +
      '<div class="p-ship">' +
      '<div><span class="k">تاريخ الشحن</span><span class="v">&nbsp;</span></div>' +
      '<div><span class="k">وقت الشحن</span><span class="v">&nbsp;</span></div>' +
      '<div><span class="k">اسم مسؤول الشحن</span><span class="v">&nbsp;</span></div>' +
      '<div><span class="k">اسم السائق</span><span class="v">&nbsp;</span></div>' +
      '<div><span class="k">رقم السيارة</span><span class="v">&nbsp;</span></div>' +
      '<div><span class="k">رقم البوابة</span><span class="v">&nbsp;</span></div>' +
      '</div>' +
      '<div class="p-skidrow"><span class="k">نوع الاسكيب:</span> بلاستك ( ) &nbsp;—&nbsp; خشب ( )</div>' +
      '<table class="p-table"><thead><tr>' +
      '<th style="width:7%">ت</th><th style="width:16%">كود الصنف</th><th>وصف الصنف</th>' +
      '<th style="width:15%">طلب العميل (فرط)</th><th style="width:13%">بالسكيب</th>' +
      '<th style="width:15%">الكمية المشحونة</th>' +
      '</tr></thead><tbody>' + rows +
      '<tr><td colspan="3" style="text-align:right;font-weight:700;background:#f6f8fb">الإجمالي</td>' +
      '<td style="font-weight:700;background:#f6f8fb">' + fmt(st.fart) + '</td>' +
      '<td style="font-weight:700;background:#f6f8fb">' + skidTxt(st.skid) + '</td>' +
      '<td style="background:#f6f8fb"></td></tr>' +
      '</tbody></table>' +
      '<div class="p-foot">أقر أنا السائق الموقع أدناه باستلام البضاعة الموضحة أعلاه بحالة جيدة، ولا تتحمل الشركة أي مسؤولية عن أي تلف يحدث أثناء النقل.' +
      '<div style="margin-top:8px">توقيع المستلم: ............................................</div></div>' +
      '</div>';
  }

  function buildPrint() {
    var names = exportNames();
    $('printRoot').innerHTML = names.map(sheetHTML).join('');
    return names.length;
  }
  window.buildPrintPages = buildPrint;

  function doPrint() {
    if (!buildPrint()) { toast('اكتب كميات الأول'); return; }
    window.print();
  }

  /* ---------------- excel ---------------- */
  function safeName(s, used) {
    var n = String(s).replace(/[\\\/\?\*\[\]:]/g, ' ').trim().slice(0, 28) || 'منطقة';
    var base = n, i = 2;
    while (used[n]) { n = (base.slice(0, 25) + ' ' + i).trim(); i++; }
    used[n] = 1;
    return n;
  }
  function exportExcel() {
    if (typeof XLSX === 'undefined') { toast('مكتبة الإكسل مش محمّلة'); return; }
    var names = exportNames();
    if (!names.length) { toast('اكتب كميات الأول'); return; }
    var ship = state.ship || {};
    var wb = XLSX.utils.book_new();
    var used = {};
    names.forEach(function (n) {
      var st = regionStats(n);
      var aoa = [
        [D.meta.company],
        ['المنطقة', n],
        ['تاريخ الشحن', '', 'وقت الشحن', ''],
        ['مسؤول الشحن', '', 'السائق', '', 'رقم السيارة', '', 'رقم البوابة', ''],
        ['فاتورة SAP', invOf(n) || ''],
        [],
        ['ت', 'كود الصنف', 'وصف الصنف', 'طلب العميل (فرط)', 'بالسكيب', 'الكمية المشحونة']
      ];
      st.list.forEach(function (x, i) {
        aoa.push([i + 1, x.it.code, x.it.name, x.fart, Number(skidOf(x.fart, x.it.std).toFixed(2)), '']);
      });
      aoa.push([]);
      aoa.push(['', '', 'الإجمالي', st.fart, Number(st.skid.toFixed(2)), '']);
      var ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 54 }, { wch: 17 }, { wch: 11 }, { wch: 17 }];
      XLSX.utils.book_append_sheet(wb, ws, safeName(n, used));
    });
    XLSX.writeFile(wb, 'طلبيات المناطق ' + state.date + '.xlsx');
  }

  /* ---------------- ship field wiring ---------------- */
  function bindShipFields() {
    if (!state.ship) state.ship = { officer: '', driver: '', car: '', time: '' };
    [['fOfficer', 'officer'], ['fDriver', 'driver'], ['fCar', 'car'], ['fTime', 'time']].forEach(function (pair) {
      var el = $(pair[0]);
      if (!el) return;
      el.value = state.ship[pair[1]] || '';
      el.addEventListener('input', function () {
        state.ship[pair[1]] = el.value.trim();
        save();
      });
    });
  }

  /* ---------------- SAP invoice link ---------------- */
  var invRegionName = null;
  function openInv(region) {
    invRegionName = region;
    $('invRegion').textContent = region;
    var cur = invOf(region);
    $('invInput').value = cur;
    $('invOpen').disabled = !cur;
    $('invClear').disabled = !cur;
    $('invModal').classList.remove('hidden');
    setTimeout(function () { $('invInput').focus(); }, 50);
  }
  function normUrl(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    return s;
  }
  function closeInv() { $('invModal').classList.add('hidden'); }

  $('invSave').addEventListener('click', function () {
    if (!invRegionName) return;
    var url = normUrl($('invInput').value);
    if (url) state.inv[invRegionName] = url; else delete state.inv[invRegionName];
    save(); closeInv(); renderMatrix();
    toast(url ? 'تم حفظ رابط فاتورة ' + invRegionName : 'تم مسح رابط فاتورة ' + invRegionName);
  });
  $('invOpen').addEventListener('click', function () {
    var url = normUrl($('invInput').value);
    if (url) window.open(url, '_blank', 'noopener');
  });
  $('invClear').addEventListener('click', function () {
    if (!invRegionName) return;
    delete state.inv[invRegionName];
    save(); closeInv(); renderMatrix();
    toast('تم مسح رابط فاتورة ' + invRegionName);
  });
  $('invInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('invSave').click(); });
  $('tkSend').addEventListener('click', sendTicket);

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-inv]');
    if (!b) return;
    openInv(b.getAttribute('data-inv'));
  });

  /* ---------------- archive (days) ---------------- */
  function openDays() {
    var keys = Object.keys(state.days).filter(function (d) { return dayFilled(d) > 0; });
    keys.sort(function (a, b) { return a < b ? 1 : (a > b ? -1 : 0); });
    var box = $('daysList');
    if (!keys.length) {
      box.innerHTML = '<div class="modal-empty">لا توجد أيام محفوظة بعد.<br>أي كميات تكتبها تُحفظ بتاريخ الطلبية أعلاه.</div>';
    } else {
      box.innerHTML = keys.map(function (d) {
        var day = state.days[d];
        var regions = (day.regions || []).length;
        var isCur = d === state.date;
        return '<div class="dayrow' + (isCur ? ' on' : '') + '">' +
          '<div class="d">' + ddmm(d) + '</div>' +
          '<div class="m"><b>' + regions + '</b> منطقة · <b>' + dayFilled(d) + '</b> صنف مُدخل · <b>' + fmt(dayTotal(d)) + '</b> فرط</div>' +
          (isCur ? '<span class="cur">اليوم الحالي</span>' : '<button class="open" data-open="' + esc(d) + '">فتح</button>') +
          '</div>';
      }).join('');
    }
    $('daysModal').classList.remove('hidden');
    box.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = b.getAttribute('data-open');
        state.date = d; bindDay(); save();
        $('orderDate').value = d;
        $('daysModal').classList.add('hidden');
        renderPick();
        if (!state.regions.length) showPick();
        else if (!$('matrixView').classList.contains('hidden')) renderMatrix();
        toast('فتحت يوم ' + ddmm(d));
      });
    });
  }

  /* ---------------- boot ---------------- */
  function boot() {
    $('fileDate').textContent = 'بيانات ملف ' + ddmm(D.meta.date) + ' — نسخة تجريبية';
    if (BALINFO) {
      var bs = $('balSrc');
      bs.textContent = 'الرصيد من: ' + (BALINFO.fileName || 'ملف الأرصدة') + ' · تعديل';
      bs.classList.remove('hidden');
    }
    $('orderDate').value = state.date;
    $('orderDate').addEventListener('change', function (e) {
      var v = e.target.value || today();
      if (v === state.date) return;
      state.date = v; bindDay(); save();
      $('orderDate').value = v;
      regionFilter = ''; itemFilter = '';
      renderPick();
      if (!state.regions.length) showPick();
      else if (!$('matrixView').classList.contains('hidden')) renderMatrix();
      toast('تم الانتقال إلى يوم ' + ddmm(v) + (dayFilled(v) ? '' : ' — يوم جديد فارغ'));
    });
    $('daysBtn').addEventListener('click', openDays);
    document.addEventListener('click', function (e) {
      var c = e.target.closest('[data-close]');
      if (c) $(c.getAttribute('data-close')).classList.add('hidden');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        ['daysModal', 'invModal', 'ticketModal'].forEach(function (id) { if (!$(id).classList.contains('hidden')) $(id).classList.add('hidden'); });
      }
    });
    $('pdfBtn').addEventListener('click', doPrint);
    $('xlsBtn').addEventListener('click', exportExcel);
    refreshExportBtns();
    if (state.regions.length) showMatrix();
    else { renderPick(); }
  }
  boot();
})();
