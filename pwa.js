/* ============================================================
   pwa.js — تثبيت التطبيق + العمل بدون إنترنت
   - بيسجّل خدمة العمل (sw.js) فالصفحات تفتح من غير نت.
   - شريط علوي بيقول «بدون نت» وبيختفي أول ما الشبكة ترجع.
   - أول ما الشبكة ترجع بيبعت الشغل المعلّق (لو القاعدة المشتركة متظبطة).
   - بيقترح «تثبيت على الشاشة» على الموبايل.
   ============================================================ */
(function () {
  if (window.__uacPwa) return;
  window.__uacPwa = true;

  var BAR_ID = 'uacNetBar';
  var css = ''
    + '#uacNetBar{position:fixed;inset-inline:0;bottom:0;z-index:400;display:flex;align-items:center;gap:8px;'
    + 'padding:9px 14px;font:700 12.5px/1.4 Arial,"Segoe UI",Tahoma,sans-serif;'
    + 'background:#8a5300;color:#fff;box-shadow:0 -6px 20px rgba(0,0,0,.18);transform:translateY(120%);transition:transform .22s}'
    + '#uacNetBar.on{transform:translateY(0)}'
    + '#uacNetBar .ic{width:16px;height:16px;flex:none}'
    + '#uacNetBar .sp{flex:1}'
    + '#uacNetBar button{border:1px solid rgba(255,255,255,.5);background:transparent;color:#fff;border-radius:999px;'
    + 'padding:4px 10px;font:800 12px/1 Arial,sans-serif}'
    + '#uacNetBar.ok{background:#0f7b46}'
    + '#uacInstall{position:fixed;inset-inline-end:14px;bottom:calc(14px + var(--uac-lift,0px));z-index:398;display:none;align-items:center;gap:8px;'
    + 'border:0;border-radius:999px;padding:11px 16px;background:#1259c3;color:#fff;font:800 13px/1 Arial,sans-serif;'
    + 'box-shadow:0 10px 26px rgba(18,89,195,.34)}'
    + '#uacInstall.on{display:inline-flex}'
    + '#uacUpd{position:fixed;inset-inline-start:50%;transform:translateX(-50%);bottom:64px;z-index:401;display:none;'
    + 'align-items:center;gap:10px;border-radius:14px;padding:10px 14px;background:#12203a;color:#fff;'
    + 'font:700 12.5px/1.4 Arial,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.3)}'
    + '#uacUpd.on{display:flex}'
    + '#uacUpd button{border:0;border-radius:999px;padding:6px 12px;background:#fff;color:#12203a;font:800 12px/1 Arial,sans-serif}';

  /* زر «تثبيت التطبيق» ما يركبش على أي شريط سفلي ثابت (شريط التأكيد/البدء/بدون نت) */
  function liftInstall() {
    var btn = document.getElementById('uacInstall');
    if (!btn) return;
    var sel = ['.startbar', '.cb2', '#confirmBar', '#uacNetBar', '.addreg-foot'];
    var lift = 0;
    var vh = window.innerHeight || 0;
    sel.forEach(function (q) {
      Array.prototype.forEach.call(document.querySelectorAll(q), function (el) {
        var cs = getComputedStyle(el);
        if (cs.position !== 'fixed' && cs.position !== 'sticky') return;
        var r = el.getBoundingClientRect();
        if (!r.height || r.bottom < vh - 4) return;
        var overlap = Math.max(0, vh - r.top);
        if (overlap > lift) lift = overlap;
      });
    });
    document.documentElement.style.setProperty('--uac-lift', lift + 'px');
    /* لو الشريط بيغطي الشمال، نرفع الزر أكتر شوية ونصغّره على الموبايل */
    if (window.innerWidth <= 480) {
      btn.style.padding = '9px 13px';
      btn.style.fontSize = '12px';
    } else {
      btn.style.padding = '';
      btn.style.fontSize = '';
    }
  }

  function inject() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    var bar = document.createElement('div');
    bar.id = BAR_ID;
    bar.innerHTML = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 8a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/></svg>'
      + '<span id="uacNetTxt">بدون إنترنت — كل اللي بتكتبه محفوظ على الجهاز، وبيتبعت أول ما الشبكة ترجع.</span>'
      + '<span class="sp"></span><button type="button" id="uacNetTry">حاول تاني</button>';
    document.body.appendChild(bar);
    var ins = document.createElement('button');
    ins.id = 'uacInstall';
    ins.type = 'button';
    ins.innerHTML = 'تثبيت التطبيق على الشاشة';
    document.body.appendChild(ins);
    var upd = document.createElement('div');
    upd.id = 'uacUpd';
    upd.innerHTML = '<span>فيه نسخة جديدة من التطبيق.</span><button type="button" id="uacUpdGo">تحديث</button>';
    document.body.appendChild(upd);
    return { bar: bar, ins: ins, upd: upd };
  }

  function whenBody(fn) {
    if (document.body) fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  var el = null;
  function paint() {
    if (!el) return;
    var off = navigator.onLine === false;
    el.bar.className = off ? 'on' : '';
  }

  whenBody(function () {
    el = inject();
    paint();
    document.getElementById('uacNetTry').addEventListener('click', function () {
      if (navigator.onLine !== false) { paint(); }
      flush();
    });
    window.addEventListener('online', function () { paint(); flush(); });
    window.addEventListener('offline', paint);
    /* الإغلاق اليدوي للشريط مش مطلوب: بيختفي لوحده أول ما الشبكة ترجع */
  });

  function flush() {
    try {
      if (window.UacCloud && UacCloud.configured && UacCloud.configured()) UacCloud.sync();
    } catch (e) { }
    if (window.Shell && Shell.nav) { try { Shell.nav(document.body.getAttribute('data-page') || ''); } catch (e) { } }
  }

  /* ---------- تثبيت على الشاشة ---------- */
  var promptEvent = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    promptEvent = e;
    whenBody(function () {
      var b = document.getElementById('uacInstall');
      if (!b) return;
      b.classList.add('on');
      b.onclick = function () {
        b.classList.remove('on');
        try { promptEvent.prompt(); } catch (err) { }
        promptEvent = null;
      };
    });
  });
  window.addEventListener('appinstalled', function () {
    var b = document.getElementById('uacInstall');
    if (b) b.classList.remove('on');
  });

  /* ---------- خدمة العمل ---------- */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).then(function (reg) {
        function offer(worker) {
          if (!worker) return;
          whenBody(function () {
            var u = document.getElementById('uacUpd');
            if (!u) return;
            u.classList.add('on');
            document.getElementById('uacUpdGo').onclick = function () {
              worker.postMessage('SKIP_WAITING');
              setTimeout(function () { location.reload(); }, 350);
            };
          });
        }
        if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) offer(nw);
          });
        });
        /* فحص تحديث عند كل فتح للتطبيق */
        reg.update().catch(function () { });
      }).catch(function () { });
    });
  }

  /* مساحة التخزين: نطلب من المتصفح ما يمسحش بيانات الأوفلاين */
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
  } catch (e) { }

  window.UacPWA = { flush: flush };

  /* زر «تثبيت التطبيق» ما يركبش على أي شريط سفلي ثابت */
  window.addEventListener('resize', liftInstall);
  window.addEventListener('orientationchange', liftInstall);
  window.addEventListener('scroll', liftInstall, { passive: true });
  setInterval(liftInstall, 1500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', liftInstall);
  else liftInstall();
})();
