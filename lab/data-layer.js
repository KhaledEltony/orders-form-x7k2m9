/* ============================================================
   data-layer.js — طبقة البيانات الواحدة (Data Layer)
   ------------------------------------------------------------
   الهدف: مصدر البيانات كله يتبدل من مكان واحد (MODE) من غير ما
   نلمس صفحات المراحل. النهاردة المصدر = التخزين المحلي على الجهاز،
   وبكره = جوجل شيت عن طريق Apps Script (مجاني) — بنفس الواجهة.

   الواجهة اللي أي مصدر لازم يطبّقها:
     load()            -> Promise<state>   يقرا الحالة كلها مرة واحدة
     save(state)       -> Promise<void>    يكتب الحالة كلها
     subscribe(fn)     -> unsubscribe      ينادي fn(state) لما يحصل تغيير
     health()          -> Promise<bool>    هل المصدر شغال

   ملاحظة مهمة: الملف ده مش بيمسك أي سلوك دلوقتي. التطبيق شغال
   زي ما هو على التخزين المحلي، والملف بيحدد نقطة التبديل بس.
   ============================================================ */
(function () {
  'use strict';

  var MODE = 'local';           /* 'local' | 'sheets'  ← نقطة التبديل الوحيدة */
  var KEY = 'uac_store_v2';     /* نفس مفتاح store.js */

  /* ---------- مصدر ١: التخزين المحلي ---------- */
  var LocalSource = {
    name: 'local',
    load: function () {
      return new Promise(function (res, rej) {
        try { res(JSON.parse(localStorage.getItem(KEY) || '{}')); }
        catch (e) { rej(e); }
      });
    },
    save: function (state) {
      return new Promise(function (res, rej) {
        try { localStorage.setItem(KEY, JSON.stringify(state)); res(); }
        catch (e) { rej(e); }
      });
    },
    subscribe: function (fn) {
      function on(e) {
        if (!e.key || e.key !== KEY) return;
        try { fn(JSON.parse(e.newValue || '{}')); } catch (err) { }
      }
      window.addEventListener('storage', on);
      return function () { window.removeEventListener('storage', on); };
    },
    health: function () {
      return new Promise(function (res) {
        try { localStorage.setItem('uac_probe_v1', '1'); localStorage.removeItem('uac_probe_v1'); res(true); }
        catch (e) { res(false); }
      });
    }
  };

  /* ---------- مصدر ٢: جوجل شيت (لسه مش متوصل — هيكل بس) ----------
     لما يبقى جاهز:
       - Apps Script Web App بيستقبل GET (اقرا) و POST (اكتب)
       - كل كتابة بتتبعت مع رقم إصدار (rev) عشان مايحصلش تعارض
       - subscribe = polling كل ١٥ ثانية (Apps Script مابيدعمش push)
  ---------------------------------------------------------------- */
  var SheetsSource = {
    name: 'sheets',
    endpoint: '',               /* رابط الـ Web App بعد النشر */
    load: function () { return Promise.reject(new Error('لسه مش متوصل')); },
    save: function () { return Promise.reject(new Error('لسه مش متوصل')); },
    subscribe: function () { return function () { }; },
    health: function () { return Promise.resolve(false); }
  };

  var SOURCES = { local: LocalSource, sheets: SheetsSource };
  function active() { return SOURCES[MODE] || LocalSource; }

  window.UacDataLayer = {
    get mode() { return MODE; },
    setMode: function (m) { if (SOURCES[m]) MODE = m; return MODE; },
    source: active,
    load: function () { return active().load(); },
    save: function (s) { return active().save(s); },
    subscribe: function (fn) { return active().subscribe(fn); },
    health: function () { return active().health(); },
    isReady: function () { return MODE === 'local'; }
  };
})();
