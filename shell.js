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
    { id: 'balances', href: 'balances.html', label: 'رفع ملف الأرصدة', roles: ['entry', 'admin'], icon: '<path d="M12 16V4m0 0L7 9m5-5 5 5M4 20h16"/>' },
    { id: 'inventory', href: 'inventory.html', label: 'الجرد', roles: ['entry', 'ship', 'admin'], icon: '<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/>' },
    { id: 'attendance', href: 'attendance.html', label: 'الحضور', roles: ['entry', 'ship', 'admin'], icon: '<path d="M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 20c0-3.3 3.6-5 8-5s8 1.7 8 5"/>' }
  ];

  function roleName(id) {
    var r = ROLES.filter(function (x) { return x.id === id; })[0];
    return r ? r.name : '';
  }

  /* ترتيب الخطوات — بيستخدمه زرار «رجوع خطوة» والمسار */
  var FLOW = ['balances', 'matrix', 'confirm', 'shipping', 'inventory', 'admin', 'report'];

  function pageLabel(id) {
    if (id === 'home') return 'الرئيسية';
    var p = PAGES.filter(function (x) { return x.id === id; })[0];
    return p ? p.label : '';
  }
  function prevPage(id) {
    var i = FLOW.indexOf(id);
    if (i <= 0) return 'home';
    return FLOW[i - 1];
  }
  function hrefOf(id) { return id === 'home' ? 'index.html' : (PAGES.filter(function (p) { return p.id === id; })[0] || {}).href; }

  /* مسار التنقّل: الرئيسية ‹ الخطوة السابقة ‹ الصفحة الحالية */
  function trail(activeId) {
    var sep = '<span>‹</span>';
    var out = ['<a href="index.html">الرئيسية</a>'];
    var i = FLOW.indexOf(activeId);
    if (i === -1) return out[0];
    var html = out[0];
    if (i > 0) {
      var pid = FLOW[i - 1];
      html += '<span class="pastwrap">' + sep + '<a class="past" href="' + hrefOf(pid) + '">' + pageLabel(pid) + '</a></span>';
    }
    html += sep + '<b class="cur">' + pageLabel(activeId) + '</b>';
    return html;
  }

  function nav(activeId) {
    var el = document.getElementById('pagenav');
    if (!el) return;
    currentPage = activeId;
    var role = UacStore.role();
    var prev = prevPage(activeId);
    var crumb = trail(activeId);

    var html = '<div class="navbar">' +
      '<a class="nb home" href="index.html" title="الرئيسية"><svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>الرئيسية</a>' +
      '<button type="button" class="nb back" id="navBack" title="رجوع خطوة"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>رجوع</button>' +
      '<div class="crumb" id="crumb">' + crumb + '</div>' +
      '<button type="button" class="nb pages" id="navPages"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>الصفحات</button>' +
      '<div class="navspacer"></div>';

    var authOn = !!(window.UacAuth && UacAuth.on());
    var prof = authOn ? UacAuth.profile() : null;
    if (role) {
      html += '<div class="rolechip">' + (prof && prof.full_name ? '<span>' + prof.full_name + '</span> · ' : 'الدور: ') +
        '<b>' + roleName(role) + '</b>' +
        (authOn
          ? '<button type="button" id="signOutBtn">خروج</button>'
          : '<button type="button" id="switchRole">تبديل</button>') + '</div>';
    }
    html += '<span class="syncchip" id="syncChip"></span>' + bellHtml();
    if (window.I18n) html += I18n.toggleHtml();
    html += '</div>';

    /* قائمة الصفحات (بتظهر بزرار «الصفحات») */
    html += '<div class="navmenu hidden" id="navMenu">' + PAGES.filter(function (p) {
      return !role || p.roles.indexOf(role) !== -1;
    }).map(function (p) {
      return '<a class="nm-item' + (p.id === activeId ? ' on' : '') + '" href="' + p.href + '">' +
        '<svg viewBox="0 0 24 24">' + p.icon + '</svg>' + p.label + '</a>';
    }).join('') + '</div>';

    el.innerHTML = html;
    try { document.body.setAttribute('data-page', activeId || ''); } catch (e) { }
    var cr = document.getElementById('crumb');
    if (cr) { try { cr.scrollLeft = cr.scrollWidth; } catch (e) { } }

    var sw = document.getElementById('switchRole');
    if (sw) sw.addEventListener('click', function () { showChooser(); });
    var so = document.getElementById('signOutBtn');
    if (so) so.addEventListener('click', function () { UacAuth.signOut(); });
    var bl = document.getElementById('bellBtn');
    if (bl) bl.addEventListener('click', openNotifs);
    var bk = document.getElementById('navBack');
    if (bk) bk.addEventListener('click', function () {
      if (window.history.length > 1 && document.referrer && document.referrer.indexOf(location.host) !== -1) history.back();
      else location.href = hrefOf(prev) || 'index.html';
    });
    var pm = document.getElementById('navPages');
    if (pm) pm.addEventListener('click', function () {
      var m = document.getElementById('navMenu');
      if (m) m.classList.toggle('hidden');
    });
    if (window.I18n) I18n.wireToggles();
    wireSync();
  }

  /* ---------------- الإشعارات ---------------- */
  function bellHtml() {
    var n = 0;
    try { n = UacStore.unreadCount(); } catch (e) { }
    return '<button type="button" class="bell' + (n ? ' has' : '') + '" id="bellBtn" title="الإشعارات">' +
      '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0-6 6v3l-2 4h16l-2-4V9a6 6 0 0 0-6-6z"/><path d="M9.5 19a2.5 2.5 0 0 0 5 0"/></svg>' +
      (n ? '<i>' + (n > 9 ? '9+' : n) + '</i>' : '') + '</button>';
  }
  function openNotifs() {
    var old = document.getElementById('notifPanel');
    if (old) { old.remove(); return; }
    var list = [];
    try { list = UacStore.notifs(); } catch (e) { }
    var me = UacStore.role();
    var mine = list.filter(function (n) { return n.to === me || n.to === 'all' || me === 'admin'; });
    var div = document.createElement('div');
    div.className = 'modal';
    div.id = 'notifPanel';
    var rows = mine.length ? mine.slice(0, 40).map(function (n) {
      var d = new Date(n.at), p = function (x) { return String(x).padStart(2, '0'); };
      var h = d.getHours(), ap = h >= 12 ? 'م' : 'ص'; h = h % 12; if (h === 0) h = 12;
      var to = { ship: 'الشحن', admin: 'الأدمن', entry: 'الإدخال', all: 'الكل' }[n.to] || n.to;
      return '<div class="nrow' + (n.unread ? ' unread' : '') + '">' +
        '<div class="nh"><span class="nto">إلى ' + to + '</span>' +
        '<span class="nt">' + p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' — ' + p(h) + ':' + p(d.getMinutes()) + ' ' + ap + '</span></div>' +
        '<div class="nx">' + n.text + '</div></div>';
    }).join('') : '<div class="muted" style="padding:14px">لا توجد إشعارات بعد. الإشعارات جوه التطبيق بس — مفيش أي إرسال تلقائي لأي حد.</div>';
    div.innerHTML = '<div class="modal-card" style="max-width:520px">' +
      '<div class="modal-hd"><h2>الإشعارات</h2><button type="button" class="modal-x" id="notifClose">×</button></div>' +
      '<div class="modal-bd" style="max-height:60vh;overflow:auto;padding:0">' + rows + '</div>' +
      '<div class="modal-ft"><span class="muted" style="flex:1;font-size:11.5px">تنبيهات بين الأدوار جوه التطبيق. مفيش إرسال أوتوماتيك.</span>' +
      '<button type="button" class="btn ghost" id="notifRead">تحديد الكل كمقروء</button></div></div>';
    document.body.appendChild(div);
    div.addEventListener('click', function (e) {
      if (e.target === div || e.target.id === 'notifClose') { div.remove(); nav(currentPage); return; }
      if (e.target.id === 'notifRead') { UacStore.markRead(); div.remove(); nav(currentPage); }
    });
  }

  /* ---------------- حالة الاتصال ---------------- */
  var currentPage = '';
  function wireSync() {
    var el = document.getElementById('syncChip');
    if (!el) return;
    el.onclick = function () {
      if (!window.UacCloud || !UacCloud.configured()) return;
      el.textContent = 'بيزامن…';
      UacCloud.sync(function () { paintSync(); });
    };
    paintSync();
  }
  function paintSync() {
    var el = document.getElementById('syncChip');
    if (!el || !window.UacCloud) return;
    var st = UacCloud.status();
    el.className = 'syncchip' + (st.on ? (st.err ? ' off' : ' on') : '');
    el.textContent = st.text + (st.pending ? ' · ' + st.pending + ' للرفع' : '');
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
  function hidePage() {
    Array.prototype.forEach.call(document.body.children, function (ch) {
      if (ch.tagName === 'SCRIPT' || ch.id === 'roleChooser' || ch.id === 'authGate') return;
      ch.style.visibility = 'hidden';
    });
  }
  function gate(kind) {
    hidePage();
    var old = document.getElementById('authGate');
    if (old) old.remove();
    var div = document.createElement('div');
    div.className = 'chooser';
    div.id = 'authGate';
    var inner = '';
    if (kind === 'anon') {
      inner = '<h2>الدخول بحساب جوجل</h2>' +
        '<p class="sub">التطبيق مربوط بقاعدة بيانات الشركة. سجّل بحساب جوجل، والدور بيتحدد من الإدارة.</p>' +
        '<div style="display:flex; justify-content:center"><button type="button" class="btn" id="googleBtn" style="min-height:46px;padding:12px 22px">' +
        '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#fff" d="M44.5 20H24v8.5h11.8C34.7 33.9 30.1 37 24 37c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.1 0 5.9 1.1 8.1 2.9l6.1-6.1C34.5 5.1 29.5 3 24 3 12.4 3 3 12.4 3 24s9.4 21 21 21c10.5 0 20-7.6 20-21 0-1.3-.2-2.7-.5-4z"/></svg>' +
        'الدخول بحساب جوجل</button></div>' +
        '<p class="sub" style="margin-top:16px;font-size:12px">مفيش حساب؟ اطلب من مسؤول النظام يضيفك.</p>';
    } else if (kind === 'pending') {
      inner = '<h2>حسابك مسجّل — بانتظار التفعيل</h2>' +
        '<p class="sub">دخلت بنجاح، لكن مسؤول النظام لسه محدّدش دورك. كلّم مسؤول النظام يفعّل حسابك.</p>' +
        '<div style="display:flex; gap:8px; justify-content:center"><button type="button" class="btn ghost" id="gateOut">خروج</button></div>';
    } else {
      inner = '<h2>جارٍ التحقق من الحساب…</h2><p class="sub">لحظة واحدة.</p>';
    }
    div.innerHTML = '<div class="chooser-in">' + inner + '</div>';
    document.body.appendChild(div);
    var g = document.getElementById('googleBtn');
    if (g) g.addEventListener('click', function () { UacAuth.signIn(); });
    var o = document.getElementById('gateOut');
    if (o) o.addEventListener('click', function () { UacAuth.signOut(); });
  }

  function require(activeId, allowed) {
    /* الدخول بحساب جوجل (بيتفعّل أول ما القاعدة تتظبط) */
    if (window.UacAuth && UacAuth.on()) {
      nav(activeId);
      if (!UacAuth.signedIn()) { gate('anon'); return ''; }
      var pr = UacAuth.profile();
      if (pr && pr.active) {
        if (UacStore.role() !== pr.role) UacStore.setRole(pr.role);
      } else {
        gate('loading');
        UacAuth.ready().then(function (st) {
          if (st.state === 'ok') { UacStore.setRole(st.profile.role); location.reload(); }
          else if (st.state === 'pending') gate('pending');
          else gate('anon');
        });
        return '';
      }
    }
    /* رابط مباشر بدور معيّن: matrix.html?role=admin — بيثبت الدور على الجهاز */
    try {
      if (!(window.UacAuth && UacAuth.on())) {
        var q = (location.search.match(/[?&]role=(entry|ship|admin)\b/) || [])[1];
        if (q && q !== UacStore.role()) UacStore.setRole(q);
      }
    } catch (e) { }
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
