/* ============================================================
   shell.js — شريط التنقّل + الأدوار
   كل صفحة بتنادي Shell.require('<id الصفحة>') في الأول:
   لو مفيش دور مختار بتظهر شاشة اختيار الدور، ولو الدور مش مسموح
   ليه الصفحة دي بتظهر رسالة بسيطة.
   ============================================================ */
(function () {
  var ROLES = [
    {
      id: 'entry', name: 'إدخال الطلبيات',
      desc: 'يجهّز طلبيات المناطق ويعدّلها بحرية، وبعد التأكيد لا يوجد تعديل مباشر.',
      icon: '<path d="M4 5h16M4 12h10M4 19h7"/>'
    },
    {
      id: 'ship', name: 'تأكيد الشحن',
      desc: 'يرى الطلبيات المؤكدة فقط، ويحدّد الشاحنة قيد التحميل، ويؤكد الشحن.',
      icon: '<path d="M3 7h11v8H3zM14 10h4l3 3v2h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>'
    },
    {
      id: 'admin', name: 'مدير النظام',
      desc: 'يرى كل شيء: حالة الطلبيات وطلبات التعديل وتقرير آخر اليوم.',
      icon: '<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/>'
    }
  ];

  var PAGES = [
    { id: 'matrix', href: 'matrix.html', label: 'جدول الطلبيات', roles: ['entry', 'admin'], icon: '<path d="M4 5h16M4 12h16M4 19h16M9 3v18M15 3v18"/>' },
    { id: 'confirm', href: 'confirm.html', label: 'تأكيد الطلبيات (واحد واحد)', roles: ['entry', 'admin'], icon: '<path d="M5 13l4 4L19 7"/>' },
    { id: 'shipping', href: 'shipping.html', label: 'تأكيد الشحن', roles: ['ship', 'admin'], icon: '<path d="M3 7h11v8H3zM14 10h4l3 3v2h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>' },
    { id: 'admin', href: 'admin.html', label: 'لوحة الحالة', roles: ['admin'], icon: '<path d="M4 18V9M10 18V5M16 18v-6M22 18H2"/>' },
    { id: 'report', href: 'report.html', label: 'تقرير آخر اليوم', roles: ['admin'], icon: '<path d="M7 3h7l4 4v14H7zM14 3v5h5M10 12h6M10 16h6"/>' },
    { id: 'balances', href: 'balances.html', label: 'رفع ملف الأرصدة', roles: ['entry', 'admin'], icon: '<path d="M12 16V4m0 0L7 9m5-5 5 5M4 20h16"/>' }
  ];

  function roleName(id) {
    var r = ROLES.filter(function (x) { return x.id === id; })[0];
    return r ? r.name : '';
  }

  function nav(activeId) {
    var el = document.getElementById('pagenav');
    if (!el) return;
    var role = UacStore.role();
    var html = '<a class="pn" href="https://khaledeltony.github.io/morning-brief/">' +
      '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>الرئيسية</a>';
    PAGES.forEach(function (p) {
      if (role && p.roles.indexOf(role) === -1) return;
      html += '<a class="pn' + (p.id === activeId ? ' on' : '') + '" href="' + p.href + '">' +
        '<svg viewBox="0 0 24 24">' + p.icon + '</svg>' + p.label + '</a>';
    });
    html += '<div class="navspacer"></div>';
    if (role) {
      html += '<div class="rolechip">الدور: <b>' + roleName(role) + '</b>' +
        '<button type="button" id="switchRole">تبديل</button></div>';
    }
    if (window.I18n) html += I18n.toggleHtml();
    el.innerHTML = html;
    var sw = document.getElementById('switchRole');
    if (sw) sw.addEventListener('click', function () { showChooser(); });
    if (window.I18n) I18n.wireToggles();
  }

  function showChooser() {
    var old = document.getElementById('roleChooser');
    if (old) old.remove();
    var div = document.createElement('div');
    div.className = 'chooser';
    div.id = 'roleChooser';
    div.innerHTML = '<div class="chooser-in">' +
      '<h2>اختر دورك</h2>' +
      '<p class="sub">كل دور يرى العمل الخاص به فقط. يُحفظ الاختيار على هذا الجهاز، ويمكنك تغييره في أي وقت من الأعلى.</p>' +
      '<div class="rolegrid">' + ROLES.map(function (r) {
        return '<button type="button" class="rolecard" data-role="' + r.id + '">' +
          '<div class="ic"><svg viewBox="0 0 24 24">' + r.icon + '</svg></div>' +
          '<b>' + r.name + '</b><span>' + r.desc + '</span></button>';
      }).join('') + '</div>' +
      (window.I18n ? '<div style="display:flex; gap:8px; justify-content:center; margin-top:16px">' + I18n.toggleHtml() + '</div>' : '') +
      '</div>';
    document.body.appendChild(div);
    if (window.I18n) I18n.wireToggles();
    div.addEventListener('click', function (e) {
      var b = e.target.closest('[data-role]');
      if (!b) return;
      UacStore.setRole(b.getAttribute('data-role'));
      div.remove();
      location.reload();
    });
  }

  /* بيستخدمه كل صفحة: بيرجع الدور، أو بيوقف الصفحة لو مفيش دور/مش مسموح */
  function require(activeId, allowed) {
    var role = UacStore.role();
    if (!role) {
      Array.prototype.forEach.call(document.body.children, function (ch) {
        if (ch.tagName === 'SCRIPT' || ch.id === 'roleChooser') return;
        ch.style.visibility = 'hidden';
      });
      nav(activeId);
      showChooser();
      return '';
    }
    if (allowed && allowed.indexOf(role) === -1) {
      var w = document.querySelector('.wrap');
      if (!w) {
        w = document.createElement('div');
        w.className = 'wrap';
        var firstEl = document.body.querySelector('.topbar, .pagenav');
        if (firstEl) { firstEl.parentNode.insertBefore(w, firstEl.nextSibling); }
        else { document.body.appendChild(w); }
      }
      if (w) {
        w.innerHTML = '<div class="empty" style="margin-top:20px">هذه الصفحة ليست ضمن دور «' + roleName(role) +
          '».<br><br><button class="btn" id="goHome">اذهب إلى صفحتك</button></div>';
        var g = document.getElementById('goHome');
        if (g) g.addEventListener('click', function () {
          var first = PAGES.filter(function (p) { return p.roles.indexOf(role) !== -1; })[0];
          location.href = first ? first.href : 'matrix.html';
        });
      }
      nav(activeId);
      return '';
    }
    nav(activeId);
    return role;
  }

  window.Shell = { ROLES: ROLES, PAGES: PAGES, roleName: roleName, nav: nav, require: require, showChooser: showChooser };
})();
