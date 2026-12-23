/* settings.js — إعدادات الأصناف: الوصف وتقسيم التغليف وستاندرد الباليت */
(function () {
  'use strict';
  var U = window.UacStore;
  var ROLE = window.Shell ? Shell.require('settings', ['entry', 'ship', 'admin']) : 'admin';
  if (!ROLE) return;

  var D = window.DATA || { items: [] };
  var ITEMS = (D.items || []).slice();
  var $ = function (id) { return document.getElementById(id); };
  var search = '';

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
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 1800);
  }

  /* وصف الصنف: من الإعدادات، وإلا من ملف التوزيع */
  function nameOf(it) {
    var c = U.itemCfg(it.code);
    return c.name || it.name || '';
  }

  function render() {
    var q = norm(search);
    var list = ITEMS.filter(function (it) {
      if (!q) return true;
      if (window.UacSearch) return UacSearch.matches(search, nameOf(it), it.code);
      return norm(it.code).indexOf(q) !== -1 || norm(nameOf(it)).indexOf(q) !== -1;
    });
    $('cnt').textContent = '· ' + list.length + ' من ' + ITEMS.length;
    $('rows').innerHTML = list.map(function (it) {
      var c = U.itemCfg(it.code);
      var per = c.perDisplay != null ? c.perDisplay : '';
      var dps = c.dispPerShrink != null ? c.dispPerShrink : '';
      var pal = c.palletStd != null ? c.palletStd : (it.std != null ? it.std : '');
      var perShrink = (Number(per) > 0 && Number(dps) > 0) ? (Number(per) * Number(dps)) : 0;
      return '<tr data-code="' + esc(it.code) + '">' +
        '<td class="cd">' + esc(it.code) + '</td>' +
        '<td><input data-f="name" type="text" value="' + esc(nameOf(it)) + '"></td>' +
        '<td><input data-f="perDisplay" class="num" type="text" inputmode="numeric" value="' + esc(per) + '" placeholder="—"></td>' +
        '<td><input data-f="dispPerShrink" class="num" type="text" inputmode="numeric" value="' + esc(dps) + '" placeholder="—"></td>' +
        '<td><input data-f="palletStd" class="num" type="text" inputmode="numeric" value="' + esc(pal) + '" placeholder="—"></td>' +
        '<td class="hint">' + (perShrink ? perShrink + ' وحدة' : 'لسه مش متظبط') + '</td>' +
        '</tr>';
    }).join('');
    renderCalc();
  }

  $('rows').addEventListener('input', function (e) {
    var inp = e.target;
    if (!inp || !inp.getAttribute) return;
    var f = inp.getAttribute('data-f');
    if (!f) return;
    var tr = inp.closest('tr');
    var code = tr.getAttribute('data-code');
    var patch = {};
    if (f === 'name') {
      patch.name = inp.value;
    } else {
      var v = inp.value.replace(/[^\d]/g, '');
      patch[f] = v === '' ? null : Number(v);
      var per = f === 'perDisplay' ? Number(v) : Number(tr.querySelector('[data-f="perDisplay"]').value);
      var dps = f === 'dispPerShrink' ? Number(v) : Number(tr.querySelector('[data-f="dispPerShrink"]').value);
      var cell = tr.lastElementChild;
      cell.textContent = (per > 0 && dps > 0) ? (per * dps) + ' وحدة' : 'لسه مش متظبط';
    }
    U.setItemCfg(code, patch);
    toast('اتحفظ');
    renderCalc();
  });
  $('search').addEventListener('input', function () { search = this.value; render(); });

  /* حاسبة التفكيك */
  function renderCalc() {
    var sel = $('calcItem');
    var cur = sel.value;
    sel.innerHTML = ITEMS.map(function (it) {
      return '<option value="' + esc(it.code) + '">' + esc(it.code) + ' — ' + esc(nameOf(it).slice(0, 42)) + '</option>';
    }).join('');
    if (cur) sel.value = cur;
    calc();
  }
  function calc() {
    var code = $('calcItem').value;
    var qty = Number(String($('calcQty').value || '').replace(/[^\d]/g, '')) || 0;
    if (!code || !qty) { $('calcRes').textContent = '—'; return; }
    var b = U.breakdown(code, qty);
    var p = U.packOf(code);
    if (!p.perDisplay || !p.dispPerShrink) {
      $('calcRes').textContent = 'ظبط «وحدات في الديسبلاي» و«ديسبلاي في الشرينكة» الأول';
      return;
    }
    var txt = qty + ' فرط = ' + b.text + '  (الشرينكة ' + b.perShrink + ' وحدة · الديسبلاي ' + p.perDisplay + ' وحدة)';
    if (!b.ok) txt += '  — فيه ' + b.units + ' وحدة مش مكملة ديسبلاي';
    $('calcRes').textContent = txt;
  }
  $('calcItem').addEventListener('change', calc);
  $('calcQty').addEventListener('input', calc);

  /* قراءة تقسيم التغليف من وصف الصنف:
     «( 4+1 ) قطعة * 12 حزمة» → الديسبلاي 5 وحدات، والشرينكة 12 ديسبلاي */
  function parseName(name) {
    var out = {};
    var s = String(name || '');
    var plus = s.match(/\(\s*(\d+)\s*\+\s*(\d+)\s*\)/);
    if (plus) out.perDisplay = Number(plus[1]) + Number(plus[2]);
    var pack = s.match(/(\d+)\s*(?:حزمة|حزمه|شرينكة|شرنكة|شرنك|حزمة|pcs|piece)/i);
    if (pack) out.dispPerShrink = Number(pack[1]);
    if (!plus) {
      var one = s.match(/(?:عدد|في)\s*(\d+)\s*(?:في القطعة|بالقطعة)/);
      if (one) out.perDisplay = Number(one[1]);
    }
    return out;
  }
  $('parseBtn').addEventListener('click', function () {
    var n = 0;
    ITEMS.forEach(function (it) {
      var cur = U.itemCfg(it.code);
      var got = parseName(it.name);
      var patch = {};
      if (got.perDisplay && !cur.perDisplay) patch.perDisplay = got.perDisplay;
      if (got.dispPerShrink && !cur.dispPerShrink) patch.dispPerShrink = got.dispPerShrink;
      if (Object.keys(patch).length) { U.setItemCfg(it.code, patch); n++; }
    });
    render();
    toast(n ? ('اتقرأ التقسيم لـ ' + n + ' صنف — راجعه وعدّل اللي مش مظبوط') : 'مفيش أرقام واضحة في الأوصاف' + ' (أو التقسيم متظبط بالفعل)');
  });

  render();
})();
