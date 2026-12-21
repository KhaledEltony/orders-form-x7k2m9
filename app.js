(function () {
  'use strict';

  const D = window.DATA || { meta: {}, regions: [], items: [] };
  const ITEMS = D.items;
  const REGIONS = D.regions;
  const BY_CODE = new Map(ITEMS.map(i => [i.code, i]));
  const STORE = 'uac_orders_v2';

  /* ---------------- state ---------------- */
  let state = load();
  let curRegion = state.lastRegion || null;
  let unit = state.unit === 'skid' ? 'skid' : 'fart';
  let itemFilter = '';
  let hideZero = false;
  let regionFilter = '';
  let previewNames = [];

  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object' && s.regions) return s;
      }
    } catch (e) { }
    return { date: (D.meta && D.meta.date) || today(), regions: {}, unit: 'fart' };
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
    if (!state.regions[name]) state.regions[name] = { qty: {}, officer: '', driver: '', car: '', time: '' };
    const o = state.regions[name];
    if (!o.qty) o.qty = {};
    return o;
  }
  function regionNamesWithOrders() {
    return REGIONS.map(r => r.name).filter(n => {
      const o = state.regions[n];
      return o && o.qty && Object.keys(o.qty).length;
    });
  }
  function itemsOf(name) {
    const o = state.regions[name];
    if (!o || !o.qty) return [];
    return ITEMS.filter(it => Number(o.qty[it.code]) > 0)
      .map(it => ({ it, fart: Number(o.qty[it.code]) }));
  }

  /* ---------------- formatting ---------------- */
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function fmt(n) { return nf.format(Number(n) || 0); }
  function fmtInt(n) { return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0)); }
  function skidOf(fart, std) { return std ? (Number(fart) || 0) / std : 0; }
  function skidTxt(s) {
    if (!s) return '0';
    return Math.abs(s - Math.round(s)) < 0.005 ? String(Math.round(s)) : s.toFixed(2);
  }
  function ddmm(dstr) {
    if (!dstr) return '';
    const p = String(dstr).split('-');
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
  function pl(n, one, few) { n = Number(n) || 0; return n === 1 ? one : (n >= 2 && n <= 10 ? few : one); }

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
    ['viewRegion', 'viewShop', 'viewReview', 'viewOrders'].forEach(v => $(v).classList.toggle('hidden', v !== view));
    $('bottomBar').classList.toggle('hidden', view !== 'viewShop');
    $('newRegionBtn').classList.toggle('hidden', view === 'viewRegion' || view === 'viewOrders');
    window.scrollTo(0, 0);
  }
  function renderTop() {
    $('regionBtn').textContent = curRegion || 'اختر المنطقة';
    $('pageTitle').textContent = curRegion ? 'طلبية ' + curRegion : 'طلبيات المناطق';
  }

  /* ---------------- regions ---------------- */
  function renderRegions() {
    const q = norm(regionFilter);
    const list = REGIONS.filter(r => !q || norm(r.name).indexOf(q) !== -1);
    const ul = $('regionList');
    const saved = regionNamesWithOrders();
    $('allOrdersBtn').classList.toggle('hidden', !saved.length);
    if (!list.length) { ul.innerHTML = '<li class="empty">مفيش منطقة بالاسم ده</li>'; return; }
    ul.innerHTML = list.map(r => {
      const n = saved.indexOf(r.name) >= 0 ? Object.keys(state.regions[r.name].qty).length : 0;
      return '<li><button class="row" data-region="' + esc(r.name) + '">' +
        '<div class="main"><div class="nm">' + esc(r.name) + '</div>' +
        (r.phone || r.load ? '<div class="mt">' + (r.phone ? '☎ ' + esc(r.phone) : '') + (r.load ? ' · ' + esc(r.load) : '') + '</div>' : '') +
        '</div>' +
        (n ? '<span class="pill blue">' + n + ' صنف</span>' : '') +
        '<span class="chev">‹</span></button></li>';
    }).join('');
  }

  /* ---------------- the entry screen ---------------- */
  function displayQty(fart, it) {
    return unit === 'skid' ? skidOf(fart, it.std) : (Number(fart) || 0);
  }
  function inputValue(fart, it) {
    if (!(Number(fart) > 0)) return '';
    const v = displayQty(fart, it);
    return unit === 'skid' ? skidTxt(v) : String(Math.round(v * 100) / 100);
  }
  function renderShop() {
    if (!curRegion) { show('viewRegion'); renderRegions(); return; }
    renderTop();
    const q = itemFilter.trim();
    let list = searchItems(q);
    if (hideZero) {
      const oq = order(curRegion).qty;
      list = list.filter(it => (Number(it.bal) || 0) > 0 || Number(oq[it.code]) > 0);
    }
    const hint = $('searchHint');
    hint.innerHTML = q
      ? 'النتائج: ' + list.length + ' ' + pl(list.length, 'صنف', 'أصناف')
      : 'كل الأصناف (' + list.length + ') — الوحدة الحالية: ' + (unit === 'skid' ? 'سكيب' : 'فارت');
    const o = order(curRegion);
    const ul = $('itemList');
    if (!list.length) { ul.innerHTML = '<li class="empty">مفيش صنف مطابق</li>'; updateBar(); show('viewShop'); return; }
    ul.innerHTML = list.map(it => {
      const fart = Number(o.qty[it.code]) || 0;
      const filled = fart > 0;
      const bal = Number(it.bal) || 0;
      const out = bal <= 0;
      const over = filled && bal > 0 && fart > bal;
      return '<li class="irow' + (filled ? ' filled' : '') + (out ? ' out' : '') + '" data-code="' + esc(it.code) + '">' +
        '<div class="imain"><div class="iname">' + esc(it.name) + '</div>' +
        '<div class="imeta"><span class="icode">' + esc(it.code) + '</span>' +
        (out ? '<span class="badge-out">غير متوفر</span>' : '· المتاح <b>' + fmtInt(bal) + '</b>') +
        '</div></div>' +
        '<div class="iqty"><div class="inputwrap">' +
        '<input class="qin" type="text" inputmode="decimal" autocomplete="off" placeholder="—" value="' + inputValue(fart, it) + '">' +
        '<button class="clr" tabindex="-1">×</button></div>' +
        '<div class="conv">' + (filled ? convText(fart, it) : '') + '</div>' +
        (over ? '<div class="over">أكبر من المتاح</div>' : '') +
        '</div></li>';
    }).join('');
    show('viewShop');
    updateBar();
  }
  function convText(fart, it) {
    if (!(fart > 0)) return '';
    return unit === 'fart'
      ? skidTxt(skidOf(fart, it.std)) + ' سكيب'
      : fmtInt(fart) + ' فارت';
  }

  function updateBar() {
    if (!curRegion) return;
    const list = itemsOf(curRegion);
    let tf = 0, ts = 0;
    list.forEach(x => { tf += x.fart; ts += skidOf(x.fart, x.it.std); });
    const bar = $('barTitle'), sub = $('barSub'), go = $('barGo');
    if (!list.length) {
      bar.textContent = 'مفيش أصناف';
      sub.textContent = 'اكتب الكميات قدام الأصناف';
      go.disabled = true;
    } else {
      bar.textContent = list.length + ' ' + pl(list.length, 'صنف', 'أصناف') + ' · ' + skidTxt(ts) + ' سكيب';
      sub.textContent = 'الإجمالي ' + fmt(tf) + ' فارت';
      go.disabled = false;
    }
  }

  /* ---------------- row input handling ---------------- */
  function setQty(code, raw) {
    const it = BY_CODE.get(code);
    if (!it || !curRegion) return;
    const o = order(curRegion);
    const v = parseFloat(String(raw).replace(/[^\d.]/g, ''));
    let fart = 0;
    if (isFinite(v) && v > 0) fart = unit === 'skid' ? v * (Number(it.std) || 0) : v;
    fart = Math.round(fart * 100) / 100;
    if (fart > 0) o.qty[code] = fart; else delete o.qty[code];
    save();
  }

  $('itemList').addEventListener('input', e => {
    const inp = e.target.closest('.qin');
    if (!inp) return;
    const row = inp.closest('.irow');
    const code = row.getAttribute('data-code');
    setQty(code, inp.value);
    const it = BY_CODE.get(code);
    const fart = Number(order(curRegion).qty[code]) || 0;
    row.classList.toggle('filled', fart > 0);
    row.querySelector('.conv').textContent = convText(fart, it);
    const bal = Number(it.bal) || 0;
    let overEl = row.querySelector('.over');
    const over = fart > 0 && bal > 0 && fart > bal;
    if (over && !overEl) {
      overEl = document.createElement('div');
      overEl.className = 'over';
      overEl.textContent = 'أكبر من المتاح';
      row.querySelector('.iqty').appendChild(overEl);
    } else if (!over && overEl) overEl.remove();
    updateBar();
  });
  $('itemList').addEventListener('click', e => {
    const clr = e.target.closest('.clr');
    if (!clr) return;
    const row = clr.closest('.irow');
    const code = row.getAttribute('data-code');
    const inp = row.querySelector('.qin');
    inp.value = '';
    setQty(code, '');
    row.classList.remove('filled');
    row.querySelector('.conv').textContent = '';
    const over = row.querySelector('.over');
    if (over) over.remove();
    updateBar();
    inp.focus();
  });
  $('itemList').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const inp = e.target.closest('.qin');
    if (!inp) return;
    e.preventDefault();
    const inputs = Array.from(document.querySelectorAll('#itemList .qin'));
    const i = inputs.indexOf(inp);
    if (i >= 0 && inputs[i + 1]) { inputs[i + 1].focus(); inputs[i + 1].select(); }
    else inp.blur();
  });

  /* ---------------- unit + filter ---------------- */
  function setUnit(u) {
    if (u === unit) return;
    unit = u; state.unit = u; save();
    $('uSkid').classList.toggle('on', u === 'skid');
    $('uFart').classList.toggle('on', u === 'fart');
    if (curRegion) renderShop();
  }
  $('uSkid').onclick = () => setUnit('skid');
  $('uFart').onclick = () => setUnit('fart');
  $('hideZero').onclick = () => {
    hideZero = !hideZero;
    $('hideZero').classList.toggle('on', hideZero);
    $('hideZero').textContent = hideZero ? 'إظهار غير المتوفر' : 'إخفاء غير المتوفر';
    if (curRegion) renderShop();
  };
  $('itemSearch').addEventListener('input', e => { itemFilter = e.target.value; renderShop(); });
  $('regionSearch').addEventListener('input', e => { regionFilter = e.target.value; renderRegions(); });
  $('regionList').addEventListener('click', e => {
    const btn = e.target.closest('[data-region]');
    if (!btn) return;
    curRegion = btn.getAttribute('data-region');
    state.lastRegion = curRegion; save();
    itemFilter = ''; $('itemSearch').value = '';
    renderTop(); renderShop();
  });
  $('regionBtn').onclick = () => { regionFilter = ''; $('regionSearch').value = ''; renderRegions(); show('viewRegion'); };
  $('newRegionBtn').onclick = () => { regionFilter = ''; $('regionSearch').value = ''; renderRegions(); show('viewRegion'); };

  /* ---------------- review ---------------- */
  function openReview(names) {
    previewNames = names;
    const one = names.length === 1 ? names[0] : null;
    const list = one ? itemsOf(one) : [];
    let tf = 0, ts = 0;
    list.forEach(x => { tf += x.fart; ts += skidOf(x.fart, x.it.std); });
    $('revTitle').textContent = one ? 'طلبية ' + one + ' اتسجلت' : 'الطلبيات (' + names.length + ' مناطق)';
    $('revSub').textContent = one
      ? list.length + ' ' + pl(list.length, 'صنف', 'أصناف') + ' · ' + fmt(tf) + ' فارت · ' + skidTxt(ts) + ' سكيب'
      : 'صفحة لكل منطقة عند الطباعة';
    const o = one ? order(one) : { officer: '', driver: '', car: '', time: '' };
    $('fOfficer').value = o.officer || '';
    $('fDriver').value = o.driver || '';
    $('fCar').value = o.car || '';
    $('fTime').value = o.time || '';
    const fields = document.querySelector('#viewReview .fields');
    fields.classList.toggle('hidden', !one);
    $('paperScale').innerHTML = names.map(sheetHTML).join('');
    show('viewReview');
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

  function bindField(id, key) {
    $(id).addEventListener('change', () => {
      if (!previewNames.length) return;
      const name = previewNames[0];
      const o = order(name);
      o[key] = $(id).value.trim();
      save();
      $('paperScale').innerHTML = previewNames.map(sheetHTML).join('');
      fitPreview();
    });
  }
  bindField('fOfficer', 'officer');
  bindField('fDriver', 'driver');
  bindField('fCar', 'car');
  bindField('fTime', 'time');

  $('barGo').onclick = () => {
    if (!curRegion || !itemsOf(curRegion).length) return;
    openReview([curRegion]);
  };
  $('backToEditBtn').onclick = () => { if (curRegion) renderShop(); };
  $('pdfBtn').onclick = () => {
    $('printRoot').innerHTML = previewNames.map(sheetHTML).join('');
    window.print();
  };
  $('xlsBtn').onclick = exportExcel;

  /* ---------------- print sheets ---------------- */
  function sheetHTML(name) {
    const o = order(name);
    const r = REGIONS.find(x => x.name === name) || {};
    const list = itemsOf(name);
    let tf = 0, ts = 0, nb = 0, np = 0;
    const rows = list.map((x, i) => {
      const it = x.it;
      const sk = skidOf(x.fart, it.std); tf += x.fart; ts += sk;
      if (it.type === 'bakery') nb++; else np++;
      return '<tr><td>' + (i + 1) + '</td><td class="code">' + esc(it.code) + '</td>' +
        '<td class="nm">' + esc(it.name) + '</td>' +
        '<td>' + fmt(x.fart) + '</td><td>' + skidTxt(sk) + '</td></tr>';
    }).join('');
    let mix;
    if (nb && np) mix = 'يوجد في هذه الشحنة بيكري وباستا';
    else if (nb) mix = 'يوجد في هذه الشحنة بيكري فقط';
    else mix = 'يوجد في هذه الشحنة باستا فقط';
    const counts = 'أصناف البيكري: ' + nb + ' · أصناف الباستا: ' + np + ' · الإجمالي: ' + list.length + ' صنف';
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
    const names = previewNames.length ? previewNames : regionNamesWithOrders();
    if (!names.length) return;
    const wb = XLSX.utils.book_new();
    const used = new Set();

    const sum = [[D.meta.company], ['توزيع منتجات اليوم — ' + ddmm(state.date)], [],
    ['المنطقة', 'عدد الأصناف', 'إجمالي فارت', 'إجمالي سكيب', 'مسؤول الشحن', 'السائق', 'رقم السيارة']];
    names.forEach(n => {
      const list = itemsOf(n); const o = order(n);
      let tf = 0, ts = 0;
      list.forEach(x => { tf += x.fart; ts += skidOf(x.fart, x.it.std); });
      sum.push([n, list.length, tf, Number(ts.toFixed(2)), o.officer || '', o.driver || '', o.car || '']);
    });
    const wsSum = XLSX.utils.aoa_to_sheet(sum);
    wsSum['!cols'] = [{ wch: 26 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 18 }, { wch: 18 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsSum, 'ملخص');

    const all = [[D.meta.company], ['المنطقة', 'كود الصنف', 'اسم الصنف', 'الكمية (فارت)', 'بالسكيب', 'STD', 'الرصيد المتاح']];
    names.forEach(n => {
      itemsOf(n).forEach(x => {
        all.push([n, x.it.code, x.it.name, x.fart, Number(skidOf(x.fart, x.it.std).toFixed(2)), x.it.std, x.it.bal]);
      });
    });
    const wsAll = XLSX.utils.aoa_to_sheet(all);
    wsAll['!cols'] = [{ wch: 24 }, { wch: 12 }, { wch: 52 }, { wch: 14 }, { wch: 11 }, { wch: 8 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsAll, 'كل الطلبيات');

    names.forEach(n => {
      const list = itemsOf(n); const o = order(n);
      const aoa = [[D.meta.company], ['المنطقة', n], ['تاريخ الشحن', ddmm(state.date), 'مسؤول الشحن', o.officer || '', 'السائق', o.driver || '', 'رقم السيارة', o.car || ''], [],
      ['ت', 'كود الصنف', 'اسم الصنف', 'الكمية (فارت)', 'بالسكيب', 'STD']];
      let tf = 0, ts = 0;
      list.forEach((x, i) => {
        const sk = skidOf(x.fart, x.it.std); tf += x.fart; ts += sk;
        aoa.push([i + 1, x.it.code, x.it.name, x.fart, Number(sk.toFixed(2)), x.it.std]);
      });
      aoa.push([], ['', '', 'الإجمالي', tf, Number(ts.toFixed(2)), '']);
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 52 }, { wch: 14 }, { wch: 11 }, { wch: 8 }];
      XLSX.utils.book_append_sheet(wb, ws, safeName(n, used));
    });

    XLSX.writeFile(wb, 'طلبيات المناطق ' + state.date + '.xlsx');
  }

  /* ---------------- all orders ---------------- */
  function renderOrders() {
    const names = regionNamesWithOrders();
    const body = $('ordersBody');
    if (!names.length) {
      body.innerHTML = '<div class="empty">مفيش طلبيات محفوظة لسه.</div>';
      show('viewOrders'); return;
    }
    let cards = '', grandF = 0, grandS = 0;
    names.forEach(n => {
      const list = itemsOf(n);
      let tf = 0, ts = 0;
      const lis = list.map(x => {
        const sk = skidOf(x.fart, x.it.std); tf += x.fart; ts += sk;
        return '<li><span class="n">' + esc(x.it.name) + '</span><span class="q">' + fmt(x.fart) + ' · ' + skidTxt(sk) + ' سكيب</span></li>';
      }).join('');
      grandF += tf; grandS += ts;
      cards += '<div class="ordcard" data-region="' + esc(n) + '">' +
        '<div class="hd"><div class="nm">' + esc(n) + '</div>' +
        '<div class="pill green">' + list.length + ' ' + pl(list.length, 'صنف', 'أصناف') + ' · ' + skidTxt(ts) + ' سكيب</div></div>' +
        '<ul class="items2">' + lis + '</ul>' +
        '<button class="btn ghost" data-open="' + esc(n) + '" style="margin-top:10px">فتح / تصدير</button>' +
        '<button class="btn grey" data-del="' + esc(n) + '" style="margin-top:8px">حذف الطلبية</button>' +
        '</div>';
    });
    body.innerHTML =
      '<div class="datebox"><label>تاريخ الطلبية</label><input type="date" id="orderDate" value="' + esc(state.date) + '"></div>' +
      cards +
      '<div class="totals"><div><div class="k">مناطق</div><div class="v">' + names.length + '</div></div>' +
      '<div><div class="k">إجمالي فارت</div><div class="v">' + fmt(grandF) + '</div></div>' +
      '<div><div class="k">إجمالي سكيب</div><div class="v">' + skidTxt(grandS) + '</div></div></div>' +
      '<button class="btn" id="pdfAllBtn">حفظ / طباعة PDF (كل المناطق)</button>' +
      '<button class="btn ghost" id="xlsAllBtn">تنزيل ملف Excel</button>';
    $('orderDate').onchange = e => { state.date = e.target.value || today(); save(); };
    $('pdfAllBtn').onclick = () => openReview(names);
    $('xlsAllBtn').onclick = () => { previewNames = names; exportExcel(); };
    body.querySelectorAll('[data-open]').forEach(b => {
      b.onclick = () => { const n = b.getAttribute('data-open'); curRegion = n; state.lastRegion = n; save(); openReview([n]); };
    });
    body.querySelectorAll('[data-del]').forEach(b => {
      b.onclick = () => {
        const n = b.getAttribute('data-del');
        if (confirm('حذف طلبية «' + n + '»؟')) { delete state.regions[n]; save(); renderOrders(); }
      };
    });
    show('viewOrders');
  }
  $('allOrdersBtn').onclick = renderOrders;
  $('allOrdersBtn2').onclick = renderOrders;

  /* ---------------- boot ---------------- */
  function boot() {
    $('fileDate').textContent = 'بيانات ملف ' + ddmm(D.meta.date) + ' — نسخة تجريبية';
    $('uSkid').classList.toggle('on', unit === 'skid');
    $('uFart').classList.toggle('on', unit === 'fart');
    renderTop();
    if (curRegion && REGIONS.some(r => r.name === curRegion)) renderShop();
    else { renderRegions(); show('viewRegion'); }
  }
  boot();
})();
