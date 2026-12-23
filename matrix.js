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
  var regionFilter = '', itemFilter = '', showAll = false, typeFilter = 'all';
  function rBadge(name){var t=U.regionType?U.regionType(name):'';return t==='complex'?'<span class="rtyp complex">مجمع</span>':(t==='agent'?'<span class="rtyp agent">وكيل</span>':'<span class="rtyp">غير محدد</span>');}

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
    flashSaved();
  }
  var savedTimer = null;
  function flashSaved() {
    var el = $('saveChip');
    if (!el) return;
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    el.textContent = 'محفوظ ' + p(d.getHours()) + ':' + p(d.getMinutes());
    el.className = 'savechip ok';
    clearTimeout(savedTimer);
    savedTimer = setTimeout(function () { el.className = 'savechip'; el.textContent = 'حفظ تلقائي'; }, 2600);
  }
  function invOf(r) { return (state.inv && state.inv[r]) || ''; }
  function stOf(r) { return (state.status && state.status[r]) || 'draft'; }
  function isLocked(r) { return stOf(r) !== 'draft'; }
  function setStatus(r, st) {
    U.setStatus(state.date, r, st);
    var d = ensureDay(state.date);
    state.status = d.status; state.meta = d.meta;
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
    var raw = String(q || '').trim();
    /* بحث بالأرقام: يصفّي الأصناف اللي رصيدها أو المسحوب منها فيه الرقم ده */
    if (/^\d[\d,\.]*$/.test(raw)) {
      var num = String(raw).replace(/[^\d.]/g, '');
      return ITEMS.filter(function (it) {
        var bal = String(Math.round(Number(it.bal) || 0));
        var drawn = String(Math.round(rowTotal(it.code)));
        return bal.indexOf(num) !== -1 || drawn.indexOf(num) !== -1;
      });
    }
    /* طبقة البحث الموحّدة: تطبيع + قاموس واحد + مطابقة على الكلمات */
    if (window.UacSearch) {
      return ITEMS.filter(function (it) { return UacSearch.matches(q, it.name, it.code); });
    }
    return ITEMS.slice();
  }
  function hasAnyQty(code) {
    return state.regions.some(function (r) { return Number((state.qty[r] || {})[code]) > 0; });
  }
  function filtering() { return String(itemFilter || '').trim().length > 0; }
  function visibleItems() {
    var list = searchItems(itemFilter);
    /* لو بيدوّر: كل المطابق يظهر حتى لو رصيده صفر، عشان ما يقولش «مفيش» وهو موجود */
    if (!showAll && !filtering()) {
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
    var list = REGIONS.filter(function (r) {
      if (typeFilter !== 'all' && U.regionType(r.name) !== typeFilter) return false;
      return !q || norm(r.name).indexOf(q) !== -1;
    });
    /* التابات: الكل · المناطق (المجمعات) · الوكلاء */
    var all = REGIONS.length;
    var cComplex = REGIONS.filter(function (r) { return U.regionType(r.name) === 'complex'; }).length;
    var cAgent = REGIONS.filter(function (r) { return U.regionType(r.name) === 'agent'; }).length;
    if ($('regTabs')) {
      $('regTabs').innerHTML = [
        { k: 'all', l: 'الكل', n: all },
        { k: 'complex', l: 'المناطق (المجمعات)', n: cComplex },
        { k: 'agent', l: 'الوكلاء', n: cAgent }
      ].map(function (t) {
        return '<button type="button" class="rtab' + (typeFilter === t.k ? ' on' : '') + '" data-tf="' + t.k + '">' + t.l + ' <span style="opacity:.7">(' + t.n + ')</span></button>';
      }).join('');
    }
    var grid = $('regionGrid');
    if (!list.length) { grid.innerHTML = '<div style="grid-column:1/-1;color:#6b7a90;padding:20px;text-align:center">لا توجد منطقة بهذا الاسم</div>'; }
    else {
      grid.innerHTML = list.map(function (r) {
        var on = state.regions.indexOf(r.name) !== -1;
        var n = Object.keys(state.qty[r.name] || {}).filter(function (c) { return Number(state.qty[r.name][c]) > 0; }).length;
        var tp = U.regionType(r.name);
        var badge = tp === 'complex' ? '<span class="rtyp complex">مجمع</span>' : (tp === 'agent' ? '<span class="rtyp agent">وكيل</span>' : '<span class="rtyp">غير محدد</span>');
        return '<div class="regbtn' + (on ? ' on' : '') + '" data-r="' + esc(r.name) + '" role="button" tabindex="0">' +
          '<span class="chk">' + (on ? '✓' : '') + '</span>' +
          '<span class="nm">' + esc(r.name) + badge + (r.extra ? '<span class="newtag">جديد</span>' : '') +
          (r.phone ? '<span class="mt">☎ ' + esc(r.phone) + '</span>' : '') +
          '</span>' +
          (n ? '<span class="n">' + n + '</span>' : '') +
          '<button class="redit" type="button" data-edit="' + esc(r.name) + '" title="تعديل النوع">✎</button>' +
          '</div>';
      }).join('');
    }
    var c = state.regions.length;
    $('pickCount').textContent = c ? (c + ' منطقة مختارة') : 'لا توجد مناطق مختارة';
    $('pickInfo').textContent = c ? (c + ' منطقة مختارة') : 'لا توجد مناطق مختارة';
    $('startBtn').disabled = !c;
    $('startBtn').textContent = c ? 'ابدأ الإدخال (' + c + ')' : 'ابدأ الإدخال';
  }

  $('regionGrid').addEventListener('click', function (e) {
    var ed = e.target.closest('[data-edit]');
    if (ed) { e.stopPropagation(); openRegModal(ed.getAttribute('data-edit')); return; }
    var b = e.target.closest('[data-r]');
    if (!b) return;
    var name = b.getAttribute('data-r');
    U.regionSet(state.date, name, state.regions.indexOf(name) === -1);
    save(); renderPick();
  });
  $('regionSearch').addEventListener('input', function (e) { regionFilter = e.target.value; renderPick(); });
  if ($('regTabs')) $('regTabs').addEventListener('click', function (e) {
    var t = e.target.closest('[data-tf]');
    if (!t) return;
    typeFilter = t.getAttribute('data-tf');
    renderPick();
  });

  /* ---- إضافة عميل/منطقة جديدة + تعديل النوع (مجمع / وكيل) ---- */
  var regEditName = '';
  function openRegModal(name) {
    regEditName = name || '';
    $('regModalTitle').textContent = name ? ('نوع العميل: ' + name) : 'إضافة عميل / منطقة جديدة';
    $('regName').value = name || '';
    $('regName').readOnly = !!name;
    $('regTypeErr').style.display = 'none';
    var cur = name ? U.regionType(name) : '';
    Array.prototype.forEach.call(document.querySelectorAll('input[name="regType"]'), function (r) { r.checked = (r.value === cur); });
    $('regModal').classList.remove('hidden');
    if (!name) setTimeout(function () { $('regName').focus(); }, 60);
  }
  function closeRegModal() { $('regModal').classList.add('hidden'); }
  Array.prototype.forEach.call(document.querySelectorAll('[data-close="regModal"]'), function (b) {
    b.addEventListener('click', closeRegModal);
  });
  function saveRegModal() {
    var name = String($('regName').value || '').replace(/\s+/g, ' ').trim();
    var picked = (document.querySelector('input[name="regType"]:checked') || {}).value || '';
    if (!name) { toast('اكتب اسم العميل أو المنطقة أولًا'); $('regName').focus(); return; }
    if (!picked) { $('regTypeErr').style.display = 'block'; return; }
    $('regTypeErr').style.display = 'none';

    if (regEditName) {
      U.setRegionType(regEditName, picked);
      closeRegModal(); renderPick();
      toast('نوع «' + regEditName + '» بقى ' + (picked === 'complex' ? 'مجمع' : 'وكيل'));
      return;
    }
    var key = norm(name);
    var dup = REGIONS.filter(function (r) { return norm(r.name) === key; })[0];
    if (dup) {
      /* الاسم موجود قبل كده: منخمّنش نوعه — بنسأل ونحدّده دلوقتي */
      U.setRegionType(dup.name, picked);
      if (state.regions.indexOf(dup.name) === -1) U.regionSet(state.date, dup.name, true);
      save(); closeRegModal(); renderPick();
      toast('«' + dup.name + '» كان موجود — اتحدد نوعه ' + (picked === 'complex' ? 'مجمع' : 'وكيل') + ' واتختار');
      return;
    }
    var rec = { name: name, at: new Date().toISOString() };
    EXTRAS.push(rec); saveExtras(EXTRAS);
    REGIONS.push({ id: 'x-' + name, name: name, phone: '', load: '', extra: true, addedAt: rec.at });
    U.setRegionType(name, picked);
    U.regionSet(state.date, name, true);
    save();
    regionFilter = '';
    var rs = $('regionSearch'); if (rs) rs.value = '';
    closeRegModal(); renderPick();
    toast('اتضاف «' + name + '» (' + (picked === 'complex' ? 'مجمع' : 'وكيل') + ') واتختار');
  }
  if ($('regSave')) $('regSave').addEventListener('click', saveRegModal);
  if ($('regName')) $('regName').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveRegModal(); } });
  var addBtn = $('addRegionBtn');
  if (addBtn) addBtn.addEventListener('click', function () { openRegModal(''); });
  $('clearPick').addEventListener('click', function () {
    if (!state.regions.length) return;
    if (!confirm('مسح اختيار المناطق؟ الكميات المكتوبة ستبقى محفوظة.')) return;
    state.regions.slice().forEach(function (r) { U.regionSet(state.date, r, false); });
    save(); renderPick();
  });
  $('startBtn').addEventListener('click', function () {
    if (!state.regions.length) return;
    showMatrix();
  });

  /* ---------------- matrix ---------------- */
  /* ---- بلوك «إضافة مناطق/وكلاء» جوه صفحة الجدول ---- */
  var addTypeFilter = 'all', addSearch = '', addPicked = {};
  function renderAddRegs() {
    var tabs = [
      { k: 'all', l: 'الكل' },
      { k: 'complex', l: 'المناطق (المجمعات)' },
      { k: 'agent', l: 'الوكلاء' }
    ];
    if ($('regTabs2')) {
      $('regTabs2').innerHTML = tabs.map(function (t) {
        return '<button type="button" class="rtab' + (addTypeFilter === t.k ? ' on' : '') + '" data-atf="' + t.k + '">' + t.l + '</button>';
      }).join('');
    }
    var q = norm(addSearch);
    var list = REGIONS.filter(function (r) {
      if (addTypeFilter !== 'all' && U.regionType(r.name) !== addTypeFilter) return false;
      return !q || norm(r.name).indexOf(q) !== -1;
    });
    if ($('addRegList')) {
      $('addRegList').innerHTML = list.length ? list.map(function (r) {
        var done = state.regions.indexOf(r.name) !== -1;
        var tp = U.regionType(r.name);
        var badge = tp === 'complex' ? '<span class="rtyp complex">مجمع</span>' : (tp === 'agent' ? '<span class="rtyp agent">وكيل</span>' : '<span class="rtyp">غير محدد</span>');
        return '<label class="addreg-item' + (done ? ' done' : '') + (addPicked[r.name] ? ' on' : '') + '">' +
          '<input type="checkbox" data-ar="' + esc(r.name) + '"' + (done ? ' disabled checked' : (addPicked[r.name] ? ' checked' : '')) + '>' +
          '<span>' + esc(r.name) + badge + '</span>' +
          (done ? '<span style="margin-inline-start:auto;font-size:11px">مضاف ✓</span>' : '') +
          '</label>';
      }).join('') : '<div class="muted" style="padding:10px">مفيش نتايج في التاب ده</div>';
    }
    var n = Object.keys(addPicked).length;
    if ($('addRegMsg')) $('addRegMsg').textContent = n ? (n + ' محدد للإضافة') : '';
    if ($('addRegsBtn')) $('addRegsBtn').disabled = !n;
  }
  if ($('regTabs2')) $('regTabs2').addEventListener('click', function (e) {
    var t = e.target.closest('[data-atf]');
    if (!t) return;
    addTypeFilter = t.getAttribute('data-atf');
    renderAddRegs();
  });
  if ($('addRegSearch')) $('addRegSearch').addEventListener('input', function () {
    addSearch = this.value; renderAddRegs();
  });
  if ($('addRegList')) $('addRegList').addEventListener('change', function (e) {
    var cb = e.target;
    if (!cb || cb.tagName !== 'INPUT') return;
    var name = cb.getAttribute('data-ar');
    if (cb.checked) addPicked[name] = true; else delete addPicked[name];
    renderAddRegs();
  });
  if ($('addRegsBtn')) $('addRegsBtn').addEventListener('click', function () {
    var names = Object.keys(addPicked);
    if (!names.length) return;
    names.forEach(function (n) { U.regionSet(state.date, n, true); });
    addPicked = {};
    save();
    renderMatrix();
    renderAddRegs();
    toast('اتضاف ' + names.length + ' للاختيار — الكميات القديمة زي ما هي');
  });

  function showMatrix() {
    $('pickView').classList.add('hidden');
    $('matrixView').classList.remove('hidden');
    renderMatrix();
    renderAddRegs();
    if (!qeWired) { qeWire(); qeWired = true; } else { qeFillRegions(); }
    window.scrollTo(0, 0);
  }
  function showPick() {
    $('matrixView').classList.add('hidden');
    $('pickView').classList.remove('hidden');
    renderPick();
  }
  $('backBtn').addEventListener('click', openRegList);

  /* ---- تعديل مناطق اليوم: نوع كل منطقة (مجمع / وكيل) من نفس الزرار ---- */
  function renderRegList() {
    var box = $('regListBody');
    if (!box) return;
    var list = state.regions.slice();
    if (!list.length) {
      box.innerHTML = '<div class="reglist-empty">مفيش مناطق مختارة لليوم — اضغط «إضافة / حذف مناطق» واختار.</div>';
      return;
    }
    box.innerHTML = list.map(function (r) {
      var tp = U.regionType(r);
      return '<div class="regrow" data-r="' + esc(r) + '">' +
        '<span class="rn">' + esc(r) + '</span>' +
        '<span class="tp">' +
        '<label class="' + (tp === 'complex' ? 'on' : '') + '"><input type="radio" name="rt_' + esc(r) + '" value="complex"' + (tp === 'complex' ? ' checked' : '') + '>مجمع</label>' +
        '<label class="' + (tp === 'agent' ? 'on' : '') + '"><input type="radio" name="rt_' + esc(r) + '" value="agent"' + (tp === 'agent' ? ' checked' : '') + '>وكيل</label>' +
        '</span></div>';
    }).join('');
  }
  function openRegList() {
    renderRegList();
    $('regListModal').classList.remove('hidden');
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-close="regListModal"]'), function (b) {
    b.addEventListener('click', function () { $('regListModal').classList.add('hidden'); renderPick(); });
  });
  if ($('regListMore')) $('regListMore').addEventListener('click', function () {
    $('regListModal').classList.add('hidden');
    showPick();
  });
  if ($('regListBody')) $('regListBody').addEventListener('change', function (e) {
    var inp = e.target.closest('input[type="radio"]');
    if (!inp) return;
    var row = inp.closest('.regrow');
    var name = row.getAttribute('data-r');
    var val = inp.value;
    U.setRegionType(name, val);
    Array.prototype.forEach.call(row.querySelectorAll('.tp label'), function (l) {
      l.classList.toggle('on', l.querySelector('input').checked);
    });
    renderPick();
    if (typeof renderAddRegs === 'function') { try { renderAddRegs(); } catch (e) { } }
    toast('نوع «' + name + '» بقى ' + (val === 'complex' ? 'مجمع' : 'وكيل'));
  });
  if ($('showAllBtn')) $('showAllBtn').addEventListener('click', function () {
    showAll = !showAll;
    $('showAllBtn').classList.toggle('on', showAll);
    $('showAllBtn').textContent = showAll ? 'إظهار اللي ليه رصيد بس' : 'إظهار كل الأصناف';
    renderMatrix();
  });

  /* ستاندرد الباليت من الإعدادات (ومفيش تخمين: لو مش متظبط → «—») */
  function stdOf(code) {
    var c = U.itemCfg ? U.itemCfg(code) : {};
    var n = Number(c && c.palletStd);
    if (n > 0) return n;
    var it = ITEMS.filter(function (x) { return x.code === code; })[0];
    return (it && Number(it.std) > 0) ? Number(it.std) : 0;
  }
  function palletCell(code, qty) {
    var st = stdOf(code);
    if (!st) return '<span class="muted">—</span>';
    var n = Number(qty) || 0;
    if (!n) return '<span class="muted">' + fmt(st) + '</span>';
    var p = n / st;
    var txt = (Math.abs(p - Math.round(p)) < 0.005) ? String(Math.round(p)) : p.toFixed(2);
    return '<b>' + txt + '</b> <span class="muted">باليت</span><div class="muted" style="font-size:10.5px">ستاندرد ' + fmt(st) + '</div>';
  }

  function renderMatrix() {
    var regions = state.regions;
    var rows = visibleItems();
    var table = $('matrix');

    var head = '<thead><tr><th class="itemcol">الصنف</th>' +
      '<th class="balcol">الافتتاحي</th><th class="balcol">المسحوب</th><th class="balcol">المتبقي</th>' +
      '<th class="palcol">ستاندرد البالته</th>' + regions.map(function (r) {
      var stc = ST[stOf(r)] || ST.draft;
      return '<th data-r="' + esc(r) + '">' + esc(r) + rBadge(r) +
        '<span class="hchip ' + stc.color + '">' + stc.label + '</span>' +
        '<span class="cn" data-rcount="' + esc(r) + '">' + regionFilled(r) + ' صنف</span></th>';
    }).join('') + '</tr></thead>';

    if (!rows.length) {
      table.innerHTML = head + '<tbody><tr><td class="itemcol" colspan="' + (regions.length + 3) + '" style="padding:18px;text-align:center;color:#6b7a90">' +
        (String(itemFilter).trim() ? ('لا يوجد صنف مطابق لـ«' + esc(String(itemFilter).trim()) + '» — جرّب جزء من الكلمة أو الكود.') : 'مفيش أصناف تظهر بالإعدادات الحالية — اضغط «إظهار كل الأصناف».') +
        '<br><br><button type="button" class="btn sm ghost" id="mClear2">مسح البحث</button></td></tr></tbody>';
      var c2 = $('mClear2');
      if (c2) c2.addEventListener('click', function () { itemFilter = ''; if ($('itemSearch')) $('itemSearch').value = ''; renderMatrix(); });
      updateStats();
      return;
    }
    var body = '<tbody>' + rows.map(function (it) {
      var cells = regions.map(function (r) {
        var v = Number((state.qty[r] || {})[it.code]) || 0;
        var lk = isLocked(r);
        return '<td class="cell' + (v > 0 ? ' on' : '') + (lk ? ' locked' : '') + '"><input class="qin" type="text" inputmode="decimal" autocomplete="off"' +
          ' data-r="' + esc(r) + '" data-c="' + esc(it.code) + '" value="' + (v > 0 ? v : '') + '" placeholder="—"' +
          (lk ? ' readonly tabindex="-1"' : '') + '></td>';
      }).join('');
      var bal = Number(it.bal) || 0;
      var drawn = rowTotal(it.code);
      var rem = bal - drawn;
      return '<tr data-code="' + esc(it.code) + '">' +
        '<td class="itemcol"><span class="cd">' + esc(it.code) + '</span>' +
        '<div class="nm">' + esc(it.name) + '</div></td>' +
        '<td class="balc" data-rowopen="' + esc(it.code) + '">' + (bal > 0 ? fmt(bal) : '—') + '</td>' +
        '<td class="balc drawn" data-rowtot="' + esc(it.code) + '">' + (drawn > 0 ? fmt(drawn) : '—') + '</td>' +
        '<td class="balc ' + (bal > 0 && rem < 0 ? 'neg' : '') + '" data-rowrem="' + esc(it.code) + '">' + (bal > 0 ? fmt(rem) : '—') + '</td>' +
        '<td class="palc" data-rowpal="' + esc(it.code) + '">' + palletCell(it.code, drawn) + '</td>' +
        cells +
        '</tr>';
    }).join('') + '</tbody>';

    var foot = '<tfoot><tr><th class="itemcol">إجمالي المسحوب في اليوم: <b data-grand="1">' + fmt(grandTotal()) + '</b> فرط</th><td class="balc" colspan="4"></td>' + regions.map(function (r) {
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
    var conf = 0, withItems = 0;
    regions.forEach(function (r) {
      if (stOf(r) !== 'draft') conf++;
      if (regionFilled(r) > 0) withItems++;
    });
    var html = '<div class="cb2">' +
      '<div class="cb2-head">' +
        '<div class="cb2-title">تأكيد الطلبيات <b>' + conf + '</b> من <b>' + regions.length + '</b>' +
          '<span class="cb2-sub">' + (withItems ? (withItems + ' منطقة فيها كميات') : 'لسه مفيش كميات') + '</span></div>' +
        '<div class="cb2-act">' +
          (conf < regions.length ? '<button type="button" class="btn" id="confirmAllBtn">تأكيد كل المناطق</button>' : '') +
          (conf > 0 ? '<a class="btn ghost" href="confirm.html">المراجعة والتأكيد واحد واحد ›</a>' : '') +
        '</div>' +
      '</div>' +
      '<div class="cb2-grid">' + regions.map(function (r) {
        var st = stOf(r), stc = ST[st] || ST.draft, n = regionFilled(r), tot = regionTotal(r);
        var openTk = U.tickets({ status: 'open' }).filter(function (t) {
          return t.day === state.date && t.region === r;
        }).length;
        var acts = '';
        if (st === 'draft') {
          acts = '<button type="button" class="btn sm cb-conf" data-cf="' + esc(r) + '"' + (n ? '' : ' disabled') + '>تأكيد</button>';
        } else {
          if (st === 'confirmed') acts += '<button type="button" class="btn sm ghost" data-uc="' + esc(r) + '">تراجع</button>';
          acts += '<button type="button" class="btn sm ghost" data-tk="' + esc(r) + '">طلب تعديل</button>';
        }
        return '<div class="rgncard ' + stc.color + '">' +
          '<div class="rc-top"><span class="rc-name">' + esc(r) + '</span>' +
          '<span class="chip ' + stc.color + '">' + stc.label + '</span></div>' +
          '<div class="rc-meta">' + (n ? (n + ' صنف · ' + fmt(tot) + ' فرط') : 'لا توجد كميات') + (openTk ? ' · <b>طلب تعديل مفتوح</b>' : '') + '</div>' +
          '<div class="rc-act">' + acts + '</div>' +
          '</div>';
      }).join('') + '</div></div>';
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
    var fixed = 3 * 74;
    var w = Math.floor((avail - itemw - fixed) / n);
    w = Math.max(58, Math.min(96, w));
    var t = $('matrix');
    t.style.setProperty('--cellw', w + 'px');
    t.style.width = Math.max(avail, itemw + fixed + n * w + 1) + 'px';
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
    var extra = '';
    if (filtering()) {
      extra = ' · <span class="mfnd"><b>' + visibleItems().length + '</b> صنف مطابق «' + esc(String(itemFilter).trim()) + '»' +
        ' <button type="button" class="mfclear" id="mClear">مسح</button></span>';
    }
    $('mStat').innerHTML = '<b>' + state.regions.length + '</b> منطقة · <b>' + filled + '</b> صنف مُدخل · الإجمالي <b>' + fmt(grandTotal()) + '</b> فرط' + extra;
    var cl = $('mClear');
    if (cl) cl.addEventListener('click', function () {
      itemFilter = ''; if ($('itemSearch')) $('itemSearch').value = ''; renderMatrix();
    });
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
      var code = td.getAttribute('data-rowtot');
      var d = rowTotal(code);
      td.textContent = d > 0 ? fmt(d) : '—';
      var rem = document.querySelector('[data-rowrem="' + cssEsc(code) + '"]');
      if (rem) {
        var op = document.querySelector('[data-rowopen="' + cssEsc(code) + '"]');
        var open = parseFloat(String(op ? op.textContent : '').replace(/[^\d.-]/g, '')) || 0;
        var rv = open - d;
        rem.textContent = open > 0 ? fmt(rv) : '—';
        rem.classList.toggle('neg', open > 0 && rv < 0);
      }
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
    var val = (isFinite(v) && v > 0) ? Math.round(v * 100) / 100 : 0;
    U.setQty(state.date, r, code, val);
    if (val > 0) inp.value = String(val);
    inp.closest('td').classList.toggle('on', val > 0);
    save(); refreshTotals(); flashSaved();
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
    U.setInv(state.date, invRegionName, url || '');
    save(); closeInv(); renderMatrix();
    toast(url ? 'تم حفظ رابط فاتورة ' + invRegionName : 'تم مسح رابط فاتورة ' + invRegionName);
  });
  $('invOpen').addEventListener('click', function () {
    var url = normUrl($('invInput').value);
    if (url) window.open(url, '_blank', 'noopener');
  });
  $('invClear').addEventListener('click', function () {
    if (!invRegionName) return;
    U.setInv(state.date, invRegionName, '');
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

  /* ================= إدخال سريع بالكيبورد =================
     كود · Tab · كمية · Enter → يتسجل ويجهّز السطر اللي بعده.
     ======================================================= */
  var qeWired = false;
  var QE_REGION_KEY = 'uac_qe_region_v1';
  var qeRegion = '', qeAdded = [];

  function qeFillRegions() {
    var sel = $('qeRegion');
    if (!sel) return;
    var list = state.regions.slice();
    var last = '';
    try { last = localStorage.getItem(QE_REGION_KEY) || ''; } catch (e) { }
    if (!qeRegion || list.indexOf(qeRegion) === -1) qeRegion = (list.indexOf(last) !== -1 ? last : (list[0] || ''));
    sel.innerHTML = list.length
      ? list.map(function (r) { return '<option value="' + esc(r) + '"' + (r === qeRegion ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('')
      : '<option value="">— اختر المناطق الأول —</option>';
    sel.disabled = !list.length;
  }
  function qeMsg(txt, cls) {
    var el = $('qeMsg');
    if (!el) return;
    el.textContent = txt || '';
    el.className = 'qe-msg' + (cls ? ' ' + cls : '');
  }
  function qeFind(code) {
    var c = String(code || '').replace(/\s/g, '').toUpperCase();
    if (!c) return null;
    if (BY_CODE.has(c)) return BY_CODE.get(c);
    var keys = ITEMS.filter(function (i) { return i.code.toUpperCase() === c; });
    return keys[0] || null;
  }
  function qeSuggest(q) {
    var box = $('qeSug');
    if (!box) return [];
    var term = String(q || '').trim();
    if (term.length < 2) { box.innerHTML = ''; return []; }
    var exact = qeFind(term);
    var list = exact ? [exact] : searchItems(term).slice(0, 6);
    box.innerHTML = list.map(function (it) {
      return '<button type="button" data-qc="' + esc(it.code) + '"><b>' + esc(it.code) + '</b>' + esc(it.name) + '</button>';
    }).join('');
    return list;
  }
  function qeUpdateCell(region, code, val) {
    var inp = document.querySelector('.qin[data-r="' + cssEsc(region) + '"][data-c="' + cssEsc(code) + '"]');
    if (!inp) return;
    inp.value = val > 0 ? String(val) : '';
    inp.closest('td').classList.toggle('on', val > 0);
  }
  function qeRenderList() {
    var box = $('qeList');
    if (!box) return;
    box.innerHTML = qeAdded.slice(-6).reverse().map(function (x, i) {
      return '<div class="qe-item"><span class="c">' + esc(x.code) + '</span>' +
        '<span class="n">' + esc(x.name) + '</span>' +
        '<span class="q">' + fmt(x.qty) + ' فرط</span>' +
        '<button type="button" data-qdel="' + esc(x.code) + '" title="مسح الكمية">×</button></div>';
    }).join('');
  }
  function qeAdd() {
    var codeEl = $('qeCode'), qtyEl = $('qeQty');
    if (!codeEl || !qtyEl) return;
    if (!state.regions.length) { qeMsg('اختر منطقة الأول', 'bad'); return; }
    var region = qeRegion || state.regions[0];
    if (stOf(region) !== 'draft') {
      qeMsg('الطلبية ' + region + ' ' + (ST[stOf(region)] || ST.draft).long + ' — لا يوجد تعديل مباشر. اعمل طلب تعديل.', 'bad');
      return;
    }
    var it = qeFind(codeEl.value);
    if (!it) {
      var sug = qeSuggest(codeEl.value);
      qeMsg(sug.length ? 'الكود مش موجود بالظبط — اختر من المقترحات' : 'الكود «' + codeEl.value + '» مش في قائمة الأصناف', 'bad');
      return;
    }
    var raw = String(qtyEl.value).replace(/[^\d.]/g, '');
    var v = parseFloat(raw);
    if (!isFinite(v) || v <= 0) { qeMsg('اكتب كمية أكبر من صفر', 'bad'); qtyEl.focus(); qtyEl.select(); return; }
    v = Math.round(v * 100) / 100;
    U.setQty(state.date, region, it.code, v);
    qeUpdateCell(region, it.code, v);
    var found = null;
    qeAdded.forEach(function (x) { if (x.code === it.code && x.region === region) found = x; });
    if (found) found.qty = v; else qeAdded.push({ code: it.code, region: region, qty: v, name: it.name });
    qeRenderList();
    save(); refreshTotals();
    codeEl.value = ''; qtyEl.value = '';
    $('qeSug').innerHTML = '';
    qeMsg('تم: ' + it.code + ' → ' + region + ' · ' + fmt(v) + ' فرط — اكتب الكود اللي بعده', 'ok');
    codeEl.focus();
  }

  function qeWire() {
    var codeEl = $('qeCode'), qtyEl = $('qeQty'), sel = $('qeRegion'), addBtn = $('qeAdd');
    if (!codeEl) return;
    qeFillRegions();
    sel.addEventListener('change', function () {
      qeRegion = sel.value;
      try { localStorage.setItem(QE_REGION_KEY, qeRegion); } catch (e) { }
      codeEl.focus();
    });
    codeEl.addEventListener('input', function () { qeMsg(''); qeSuggest(codeEl.value); });
    codeEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var it = qeFind(codeEl.value);
        if (!it) {
          var sug = qeSuggest(codeEl.value);
          if (sug.length === 1 || (sug.length > 1 && String(codeEl.value).trim().length >= 3)) {
            codeEl.value = sug[0].code; qeMsg('');
          } else { qeMsg('اختار الصنف من المقترحات', 'bad'); return; }
        }
        $('qeSug').innerHTML = '';
        qtyEl.focus(); qtyEl.select();
      } else if (e.key === 'Escape') {
        codeEl.value = ''; $('qeSug').innerHTML = ''; qeMsg('');
      }
    });
    qtyEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); qeAdd(); }
      else if (e.key === 'Escape') { qtyEl.value = ''; codeEl.focus(); }
    });
    addBtn.addEventListener('click', qeAdd);
    $('qeSug').addEventListener('click', function (e) {
      var b = e.target.closest('[data-qc]');
      if (!b) return;
      codeEl.value = b.getAttribute('data-qc');
      $('qeSug').innerHTML = ''; qeMsg('');
      qtyEl.focus(); qtyEl.select();
    });
    $('qeList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-qdel]');
      if (!b) return;
      var code = b.getAttribute('data-qdel');
      var rec = null;
      qeAdded.forEach(function (x) { if (x.code === code) rec = x; });
      if (!rec) return;
      if (stOf(rec.region) !== 'draft') { qeMsg('الطلبية مؤكدة — التعديل بطلب تعديل', 'bad'); return; }
      U.setQty(state.date, rec.region, code, 0);
      qeUpdateCell(rec.region, code, 0);
      qeAdded = qeAdded.filter(function (x) { return x.code !== code; });
      qeRenderList(); save(); refreshTotals();
      qeMsg('اتمسحت: ' + code, 'ok');
    });
    codeEl.focus();
  }

  window.addEventListener('uac:remote', function () {
    try {
      U.reload();
      state = U.get();
      bindDay();
      if (!$('matrixView').classList.contains('hidden')) { renderMatrix(); qeFillRegions(); }
      else renderPick();
      toast('وصل تحديث من جهاز تاني');
    } catch (e) { }
  });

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
