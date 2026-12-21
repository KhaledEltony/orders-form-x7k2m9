(function () {
  'use strict';

  const D = window.DATA || { meta: {}, regions: [], items: [] };
  const ITEMS = D.items;
  const REGIONS = D.regions;
  const BY_CODE = new Map(ITEMS.map(i => [i.code, i]));
  const STORE = 'uac_orders_v1';

  /* ---------------- state ---------------- */
  let state = load();
  let curRegion = state.lastRegion || null;
  let qtyCtx = null;
  let regionFilter = '';
  let itemFilter = '';

  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object' && s.regions) return s;
      }
    } catch (e) { }
    return { date: (D.meta && D.meta.date) || today(), regions: {} };
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { }
  }
  function today() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function order(name) {
    if (!state.regions[name]) state.regions[name] = { items: [], officer: '', driver: '', car: '', time: '' };
    const o = state.regions[name];
    if (!Array.isArray(o.items)) o.items = [];
    return o;
  }
  function regionNamesWithOrders() {
    return REGIONS.map(r => r.name).filter(n => state.regions[n] && state.regions[n].items.length);
  }

  /* ---------------- formatting ---------------- */
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function fmt(n) { return nf.format(Number(n) || 0); }
  function fmtInt(n) { return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0)); }
  function pl(n, one, few, many) {
    n = Number(n) || 0;
    if (n === 1) return one;
    if (n >= 2 && n <= 10) return few;
    return many || few;
  }
  function skidOf(fart, std) { return std ? (Number(fart) || 0) / std : 0; }
  function skidTxt(s) {
    if (!s) return '0';
    return Math.abs(s - Math.round(s)) < 0.005 ? String(Math.round(s)) : s.toFixed(2);
  }
  function ddmm(dstr) {
    if (!dstr) return '';
    const p = dstr.split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : dstr;
  }
  function nowStamp() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    let h = d.getHours(); const ap = h >= 12 ? 'م' : 'ص';
    h = h % 12; if (h === 0) h = 12;
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' — ' + p(h) + ':' + p(d.getMinutes()) + ' ' + ap;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------------- search ---------------- */
  const norm = s => String(s || '').toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و').replace(/گ/g, 'ك')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  const ITEM_TOKENS = ITEMS.map(it => ({ it, code: norm(it.code).replace(/\s/g, ''), toks: norm(it.name).split(' ').filter(Boolean) }));

  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = new Array(n + 1), cur = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      const t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }
  function wordMatch(qw, tw) {
    if (tw.indexOf(qw) !== -1) return true;
    if (tw.length >= 3 && qw.indexOf(tw) !== -1) return true;
    const d = lev(qw, tw);
    if (qw.length >= 7 && d <= 2) return true;
    if (qw.length >= 4 && d <= 1) return true;
    return false;
  }
  function searchItems(q) {
    const words = norm(q).split(' ').filter(w => w.length);
    if (!words.length) return ITEMS.slice();
    const qcode = words.join('');
    const out = [];
    for (const rec of ITEM_TOKENS) {
      let ok = true;
      for (const w of words) {
        if (rec.code.indexOf(w) !== -1) continue;
        if (!rec.toks.some(t => wordMatch(w, t))) { ok = false; break; }
      }
      if (ok) out.push(rec.it);
      else if (qcode.length >= 4 && rec.code.indexOf(qcode) !== -1) out.push(rec.it);
    }
    return out;
  }

  /* ---------------- views ---------------- */
  const $ = id => document.getElementById(id);
  function show(view) {
    ['viewRegion', 'viewOrder', 'viewOrders', 'viewPreview'].forEach(v => $(v).classList.toggle('hidden', v !== view));
    $('tabOrder').classList.toggle('on', view === 'viewRegion' || view === 'viewOrder');
    $('tabOrders').classList.toggle('on', view === 'viewOrders' || view === 'viewPreview');
    window.scrollTo(0, 0);
  }

  function renderRegionBtn() {
    $('regionBtn').textContent = curRegion ? curRegion : 'اختر المنطقة';
  }

  function renderRegions() {
    const q = norm(regionFilter);
    const list = REGIONS.filter(r => !q || norm(r.name).indexOf(q) !== -1);
    const ul = $('regionList');
    if (!list.length) { ul.innerHTML = '<li class="empty">مفيش منطقة بالاسم ده</li>'; return; }
    ul.innerHTML = list.map(r => {
      const o = state.regions[r.name];
      const n = o && o.items.length;
      return '<li><button class="row" data-region="' + esc(r.name) + '">' +
        '<div class="main"><div class="nm">' + esc(r.name) + '</div>' +
        (r.phone || r.load ? '<div class="mt">' + (r.phone ? '☎ ' + esc(r.phone) : '') + (r.load ? ' · ' + esc(r.load) : '') + '</div>' : '') +
        '</div>' +
        (n ? '<span class="bal">' + n + '<small>في الطلبية</small></span>' : '') +
        '<span class="chev">‹</span></button></li>';
    }).join('');
  }

  function renderOrderView() {
    if (!curRegion) { show('viewRegion'); renderRegions(); return; }
    const r = REGIONS.find(x => x.name === curRegion);
    $('curRegionName').textContent = curRegion;
    const tag = $('curRegionTag');
    if (r && (r.load || r.phone)) {
      tag.style.display = '';
      tag.className = 'tag blue';
      tag.textContent = [r.load, r.phone].filter(Boolean).join(' · ');
    } else tag.style.display = 'none';
    renderResults();
    renderCart();
    show('viewOrder');
  }

  function renderResults() {
    const ul = $('results');
    const q = itemFilter.trim();
    const list = searchItems(q).slice().sort((a, b) => ((Number(b.bal) || 0) > 0 ? 1 : 0) - ((Number(a.bal) || 0) > 0 ? 1 : 0));
    const hint = $('searchHint');
    if (!q) hint.innerHTML = 'كل الأصناف (' + ITEMS.length + ') — أو اكتب كود/اسم للبحث';
    else if (!list.length) hint.innerHTML = 'مفيش صنف مطابق. جرّب كلمة واحدة أو كود الصنف.';
    else hint.innerHTML = 'النتائج: ' + list.length + ' ' + pl(list.length, 'صنف', 'أصناف', 'صنف');

    const cart = order(curRegion);
    const inCart = new Map(cart.items.map((l, i) => [l.code, i]));

    if (!list.length) { ul.innerHTML = '<li class="empty">مفيش نتيجة</li>'; return; }
    ul.innerHTML = list.map(it => {
      const bal = Number(it.bal) || 0;
      const cls = bal > 0 ? 'bal' : 'bal zero';
      const added = inCart.has(it.code);
      return '<li><button class="row" data-code="' + esc(it.code) + '">' +
        '<div class="main"><div class="cd">' + esc(it.code) + '</div>' +
        '<div class="nm">' + esc(it.name) + '</div>' +
        '<div class="mt">STD ' + fmt(it.std) + (added ? ' · <b style="color:#1259c3">في الطلبية</b>' : '') + '</div></div>' +
        '<span class="' + cls + '">' + fmtInt(bal) + '<small>المتاح</small></span>' +
        '</button></li>';
    }).join('');
  }

  function renderCart() {
    const wrap = $('cartWrap');
    if (!curRegion) { wrap.innerHTML = ''; return; }
    const o = order(curRegion);
    if (!o.items.length) {
      wrap.innerHTML = '<div class="sec-title"><h2>طلبية ' + esc(curRegion) + '</h2><span class="n">فاضية</span></div>' +
        '<div class="empty">ابحث عن صنف وابدأ الإدخال</div>';
      return;
    }
    let tf = 0, ts = 0;
    const rows = o.items.map((l, i) => {
      const it = BY_CODE.get(l.code) || { name: l.code, std: 0 };
      const sk = skidOf(l.fart, it.std); tf += Number(l.fart) || 0; ts += sk;
      return '<li class="cart-row">' +
        '<span class="sn">' + (i + 1) + '</span>' +
        '<div class="main"><div class="nm">' + esc(it.name) + '</div>' +
        '<div class="qty">' + esc(l.code) + ' · <b>' + fmt(l.fart) + '</b> فارت · <b>' + skidTxt(sk) + '</b> سكيب</div></div>' +
        '<div class="acts"><button class="iconbtn" data-edit="' + i + '">تعديل</button>' +
        '<button class="iconbtn del" data-del="' + i + '">حذف</button></div>' +
        '</li>';
    }).join('');
    wrap.innerHTML =
      '<div class="sec-title"><h2>طلبية ' + esc(curRegion) + '</h2><span class="n">' + o.items.length + ' ' + pl(o.items.length, 'صنف', 'أصناف', 'صنف') + '</span></div>' +
      '<ul class="list" style="margin-top:0">' + rows + '</ul>' +
      '<div class="totals"><div><div class="k">أصناف</div><div class="v">' + o.items.length + '</div></div>' +
      '<div><div class="k">إجمالي فارت</div><div class="v">' + fmt(tf) + '</div></div>' +
      '<div><div class="k">إجمالي سكيب</div><div class="v">' + skidTxt(ts) + '</div></div></div>' +
      '<button class="btn ghost" id="previewBtn">معاينة ورقة الطلبية</button>';
    $('previewBtn').onclick = () => { renderPreview([curRegion]); };
  }

  /* ---------------- orders view ---------------- */
  function renderOrders() {
    const names = regionNamesWithOrders();
    const body = $('ordersBody');
    if (!names.length) {
      body.innerHTML = '<div class="empty">مفيش طلبيات لسه.<br>اختر منطقة وابدأ الإدخال من تبويب «الطلب».</div>';
      show('viewOrders'); return;
    }
    let cards = '';
    let grandF = 0, grandS = 0;
    names.forEach(n => {
      const o = state.regions[n];
      let tf = 0, ts = 0;
      const lis = o.items.map((l, i) => {
        const it = BY_CODE.get(l.code) || { name: l.code, std: 0 };
        const sk = skidOf(l.fart, it.std); tf += Number(l.fart) || 0; ts += sk;
        return '<li><span class="n">' + esc(it.name) + '</span><span class="q">' + fmt(l.fart) + ' · ' + skidTxt(sk) + ' سكيب</span></li>';
      }).join('');
      grandF += tf; grandS += ts;
      cards += '<div class="ordcard" data-region="' + esc(n) + '">' +
        '<div class="hd"><div class="nm">' + esc(n) + '</div>' +
        '<div class="sum">' + o.items.length + ' ' + pl(o.items.length, 'صنف', 'أصناف', 'صنف') + ' · ' + fmt(tf) + ' فارت</div>' +
        '<button class="iconbtn del" data-delregion="' + esc(n) + '">حذف</button></div>' +
        '<ul class="items">' + lis + '</ul>' +
        '<div class="fields">' +
        '<div><label>اسم مسؤول الشحن</label><input data-f="officer" value="' + esc(o.officer || '') + '" placeholder="—"></div>' +
        '<div><label>اسم السائق</label><input data-f="driver" value="' + esc(o.driver || '') + '" placeholder="—"></div>' +
        '<div><label>رقم السيارة</label><input data-f="car" value="' + esc(o.car || '') + '" placeholder="—"></div>' +
        '<div><label>وقت الشحن</label><input data-f="time" value="' + esc(o.time || '') + '" placeholder="—"></div>' +
        '</div></div>';
    });
    body.innerHTML =
      '<div class="datebox"><label>تاريخ الطلبية</label><input type="date" id="orderDate" value="' + esc(state.date) + '"></div>' +
      cards +
      '<div class="totals"><div><div class="k">مناطق</div><div class="v">' + names.length + '</div></div>' +
      '<div><div class="k">إجمالي فارت</div><div class="v">' + fmt(grandF) + '</div></div>' +
      '<div><div class="k">إجمالي سكيب</div><div class="v">' + skidTxt(grandS) + '</div></div></div>' +
      '<button class="btn" id="pdfBtn">حفظ / طباعة PDF</button>' +
      '<button class="btn ghost" id="xlsBtn">تنزيل ملف Excel</button>' +
      '<button class="btn grey" id="clearBtn">حذف كل الطلبيات</button>';

    $('orderDate').onchange = e => { state.date = e.target.value || today(); save(); };
    body.querySelectorAll('.ordcard').forEach(card => {
      const name = card.getAttribute('data-region');
      card.querySelectorAll('input[data-f]').forEach(inp => {
        inp.onchange = () => {
          const o = order(name); o[inp.getAttribute('data-f')] = inp.value.trim(); save();
        };
      });
    });
    $('pdfBtn').onclick = () => renderPreview(names);
    $('xlsBtn').onclick = exportExcel;
    $('clearBtn').onclick = () => {
      if (confirm('حذف كل الطلبيات؟')) { state.regions = {}; save(); renderOrders(); renderRegionBtn(); updateBadge(); }
    };
    show('viewOrders');
  }

  /* ---------------- print sheets ---------------- */
  function sheetHTML(name) {
    const o = order(name);
    const r = REGIONS.find(x => x.name === name) || {};
    let tf = 0, ts = 0, nb = 0, np = 0;
    const rows = o.items.map((l, i) => {
      const it = BY_CODE.get(l.code) || { name: l.code, std: 0, type: 'pasta' };
      const sk = skidOf(l.fart, it.std); tf += Number(l.fart) || 0; ts += sk;
      if (it.type === 'bakery') nb++; else np++;
      return '<tr><td>' + (i + 1) + '</td><td class="code">' + esc(it.code) + '</td>' +
        '<td class="nm">' + esc(it.name) + '</td>' +
        '<td>' + fmt(l.fart) + '</td><td>' + skidTxt(sk) + '</td></tr>';
    }).join('');
    let mix;
    if (nb && np) mix = 'يوجد في هذه الشحنة بيكري وباستا';
    else if (nb) mix = 'يوجد في هذه الشحنة بيكري فقط';
    else mix = 'يوجد في هذه الشحنة باستا فقط';
    const counts = 'أصناف البيكري: ' + nb + ' · أصناف الباستا: ' + np + ' · الإجمالي: ' + o.items.length + ' صنف';
    const val = v => v ? esc(v) : '&nbsp;';
    return '<div class="paper">' +
      '<div class="co"><div class="cn">' + esc(D.meta.company) + '</div>' +
      '<div class="cs">إدارة المخازن — طلبية منطقة</div></div>' +
      '<div class="meta"><div>تاريخ الطباعة: ' + nowStamp() + '</div>' +
      (r.phone || r.load ? '<div class="side">' + (r.phone ? '☎ ' + esc(r.phone) : '') + (r.load ? ' · ' + esc(r.load) : '') + '</div>' : '<div></div>') +
      '<div>' + esc(D.meta.source || '') + '</div></div>' +
      '<div class="rgname">' + esc(name) + '</div>' +
      '<div class="mix">' + mix + '</div>' +
      '<div class="counts">' + counts + '</div>' +
      '<div class="ship">' +
      '<div class="f"><span class="k">تاريخ الشحن</span><span class="v">' + ddmm(state.date) + '</span></div>' +
      '<div class="f"><span class="k">وقت الشحن</span><span class="v">' + val(o.time) + '</span></div>' +
      '<div class="f"><span class="k">اسم مسؤول الشحن</span><span class="v">' + val(o.officer) + '</span></div>' +
      '<div class="f"><span class="k">اسم السائق</span><span class="v">' + val(o.driver) + '</span></div>' +
      '<div class="f"><span class="k">رقم السيارة</span><span class="v">' + val(o.car) + '</span></div>' +
      '<div class="f"><span class="k">عدد الاسكيب</span><span class="v">' + skidTxt(ts) + '</span></div>' +
      '</div>' +
      '<table><thead><tr><th style="width:7%">ت</th><th style="width:17%">كود الصنف</th>' +
      '<th>اسم الصنف</th><th style="width:15%">الكمية (فارت)</th><th style="width:13%">بالسكيب</th></tr></thead>' +
      '<tbody>' + rows +
      '<tr class="tot"><td colspan="3">الإجمالي</td><td>' + fmt(tf) + '</td><td>' + skidTxt(ts) + '</td></tr>' +
      '</tbody></table>' +
      '<div class="foot">أقر أنا السائق الموقع أدناه باستلام البضاعة الموضحة أعلاه بحالة جيدة، ولا تتحمل الشركة أي مسؤولية عن أي تلف يحدث أثناء النقل.' +
      '<div style="margin-top:10px">توقيع المستلم: ............................................</div></div>' +
      '</div>';
  }

  let lastSheetsHTML = '';
  function renderPreview(names) {
    lastSheetsHTML = names.map(sheetHTML).join('');
    $('paperScale').innerHTML = lastSheetsHTML;
    show('viewPreview');
    fitPreview();
  }
  function fitPreview() {
    const wrap = $('prevWrap');
    const papers = $('paperScale').querySelectorAll('.paper');
    if (!papers.length) return;
    const w = 210 * 96 / 25.4;
    const s = Math.min(1, (wrap.clientWidth - 4) / w);
    papers.forEach(p => { p.style.zoom = s; });
  }
  window.addEventListener('resize', fitPreview);

  function doPrint() {
    $('printRoot').innerHTML = lastSheetsHTML;
    window.print();
  }

  /* ---------------- excel ---------------- */
  function safeName(s, used) {
    let n = String(s).replace(/[\\\/\?\*\[\]:]/g, ' ').trim().slice(0, 28) || 'منطقة';
    let base = n, i = 2;
    while (used.has(n)) { n = (base.slice(0, 25) + ' ' + i).trim(); i++; }
    used.add(n);
    return n;
  }
  function exportExcel() {
    if (typeof XLSX === 'undefined') { alert('تعذر تحميل مكتبة Excel'); return; }
    const names = regionNamesWithOrders();
    if (!names.length) return;
    const wb = XLSX.utils.book_new();
    const used = new Set();

    // summary
    const sum = [[D.meta.company], ['توزيع منتجات اليوم — ' + ddmm(state.date)], [],
    ['المنطقة', 'عدد الأصناف', 'إجمالي فارت', 'إجمالي سكيب', 'مسؤول الشحن', 'السائق', 'رقم السيارة']];
    names.forEach(n => {
      const o = state.regions[n];
      let tf = 0, ts = 0;
      o.items.forEach(l => { const it = BY_CODE.get(l.code) || { std: 0 }; tf += Number(l.fart) || 0; ts += skidOf(l.fart, it.std); });
      sum.push([n, o.items.length, tf, Number(ts.toFixed(2)), o.officer || '', o.driver || '', o.car || '']);
    });
    const wsSum = XLSX.utils.aoa_to_sheet(sum);
    wsSum['!cols'] = [{ wch: 26 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 18 }, { wch: 18 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsSum, 'ملخص');

    // all lines
    const all = [[D.meta.company], ['المنطقة', 'كود الصنف', 'اسم الصنف', 'الكمية (فارت)', 'بالسكيب', 'STD', 'الرصيد المتاح']];
    names.forEach(n => {
      state.regions[n].items.forEach(l => {
        const it = BY_CODE.get(l.code) || { name: l.code, std: 0, bal: 0 };
        all.push([n, l.code, it.name, Number(l.fart) || 0, Number(skidOf(l.fart, it.std).toFixed(2)), it.std, it.bal]);
      });
    });
    const wsAll = XLSX.utils.aoa_to_sheet(all);
    wsAll['!cols'] = [{ wch: 24 }, { wch: 12 }, { wch: 52 }, { wch: 14 }, { wch: 11 }, { wch: 8 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsAll, 'كل الطلبيات');

    // one sheet per region
    names.forEach(n => {
      const o = state.regions[n];
      const aoa = [[D.meta.company], ['المنطقة', n], ['تاريخ الشحن', ddmm(state.date), 'مسؤول الشحن', o.officer || '', 'السائق', o.driver || '', 'رقم السيارة', o.car || ''], [],
      ['ت', 'كود الصنف', 'اسم الصنف', 'الكمية (فارت)', 'بالسكيب', 'STD']];
      let tf = 0, ts = 0;
      o.items.forEach((l, i) => {
        const it = BY_CODE.get(l.code) || { name: l.code, std: 0 };
        const sk = skidOf(l.fart, it.std); tf += Number(l.fart) || 0; ts += sk;
        aoa.push([i + 1, l.code, it.name, Number(l.fart) || 0, Number(sk.toFixed(2)), it.std]);
      });
      aoa.push([], ['', '', 'الإجمالي', tf, Number(ts.toFixed(2)), '']);
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 52 }, { wch: 14 }, { wch: 11 }, { wch: 8 }];
      XLSX.utils.book_append_sheet(wb, ws, safeName(n, used));
    });

    XLSX.writeFile(wb, 'طلبيات المناطق ' + state.date + '.xlsx');
  }

  /* ---------------- quantity sheet ---------------- */
  function openQty(code, editIndex) {
    const it = BY_CODE.get(code);
    if (!it) return;
    const cart = order(curRegion);
    let unit = 'fart', val = '';
    if (typeof editIndex === 'number' && cart.items[editIndex]) {
      val = String(cart.items[editIndex].fart);
    } else {
      const idx = cart.items.findIndex(l => l.code === code);
      if (idx >= 0) { editIndex = idx; val = String(cart.items[idx].fart); }
    }
    qtyCtx = { code, unit, editIndex: (typeof editIndex === 'number' ? editIndex : null) };
    const bal = Number(it.bal) || 0;
    $('qName').textContent = it.name;
    $('qMeta').innerHTML = '<span style="direction:ltr;display:inline-block">' + esc(it.code) + '</span> · STD ' + fmt(it.std) +
      ' · المتاح <b>' + fmtInt(bal) + '</b> فارت (' + skidTxt(skidOf(bal, it.std)) + ' سكيب)';
    $('unitFart').classList.add('on'); $('unitSkid').classList.remove('on');
    $('qInput').value = val;
    $('qAdd').textContent = qtyCtx.editIndex != null ? 'تحديث الكمية' : 'أضف للطلبية';
    updateConv();
    $('qtyBg').classList.remove('hidden');
    setTimeout(() => { $('qInput').focus(); $('qInput').select(); }, 60);
  }
  function closeQty() { $('qtyBg').classList.add('hidden'); qtyCtx = null; }
  function currentFart() {
    if (!qtyCtx) return 0;
    const it = BY_CODE.get(qtyCtx.code);
    const v = parseFloat(String($('qInput').value).replace(/,/g, '.')) || 0;
    return qtyCtx.unit === 'fart' ? v : v * (Number(it.std) || 0);
  }
  function updateConv() {
    if (!qtyCtx) return;
    const it = BY_CODE.get(qtyCtx.code);
    const fart = currentFart();
    const sk = skidOf(fart, it.std);
    $('qConv').innerHTML = qtyCtx.unit === 'fart'
      ? 'بالسكيب: <b>' + skidTxt(sk) + '</b>'
      : 'بالفارت: <b>' + fmt(fart) + '</b>';
    const bal = Number(it.bal) || 0;
    const w = $('qWarn');
    if (bal <= 0) { w.classList.remove('hidden'); w.textContent = 'مفيش رصيد متاح لهذا الصنف في الملف (الرصيد 0).'; }
    else if (fart > bal) { w.classList.remove('hidden'); w.textContent = 'الكمية أكبر من الرصيد المتاح (' + fmtInt(bal) + ' فارت).'; }
    else w.classList.add('hidden');
  }
  function addQty() {
    if (!qtyCtx) return;
    const fart = currentFart();
    if (!(fart > 0)) { $('qInput').focus(); return; }
    const o = order(curRegion);
    const item = { code: qtyCtx.code, fart: Math.round(fart * 100) / 100 };
    if (qtyCtx.editIndex != null) o.items[qtyCtx.editIndex] = item;
    else {
      const idx = o.items.findIndex(l => l.code === item.code);
      if (idx >= 0) o.items[idx] = item; else o.items.push(item);
    }
    save(); closeQty(); renderCart(); renderResults(); updateBadge();
  }

  /* ---------------- events ---------------- */
  function updateBadge() {
    const n = regionNamesWithOrders().length;
    const b = $('tabBadge');
    b.textContent = n; b.classList.toggle('hidden', !n);
  }

  $('regionSearch').addEventListener('input', e => { regionFilter = e.target.value; renderRegions(); });
  $('regionList').addEventListener('click', e => {
    const btn = e.target.closest('[data-region]');
    if (!btn) return;
    curRegion = btn.getAttribute('data-region');
    state.lastRegion = curRegion; save();
    renderRegionBtn(); itemFilter = ''; $('itemSearch').value = '';
    renderOrderView();
  });
  $('changeRegion').onclick = () => { regionFilter = ''; $('regionSearch').value = ''; renderRegions(); show('viewRegion'); };
  $('regionBtn').onclick = () => { regionFilter = ''; $('regionSearch').value = ''; renderRegions(); show('viewRegion'); };

  $('itemSearch').addEventListener('input', e => { itemFilter = e.target.value; renderResults(); });

  $('results').addEventListener('click', e => {
    const btn = e.target.closest('[data-code]');
    if (!btn) return;
    openQty(btn.getAttribute('data-code'));
  });

  $('cartWrap').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]');
    const del = e.target.closest('[data-del]');
    if (ed) {
      const i = Number(ed.getAttribute('data-edit'));
      const o = order(curRegion);
      if (o.items[i]) openQty(o.items[i].code, i);
    } else if (del) {
      const i = Number(del.getAttribute('data-del'));
      const o = order(curRegion);
      if (o.items[i]) { o.items.splice(i, 1); save(); renderCart(); renderResults(); updateBadge(); }
    }
  });

  $('ordersBody').addEventListener('click', e => {
    const del = e.target.closest('[data-delregion]');
    if (del) {
      const n = del.getAttribute('data-delregion');
      if (confirm('حذف طلبية «' + n + '»؟')) { delete state.regions[n]; save(); renderOrders(); updateBadge(); }
    }
  });

  $('unitFart').onclick = () => {
    if (!qtyCtx || qtyCtx.unit === 'fart') return;
    const fart = currentFart();
    qtyCtx.unit = 'fart'; $('qInput').value = fart ? String(Math.round(fart * 100) / 100) : '';
    $('unitFart').classList.add('on'); $('unitSkid').classList.remove('on'); updateConv();
  };
  $('unitSkid').onclick = () => {
    if (!qtyCtx || qtyCtx.unit === 'skid') return;
    const fart = currentFart();
    const it = BY_CODE.get(qtyCtx.code);
    const sk = skidOf(fart, it.std);
    qtyCtx.unit = 'skid'; $('qInput').value = fart ? skidTxt(sk) : '';
    $('unitSkid').classList.add('on'); $('unitFart').classList.remove('on'); updateConv();
  };
  $('qInput').addEventListener('input', updateConv);
  $('qAdd').onclick = addQty;
  $('qCancel').onclick = closeQty;
  $('qtyBg').addEventListener('click', e => { if (e.target === $('qtyBg')) closeQty(); });

  $('tabOrder').onclick = () => { if (curRegion) renderOrderView(); else { renderRegions(); show('viewRegion'); } };
  $('tabOrders').onclick = renderOrders;
  $('backFromPreview').onclick = () => { renderOrders(); };
  $('doPrint').onclick = doPrint;

  /* ---------------- boot ---------------- */
  function boot() {
    $('fileDate').textContent = 'بيانات ملف ' + ddmm(D.meta.date) + ' — نسخة تجريبية';
    renderRegionBtn();
    updateBadge();
    if (curRegion) { renderOrderView(); } else { renderRegions(); show('viewRegion'); }
  }
  boot();
})();
