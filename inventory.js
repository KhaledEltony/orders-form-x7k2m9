/* inventory.js — الجرد: طلب بأكواد، عدّ فعلي، ومطابقة مع SAP */
(function () {
  'use strict';
  var U = window.UacStore;
  var ROLE = window.Shell ? Shell.require('inventory', ['entry', 'ship', 'admin']) : '';
  if (!ROLE) return;

  var D = window.DATA || { items: [] };
  var ITEMS = (D.items || []).slice();
  var BY_CODE = {};
  ITEMS.forEach(function (it) { BY_CODE[it.code] = it; });
  var TEAMS = { bakery: 'البيكري', pasta: 'الباستا والنودلز' };
  var TEAM_ORDER = ['bakery', 'pasta'];

  var BAL_KEY = 'uac_balances_v1';
  var date = U.get().date || U.today();
  var picked = {};
  var search = '';
  var openId = null;

  var $ = function (id) { return document.getElementById(id); };
  var nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function fmt(n) { return nf.format(Number(n) || 0); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2800);
  }
  function stamp(iso) {
    if (!iso) return '—';
    var d = new Date(iso), p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* ---------- الرصيد: من ملف الأرصدة (بعد التحميل) وإلا من ملف التوزيع ---------- */
  function balances() {
    try {
      var s = JSON.parse(localStorage.getItem(BAL_KEY) || 'null');
      if (s && Array.isArray(s.rows)) return s;
    } catch (e) { }
    return null;
  }
  function balMap() {
    var m = {}, b = balances();
    ITEMS.forEach(function (it) { m[it.code] = Number(it.bal) || 0; });
    if (b) b.rows.forEach(function (r) { m[r.code] = Number(r.bal != null ? r.bal : (r.total != null ? r.total : r.after)) || 0; });
    return m;
  }
  function balSourceText() {
    var b = balances();
    if (b) return 'الرصيد المتبقي (عمود الإجمالي) من ملف الأرصدة: «' + b.fileName + '» · آخر تحديث ' + (b.importedAt || '');
    return 'مفيش ملف أرصدة مرفوع — الرصيد المعروض من ملف التوزيع. ارفع ملف الأرصدة من صفحة «رفع ملف الأرصدة» عشان يبقى الرصيد المحدث.';
  }

  function itemsOfTeam(team) {
    return ITEMS.filter(function (it) { return (it.type || '') === team; });
  }

  /* ---------- اختيار الأكواد ---------- */
  function renderCodes() {
    var team = $('teamSel').value;
    var list = itemsOfTeam(team);
    var q = norm(search);
    if (q) {
      list = window.UacSearch
        ? list.filter(function (it) { return UacSearch.matches(search, it.name, it.code); })
        : list.filter(function (it) { return norm(it.code).indexOf(q) !== -1 || norm(it.name).indexOf(q) !== -1; });
    }
    var bal = balMap();
    $('codesBox').innerHTML = list.map(function (it) {
      return '<label><input type="checkbox" data-code="' + esc(it.code) + '"' + (picked[it.code] ? ' checked' : '') + '>' +
        '<span class="cd">' + esc(it.code) + '</span>' +
        '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.name) + '</span>' +
        '<span class="bl">' + fmt(bal[it.code] || 0) + '</span></label>';
    }).join('') || '<div class="muted" style="padding:8px">مفيش أصناف مطابقة للبحث في الفريق ده.</div>';
    var n = Object.keys(picked).length;
    $('pickCount').textContent = n ? (n + ' صنف محدد') : 'مفيش أصناف محددة';
    $('balSrc').textContent = balSourceText();
  }

  $('codesBox').addEventListener('change', function (e) {
    var cb = e.target;
    if (!cb || cb.tagName !== 'INPUT') return;
    var code = cb.getAttribute('data-code');
    if (cb.checked) picked[code] = true; else delete picked[code];
    $('pickCount').textContent = Object.keys(picked).length ? (Object.keys(picked).length + ' صنف محدد') : 'مفيش أصناف محددة';
  });
  $('teamSel').addEventListener('change', function () { picked = {}; renderCodes(); });
  $('codeSearch').addEventListener('input', function () { search = this.value; renderCodes(); });
  $('pickAll').addEventListener('click', function () {
    itemsOfTeam($('teamSel').value).forEach(function (it) { picked[it.code] = true; });
    renderCodes();
  });
  $('pickNone').addEventListener('click', function () { picked = {}; renderCodes(); });

  $('sendBtn').addEventListener('click', function () {
    var codes = Object.keys(picked);
    if (!codes.length) { toast('اختار صنف واحد على الأقل'); return; }
    var team = $('teamSel').value;
    var bal = balMap();
    var req = U.addInvCount({
      day: date, team: team, teamLabel: TEAMS[team],
      codes: codes, bal: bal,
      by: ($('byInput').value || '').trim(),
      note: ($('noteInput').value || '').trim()
    });
    picked = {}; $('byInput').value = ''; $('noteInput').value = '';
    renderCodes(); renderList();
    toast('اترسل طلب جرد ' + req.id + ' (' + codes.length + ' صنف)');
    openDetail(req.id);
  });

  /* ---------- قائمة الطلبات ---------- */
  var CHIP = {
    open: { cls: 'open', txt: 'بانتظار العدّ' },
    filled: { cls: 'filled', txt: 'بانتظار مطابقة SAP' },
    matched: { cls: 'ok', txt: 'مطابق' },
    diff: { cls: 'bad', txt: 'غير مطابق' }
  };
  function counted(r) {
    return r.codes.filter(function (c) { return r.lines[c] && r.lines[c].actual !== null && r.lines[c].actual !== undefined; }).length;
  }
  function renderList() {
    var all = U.invCounts().slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    if (!all.length) {
      $('invList').innerHTML = '<div class="muted">مفيش طلبات جرد لسه. اعمل طلب من فوق.</div>';
      return;
    }
    $('invList').innerHTML = all.map(function (r) {
      var ch = CHIP[r.status] || CHIP.open;
      return '<div class="req ' + (r.status === 'open' ? 'open' : '') + '">' +
        '<div class="req-h"><span class="id">' + esc(r.id) + '</span>' +
        '<span class="tm">' + esc(r.teamLabel || TEAMS[r.team] || r.team) + '</span>' +
        '<span class="chip ' + ch.cls + '">' + ch.txt + '</span>' +
        '<span class="muted">' + esc(r.day) + ' · ' + stamp(r.at) + (r.by ? ' · ' + esc(r.by) : '') + '</span>' +
        '<span style="flex:1"></span>' +
        '<button class="btn ghost sm" type="button" data-open="' + esc(r.id) + '">فتح</button></div>' +
        '<div class="req-m">' + r.codes.length + ' صنف · اتعدّ ' + counted(r) + ' من ' + r.codes.length +
        (r.note ? ' · ' + esc(r.note) : '') +
        (r.decision === 'match' && r.signer ? ' · اعتماد: ' + esc(r.signer) : '') + '</div>' +
        '</div>';
    }).join('');
  }
  $('invList').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-open]') : null;
    if (!b) return;
    openDetail(b.getAttribute('data-open'));
  });

  /* ---------- تفاصيل الطلب ---------- */
  function openDetail(id) {
    openId = id;
    $('detailCard').classList.remove('hidden');
    renderDetail();
    $('detailCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('dtClose').addEventListener('click', function () {
    openId = null;
    $('detailCard').classList.add('hidden');
  });

  function renderDetail() {
    var r = openId ? U.invById(openId) : null;
    if (!r) { $('detailCard').classList.add('hidden'); return; }
    var ch = CHIP[r.status] || CHIP.open;
    $('dtTitle').textContent = 'جرد ' + (r.teamLabel || TEAMS[r.team] || r.team) + ' — ' + r.id;
    $('dtChip').className = 'chip ' + ch.cls;
    $('dtChip').textContent = ch.txt;
    $('dtMeta').textContent = esc(r.day) + ' · اترسل ' + stamp(r.at) + (r.by ? ' · المسؤول: ' + r.by : '') +
      (r.filledAt ? ' · خلص العدّ ' + stamp(r.filledAt) : '') +
      (r.decidedAt ? ' · اتعملت المطابقة ' + stamp(r.decidedAt) : '');

    var editable = r.status === 'open';
    $('dtRows').innerHTML = r.codes.map(function (c) {
      var ln = r.lines[c] || { bal: 0, actual: null };
      var it = BY_CODE[c] || {};
      var hasAct = ln.actual !== null && ln.actual !== undefined;
      var dif = hasAct ? (Number(ln.actual) - Number(ln.bal)) : null;
      var difCls = dif === null ? '' : (dif === 0 ? '' : (dif > 0 ? 'pos' : 'neg'));
      var difTxt = dif === null ? '—' : (dif > 0 ? '+' : '') + fmt(dif);
      return '<tr data-code="' + esc(c) + '">' +
        '<td class="num">' + esc(c) + '</td>' +
        '<td>' + esc(it.name || '—') + '</td>' +
        '<td class="num">' + fmt(ln.bal) + '</td>' +
        '<td class="num">' + (editable
          ? '<input class="act" type="text" inputmode="decimal" data-act="' + esc(c) + '" value="' + (hasAct ? fmt(ln.actual) : '') + '" placeholder="—">'
          : (hasAct ? fmt(ln.actual) : '—')) + '</td>' +
        '<td class="num dif ' + difCls + '">' + difTxt + '</td>' +
        '</tr>';
    }).join('');

    var acts = [];
    if (r.status === 'open') {
      acts.push('<button class="btn" type="button" id="finishBtn">خلصت الجرد</button>');
    }
    if (r.status === 'filled' && (ROLE === 'admin')) {
      acts.push('<button class="btn" type="button" id="decideBtn">مطابقة مع SAP</button>');
    }
    acts.push('<button class="btn ghost" type="button" id="xlsBtn">تنزيل إكسل</button>');
    if (r.status === 'matched' && r.signature) {
      acts.push('<button class="btn ghost" type="button" id="imgBtn">صورة الجرد والتوقيع</button>');
    }
    if (!acts.length) acts.push('<span class="muted">مفيش إجراءات على الطلب ده.</span>');
    $('dtActions').innerHTML = acts.join('');
    $('signWrap').classList.add('hidden');

    var fin = $('finishBtn');
    if (fin) fin.onclick = function () {
      var done = counted(r), total = r.codes.length;
      if (done < total && !confirm('فيه ' + (total - done) + ' صنف لسه من غير كمية فعلية. تحفظ وتقفل العدّ برضه؟')) return;
      U.finishInv(r.id);
      renderList(); renderDetail();
      toast('اتقفل العدّ — اتبعت إشعار إن الجرد خلص');
    };
    var dec = $('decideBtn');
    if (dec) dec.onclick = function () {
      $('signWrap').classList.remove('hidden');
      $('signName').value = '';
      initPad();
      $('signWrap').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    var xls = $('xlsBtn');
    if (xls) xls.onclick = function () { exportXls(r); };
    var img = $('imgBtn');
    if (img) img.onclick = function () { exportImage(r); };

    $('dtRows').oninput = function (e) {
      var inp = e.target;
      if (!inp || !inp.getAttribute) return;
      var code = inp.getAttribute('data-act');
      if (!code) return;
      var v = inp.value.replace(/[^\d.\-]/g, '');
      U.setInvActual(r.id, code, v === '' ? null : Number(v));
      var row = U.invById(r.id);
      renderDetailRow(row, code);
    };
    if ($('decideBtn')) bindSign(r);
  }

  function renderDetailRow(r, code) {
    var ln = r.lines[code] || { bal: 0, actual: null };
    var tr = $('dtRows').querySelector('[data-code="' + code + '"]');
    if (!tr) return;
    var hasAct = ln.actual !== null && ln.actual !== undefined;
    var dif = hasAct ? (Number(ln.actual) - Number(ln.bal)) : null;
    var cell = tr.children[4];
    cell.className = 'num dif ' + (dif === null ? '' : (dif === 0 ? '' : (dif > 0 ? 'pos' : 'neg')));
    cell.textContent = dif === null ? '—' : (dif > 0 ? '+' : '') + fmt(dif);
  }

  /* ---------- التوقيع ---------- */
  var padBound = false, drawing = false, sigData = '';
  function initPad() {
    var cv = $('sigPad');
    if (!cv) return;
    var ratio = window.devicePixelRatio || 1;
    var w = cv.clientWidth || 600, h = cv.clientHeight || 130;
    cv.width = Math.round(w * ratio);
    cv.height = Math.round(h * ratio);
    var ctx = cv.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#111';
    sigData = '';
    if (padBound) return;
    padBound = true;
    function pos(ev) {
      var r = cv.getBoundingClientRect();
      var t = ev.touches ? ev.touches[0] : ev;
      return { x: t.clientX - r.left, y: t.clientY - r.top };
    }
    function start(ev) { drawing = true; var p = pos(ev); ctx.beginPath(); ctx.moveTo(p.x, p.y); ev.preventDefault(); }
    function move(ev) { if (!drawing) return; var p = pos(ev); ctx.lineTo(p.x, p.y); ctx.stroke(); ev.preventDefault(); }
    function end() { if (!drawing) return; drawing = false; sigData = cv.toDataURL('image/png'); }
    cv.addEventListener('mousedown', start);
    cv.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    cv.addEventListener('touchstart', start, { passive: false });
    cv.addEventListener('touchmove', move, { passive: false });
    cv.addEventListener('touchend', end);
  }
  function bindSign(r) {
    $('sigClear').onclick = function () { initPad(); };
    $('notMatch').onclick = function () {
      var note = prompt('سبب عدم المطابقة (اختياري):', '') || '';
      U.decideInv(r.id, 'diff', $('signName').value.trim(), '', note);
      renderList(); renderDetail();
      toast('اتسجلت «غير مطابق» واتبعت إشعار');
    };
    $('signOk').onclick = function () {
      var nm = ($('signName').value || '').trim();
      if (!nm) { toast('اكتب الاسم قبل الاعتماد'); return; }
      if (!sigData) { toast('وقّع في المربع الأول'); return; }
      U.decideInv(r.id, 'match', nm, sigData, '');
      renderList(); renderDetail();
      toast('اتعتمد الجرد كمطابق — فيه زرار صورة الجرد والتوقيع');
    };
  }

  /* ---------- تصدير ---------- */
  function exportXls(r) {
    if (!window.XLSX) { toast('مكتبة الإكسل مش محمّلة'); return; }
    var aoa = [['الكود', 'اسم الصنف', 'الرصيد المتبقي', 'الكمية الفعلية', 'الفرق']];
    r.codes.forEach(function (c) {
      var ln = r.lines[c] || { bal: 0, actual: null };
      var it = BY_CODE[c] || {};
      var has = ln.actual !== null && ln.actual !== undefined;
      aoa.push([c, it.name || '', Number(ln.bal) || 0, has ? Number(ln.actual) : '', has ? (Number(ln.actual) - Number(ln.bal)) : '']);
    });
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'جرد');
    XLSX.writeFile(wb, 'جرد-' + (r.team || '') + '-' + r.day + '.xlsx');
    toast('اتنزل ملف الإكسل');
  }

  function exportImage(r) {
    var W = 900, rowH = 30, headH = 170, footH = 150;
    var H = headH + rowH * (r.codes.length + 1) + footH;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#111'; ctx.textAlign = 'right'; ctx.direction = 'rtl';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('جرد ' + (r.teamLabel || TEAMS[r.team] || ''), W - 40, 60);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('الطلب ' + r.id + ' · اليوم ' + r.day + (r.by ? ' · المسؤول ' + r.by : ''), W - 40, 92);
    ctx.fillText('المطابقة: مطابق · اعتماد: ' + (r.signer || '') + (r.decidedAt ? ' · ' + stamp(r.decidedAt) : ''), W - 40, 118);
    ctx.strokeStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(40, 135); ctx.lineTo(W - 40, 135); ctx.stroke();

    var cols = [W - 60, W - 300, W - 520, W - 700, 70];
    ctx.font = 'bold 15px system-ui, sans-serif';
    ['الكود', 'اسم الصنف', 'الرصيد', 'الفعلي', 'الفرق'].forEach(function (h, i) {
      ctx.textAlign = i === 4 ? 'left' : 'right';
      ctx.fillText(h, cols[i], headH - 12);
    });
    ctx.font = '15px system-ui, sans-serif';
    r.codes.forEach(function (c, i) {
      var ln = r.lines[c] || { bal: 0, actual: null };
      var it = BY_CODE[c] || {};
      var has = ln.actual !== null && ln.actual !== undefined;
      var dif = has ? Number(ln.actual) - Number(ln.bal) : null;
      var y = headH + rowH * (i + 1);
      ctx.fillStyle = i % 2 ? '#f7f9fc' : '#fff';
      ctx.fillRect(40, y - 20, W - 80, rowH);
      ctx.fillStyle = '#111';
      ctx.textAlign = 'right'; ctx.fillText(c, cols[0], y);
      var nm = (it.name || '').slice(0, 46);
      ctx.fillText(nm, cols[1], y);
      ctx.fillText(fmt(ln.bal), cols[2], y);
      ctx.fillText(has ? fmt(ln.actual) : '—', cols[3], y);
      ctx.textAlign = 'left';
      ctx.fillStyle = dif === null ? '#111' : (dif === 0 ? '#1c6b31' : '#9b1c1c');
      ctx.fillText(dif === null ? '—' : (dif > 0 ? '+' : '') + fmt(dif), cols[4], y);
    });

    var ySig = H - 60;
    ctx.fillStyle = '#111'; ctx.textAlign = 'right';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('توقيع المسؤول:', W - 40, ySig - 60);
    if (r.signature) {
      var img = new Image();
      img.onload = function () {
        ctx.drawImage(img, W - 420, ySig - 50, 380, 80);
        finish();
      };
      img.src = r.signature;
    } else finish();

    function finish() {
      var a = document.createElement('a');
      a.href = cv.toDataURL('image/png');
      a.download = 'جرد-موقع-' + r.id + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      toast('اتنزلت صورة الجرد بالتوقيع');
    }
  }

  /* ---------- تشغيل ---------- */
  var dayInput = $('dayInput');
  dayInput.value = date;
  dayInput.addEventListener('change', function () {
    if (!dayInput.value) return;
    date = dayInput.value;
    renderCodes(); renderList();
  });

  renderCodes();
  renderList();
  var qs = location.search || '';
  var want = (qs.match(/[?&]inv=([^&]+)/) || [])[1];
  if (want && U.invById(want)) openDetail(want);
})();
