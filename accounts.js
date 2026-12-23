/* ============================================================
   accounts.js — شاشة الحسابات والصلاحيات (للأدمن)
   - بتشتغل بس لما الدخول بحساب جوجل يكون مفعّل.
   - أي حساب جديد بيتعمل inactive من نفسه (trigger في القاعدة)،
     والأدمن هنا بيفعّله ويحدد دوره.
   - كل التعديلات بتمشي على جدول profiles وRLS هو اللي بيحميها.
   ============================================================ */
(function () {
  var host = document.getElementById('accountsBox');
  if (!host) return;

  var ROLES = [
    { id: 'entry', name: 'إدخال الطلبيات' },
    { id: 'ship', name: 'تأكيد الشحن' },
    { id: 'admin', name: 'مدير النظام' }
  ];

  function cfg() { return window.UAC_CLOUD_CFG || {}; }
  function authOn() { return !!(window.UacAuth && UacAuth.on()); }
  function note(t) { host.innerHTML = '<div class="muted" style="padding:6px 2px">' + t + '</div>'; }

  function api(path, opts) {
    return UacAuth.token().then(function (t) {
      var o = opts || {};
      o.headers = Object.assign({
        apikey: cfg().key,
        Authorization: 'Bearer ' + t,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      }, o.headers || {});
      return fetch(String(cfg().url).replace(/\/+$/, '') + '/rest/v1/' + path, o);
    });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function load() {
    if (!authOn()) {
      note('شاشة الحسابات بتشتغل بعد تفعيل الدخول بحساب جوجل. دلوقتي كل جهاز بيختار دوره من الشاشة الأولى.');
      return;
    }
    var me = UacAuth.profile();
    if (!me || me.role !== 'admin') { host.innerHTML = ''; return; }
    note('جارٍ تحميل الحسابات…');
    api('profiles?select=id,full_name,role,active,created_at&order=created_at.asc').then(function (r) {
      return r.ok ? r.json() : Promise.reject(r.status);
    }).then(paint).catch(function (e) {
      note('تعذّر تحميل الحسابات (' + e + '). اتأكد إنك داخل بحساب أدمن.');
    });
  }

  function paint(rows) {
    if (!rows || !rows.length) { note('لا يوجد حسابات بعد. أول واحد يدخل بجوجل بيظهر هنا وبيفضل موقوف لحد ما تفعّله.'); return; }
    var html = '<table class="acct"><thead><tr><th>الاسم</th><th>الدور</th><th>الحالة</th><th></th></tr></thead><tbody>';
    rows.forEach(function (p) {
      html += '<tr data-id="' + p.id + '">' +
        '<td class="nm">' + esc(p.full_name || 'بدون اسم') + '<small>' + esc((p.id || '').slice(0, 8)) + '</small></td>' +
        '<td><select class="roleSel">' + ROLES.map(function (r) {
          return '<option value="' + r.id + '"' + (p.role === r.id ? ' selected' : '') + '>' + r.name + '</option>';
        }).join('') + '</select></td>' +
        '<td><span class="chip ' + (p.active ? 'green' : 'amber') + '">' + (p.active ? 'مفعّل' : 'موقوف') + '</span></td>' +
        '<td><button type="button" class="btn sm ' + (p.active ? 'ghost' : '') + '" data-act="' + (p.active ? 'off' : 'on') + '">' +
        (p.active ? 'إيقاف' : 'تفعيل') + '</button></td></tr>';
    });
    html += '</tbody></table>';
    host.innerHTML = html;

    host.querySelectorAll('tr[data-id]').forEach(function (tr) {
      var id = tr.getAttribute('data-id');
      tr.querySelector('.roleSel').addEventListener('change', function (e) {
        save(id, { role: e.target.value }, tr);
      });
      tr.querySelector('[data-act]').addEventListener('click', function (e) {
        var on = e.target.getAttribute('data-act') === 'on';
        save(id, { active: on }, tr);
      });
    });
  }

  function save(id, patch, tr) {
    tr.style.opacity = '.5';
    api('profiles?id=eq.' + id, { method: 'PATCH', body: JSON.stringify(patch) })
      .then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function () { load(); })
      .catch(function (e) {
        tr.style.opacity = '1';
        alert('تعذّر الحفظ (' + e + ')');
      });
  }

  load();
  window.UacAccounts = { reload: load };
})();
