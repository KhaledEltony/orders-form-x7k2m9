/* attendance.js — أسماء الفريق وحضور كل يوم */
(function () {
  'use strict';
  var U = window.UacStore;
  var ROLE = window.Shell ? Shell.require('attendance', ['entry', 'ship', 'admin']) : '';
  if (!ROLE) return;

  var TEAMS = { bakery: 'البيكري', pasta: 'الباستا والنودلز', other: 'إدارة / أخرى' };
  var STATES = [
    { k: 'present', l: 'حاضر' },
    { k: 'late', l: 'متأخر' },
    { k: 'absent', l: 'غائب' },
    { k: 'leave', l: 'إجازة' }
  ];
  var date = U.get().date || U.today();

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2600);
  }
  function nowTime() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function emps() { return U.employees(); }

  function renderKpis() {
    var a = U.attendance(date), c = { present: 0, late: 0, absent: 0, leave: 0, none: 0 };
    emps().forEach(function (e) {
      var st = (a[e.id] && a[e.id].state) || '';
      if (c[st] === undefined) c.none++; else c[st]++;
    });
    $('kpis').innerHTML =
      '<div class="kpi"><div class="n" style="color:var(--green)">' + c.present + '</div><div class="l">حاضر</div></div>' +
      '<div class="kpi"><div class="n" style="color:var(--amber)">' + c.late + '</div><div class="l">متأخر</div></div>' +
      '<div class="kpi"><div class="n" style="color:var(--red)">' + c.absent + '</div><div class="l">غائب</div></div>' +
      '<div class="kpi"><div class="n" style="color:var(--blue-2)">' + (c.leave + c.none) + '</div><div class="l">إجازة / لسه</div></div>';
  }

  function renderEmployees() {
    var list = emps();
    if (!list.length) {
      $('empRows').innerHTML = '<tr><td colspan="4" class="muted">مفيش أسماء لسه — ضيف أول اسم من فوق.</td></tr>';
      return;
    }
    $('empRows').innerHTML = list.map(function (e) {
      return '<tr data-emp="' + esc(e.id) + '">' +
        '<td class="nm">' + esc(e.name) + '</td>' +
        '<td class="tm">' + esc(TEAMS[e.team] || e.team || '—') + '</td>' +
        '<td class="tm">' + esc(e.note || '—') + '</td>' +
        '<td style="text-align:left"><button class="btn ghost sm" type="button" data-del="' + esc(e.id) + '">حذف</button></td>' +
        '</tr>';
    }).join('');
  }

  function renderAttendance() {
    var list = emps();
    $('attDate').textContent = '· ' + date;
    if (!list.length) {
      $('attRows').innerHTML = '<tr><td colspan="5" class="muted">ضيف أسماء الفريق الأول عشان تسجل الحضور.</td></tr>';
      return;
    }
    var a = U.attendance(date);
    $('attRows').innerHTML = list.map(function (e) {
      var rec = a[e.id] || {};
      var st = rec.state || '';
      return '<tr data-row="' + esc(e.id) + '">' +
        '<td><div class="nm">' + esc(e.name) + '</div><div class="tm">' + esc(TEAMS[e.team] || e.team || '') + '</div></td>' +
        '<td><div class="stbtns">' + STATES.map(function (s) {
          return '<button class="stb ' + (st === s.k ? 'on' : '') + '" type="button" data-st="' + s.k + '" data-emp="' + esc(e.id) + '">' + s.l + '</button>';
        }).join('') + '</div></td>' +
        '<td><input class="t" type="text" inputmode="numeric" data-in="' + esc(e.id) + '" value="' + esc(rec.in || '') + '" placeholder="--:--"></td>' +
        '<td><input class="t" type="text" inputmode="numeric" data-out="' + esc(e.id) + '" value="' + esc(rec.out || '') + '" placeholder="--:--"></td>' +
        '<td><input class="n" type="text" data-note="' + esc(e.id) + '" value="' + esc(rec.note || '') + '" placeholder="—"></td>' +
        '</tr>';
    }).join('');
  }

  $('addEmp').addEventListener('click', function () {
    var nm = ($('empName').value || '').trim();
    if (!nm) { toast('اكتب اسم الموظف'); return; }
    U.addEmployee(nm, $('empTeam').value, ($('empNote').value || '').trim());
    $('empName').value = ''; $('empNote').value = '';
    renderEmployees(); renderAttendance(); renderKpis();
    toast('اتضاف ' + nm);
  });
  $('empName').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('addEmp').click(); });

  $('empRows').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-del]') : null;
    if (!b) return;
    var id = b.getAttribute('data-del');
    var emp = emps().filter(function (x) { return x.id === id; })[0];
    if (!emp) return;
    if (!confirm('تحذف ' + emp.name + ' من الفريق؟ الحضور المسجل له قبل كده هيفضل في السجل.')) return;
    U.removeEmployee(id);
    renderEmployees(); renderAttendance(); renderKpis();
    toast('اتحذف من الفريق');
  });

  $('attRows').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-st]') : null;
    if (!b) return;
    var id = b.getAttribute('data-emp'), st = b.getAttribute('data-st');
    var rec = (U.attendance(date)[id] || {});
    var patch = { state: st };
    if ((st === 'present' || st === 'late') && !rec.in) patch.in = nowTime();
    U.setAttendance(date, id, patch);
    renderAttendance(); renderKpis();
  });

  $('attRows').addEventListener('input', function (e) {
    var el = e.target;
    if (!el || !el.getAttribute) return;
    var id = el.getAttribute('data-in') || el.getAttribute('data-out') || el.getAttribute('data-note');
    if (!id) return;
    var patch = {};
    if (el.hasAttribute('data-in')) patch.in = el.value.trim();
    else if (el.hasAttribute('data-out')) patch.out = el.value.trim();
    else patch.note = el.value.trim();
    U.setAttendance(date, id, patch);
    if (el.hasAttribute('data-note')) return;
    renderKpis();
  });

  $('allPresent').addEventListener('click', function () {
    var list = emps();
    if (!list.length) { toast('مفيش أسماء'); return; }
    if (!confirm('تحط كل الفريق «حاضر» لليوم ' + date + '؟')) return;
    var t = nowTime();
    list.forEach(function (e) {
      var rec = U.attendance(date)[e.id] || {};
      U.setAttendance(date, e.id, { state: 'present', in: rec.in || t });
    });
    renderAttendance(); renderKpis();
    toast('اتسجل الكل حاضر');
  });

  $('xlsBtn').addEventListener('click', function () {
    if (!window.XLSX) { toast('مكتبة الإكسل مش محمّلة'); return; }
    var a = U.attendance(date);
    var aoa = [['الاسم', 'الفريق', 'الحالة', 'من', 'إلى', 'ملاحظة', 'اليوم']];
    var lbl = {};
    STATES.forEach(function (s) { lbl[s.k] = s.l; });
    emps().forEach(function (e) {
      var r = a[e.id] || {};
      aoa.push([e.name, TEAMS[e.team] || e.team || '', lbl[r.state] || '', r.in || '', r.out || '', r.note || '', date]);
    });
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'حضور');
    XLSX.writeFile(wb, 'حضور-' + date + '.xlsx');
    toast('اتنزل ملف الحضور');
  });

  var dayInput = $('dayInput');
  dayInput.value = date;
  dayInput.addEventListener('change', function () {
    if (!dayInput.value) return;
    date = dayInput.value;
    renderAttendance(); renderKpis();
  });

  renderEmployees(); renderAttendance(); renderKpis();
})();
