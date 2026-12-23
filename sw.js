/* ============================================================
   sw.js — خدمة العمل بدون إنترنت
   - بيحفظ نسخة من كل صفحات التطبيق وملفاته على الجهاز.
   - الصفحات: بيجرّب النت الأول (علشان آخر نسخة)، ولو النت قطع
     بيفتح النسخة المحفوظة على طول.
   - ملفات التصميم والبرمجة: بيجيبها من الكاش فورًا ويحدّثها في الخلفية.
   - طلبات قاعدة البيانات (Supabase) مش بتتخزن هنا خالص.
   ============================================================ */
var VER = '20270102-1';
var CACHE = 'uac-' + VER;
var SHELL = [
  './', './index.html', './matrix.html', './balances.html', './confirm.html',
  './admin.html', './shipping.html', './report.html',
  './ui.css', './uac-en.js', './i18n.js', './store.js', './cloud.js', './shell.js',
  './data.js', './matrix.js', './balances.js', './confirm.js', './admin.js',
  './shipping.js', './report.js', './xlsx.full.min.js', './pwa.js', './auth.js', './accounts.js',
  './inventory.html', './inventory.js', './attendance.html', './attendance.js', './settings.html', './settings.js', './search.js',
  './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () { });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (e) {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  if (e.data === 'CLEAR_CACHE') caches.keys().then(function (k) { k.forEach(function (x) { caches.delete(x); }); });
});

function put(req, res) {
  if (!res || !res.ok || res.type === 'opaque') return res;
  var copy = res.clone();
  caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () { });
  return res;
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;      /* قاعدة البيانات وغيرها: شبكة فقط */
  if (url.pathname.indexOf('/.git') !== -1) return;

  /* التنقّل بين الصفحات */
  if (req.mode === 'navigate') {
    e.respondWith((function () {
      var net = fetch(req).then(function (res) { return put(req, res); });
      var slow = new Promise(function (resolve) { setTimeout(resolve, 3500); });
      return Promise.race([
        net.catch(function () { return null; }),
        slow.then(function () { return null; })
      ]).then(function (res) {
        if (res) return res;
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          return net.then(function (r) { return r; }).catch(function () {
            return caches.match('./index.html').then(function (h) { return h || Response.error(); });
          });
        });
      });
    })());
    return;
  }

  /* الملفات */
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) { return put(req, res); }).catch(function () { return null; });
      return hit || net.then(function (r) { return r || Response.error(); });
    })
  );
});
