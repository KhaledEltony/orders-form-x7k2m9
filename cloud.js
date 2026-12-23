/* ============================================================
   cloud.js — القاعدة المشتركة بين الأجهزة (اختياري)
   التطبيق بيشتغل عادي من غيرها (كل جهاز لوحده)، وأول ما الإعدادات
   تحت تتملى، كل الأجهزة بتشوف نفس الشغل.
   - مفيش أي بيانات هنا غير الرابط والمفتاح العام.
   - الشغل بيتحفظ محلي الأول، وبعدين يتبعت — فلو النت قطع ما يضيعش.
   - الإرسال بالترتيب: كل تغيير عملية صغيرة، والدمج آخر تعديل يكسب.
   ============================================================ */
(function () {
  var CFG = {
    kind: 'supabase',        // supabase | script | off
    url: '',                 // https://xxxxx.supabase.co   (أو رابط Apps Script)
    key: '',                 // المفتاح العام anon
    table: 'uac_ops',
    appKey: ''               // سر مشترك اختياري (هيدر x-uac-key)
  };
  window.UAC_CLOUD_CFG = CFG;

  var CURSOR_KEY = 'uac_cursor_v1';
  var SEED_KEY = 'uac_seeded_v1';
  var LAST_KEY = 'uac_sync_last_v1';
  var ERR_KEY = 'uac_sync_err_v1';
  var timer = null, running = false, pending = false;

  function U() { return window.UacStore; }
  function configured() {
    return CFG.kind !== 'off' && !!CFG.url && (CFG.kind === 'script' || !!CFG.key);
  }
  function cursor() { try { return Number(localStorage.getItem(CURSOR_KEY) || 0) || 0; } catch (e) { return 0; } }
  function setCursor(n) { try { localStorage.setItem(CURSOR_KEY, String(n || 0)); } catch (e) { } }
  function lastAt() { try { return localStorage.getItem(LAST_KEY) || ''; } catch (e) { return ''; } }
  function setLast() { try { localStorage.setItem(LAST_KEY, new Date().toISOString()); } catch (e) { } }
  function setErr(m) { try { m ? localStorage.setItem(ERR_KEY, m) : localStorage.removeItem(ERR_KEY); } catch (e) { } }
  function err() { try { return localStorage.getItem(ERR_KEY) || ''; } catch (e) { return ''; } }

  function headers(extra) {
    var h = { 'Content-Type': 'application/json' };
    if (CFG.kind === 'supabase') {
      /* لو المستخدم داخل بحساب جوجل، الطلبات بتمشي بتوكن الجلسة (RLS بيقرأ الدور منه) */
      var tok = '';
      try { var ss = window.UacAuth && UacAuth.session(); tok = (ss && ss.access_token) || ''; } catch (e) { }
      h['apikey'] = CFG.key;
      h['Authorization'] = 'Bearer ' + (tok || CFG.key);
    }
    if (CFG.appKey) h['x-uac-key'] = CFG.appKey;
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

  function rowOf(op) {
    return {
      id: op.id, at: op.at, day: op.day, region: op.region || '',
      field: op.field, key: op.key || '', val: op.val, prev: op.prev,
      role: op.role || '', dev: op.dev || '', module: op.module || ''
    };
  }

  /* ---------- إرسال ---------- */
  function push(done) {
    var S = U();
    var q = S.outbox();
    if (!q.length) { done && done(null, 0); return; }
    var batch = q.slice(0, 300);
    var url, opts;
    if (CFG.kind === 'script') {
      url = CFG.url;
      opts = { method: 'POST', headers: headers(), body: JSON.stringify({ ops: batch.map(rowOf) }) };
    } else {
      url = CFG.url.replace(/\/+$/, '') + '/rest/v1/' + CFG.table;
      opts = {
        method: 'POST',
        headers: headers({ 'Prefer': 'return=minimal,resolution=merge-duplicates' }),
        body: JSON.stringify(batch.map(rowOf))
      };
    }
    fetch(url, opts).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var sentIds = {};
      batch.forEach(function (o) { sentIds[o.id] = 1; });
      var rest = S.outbox().filter(function (o) { return !sentIds[o.id]; });
      S.saveOutbox(rest);
      setErr('');
      setLast();
      done && done(null, batch.length);
    }).catch(function (e) {
      setErr(String(e.message || e));
      done && done(e, 0);
    });
  }

  /* ---------- استلام ---------- */
  function pull(done) {
    var S = U();
    var url, opts;
    if (CFG.kind === 'script') {
      url = CFG.url + (CFG.url.indexOf('?') === -1 ? '?' : '&') + 'since=' + cursor();
      opts = { method: 'GET', headers: headers() };
    } else {
      url = CFG.url.replace(/\/+$/, '') + '/rest/v1/' + CFG.table +
        '?select=id,at,day,region,field,key,val,prev,role,dev,module,seq' +
        '&seq=gt.' + cursor() + '&order=seq.asc&limit=500';
      opts = { method: 'GET', headers: headers() };
    }
    fetch(url, opts).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (rows) {
      var list = Array.isArray(rows) ? rows : (rows && rows.ops) || [];
      var maxSeq = cursor();
      var changed = false;
      list.forEach(function (op) {
        if (op.seq && Number(op.seq) > maxSeq) maxSeq = Number(op.seq);
        if (S.applyRemote(op)) changed = true;
      });
      if (maxSeq > cursor()) setCursor(maxSeq);
      if (rows && rows.cursor && Number(rows.cursor) > maxSeq) setCursor(Number(rows.cursor));
      setErr('');
      setLast();
      if (changed) {
        /* الصفحة بتتحدث لو فيه تغيير جاي من جهاز تاني */
        window.dispatchEvent(new CustomEvent('uac:remote'));
      }
      done && done(null, list.length);
    }).catch(function (e) {
      setErr(String(e.message || e));
      done && done(e, 0);
    });
  }

  /* ---------- أول ربط: رفع الشغل القديم الموجود على الجهاز ---------- */
  function seed(done) {
    var S = U();
    var seeded = false;
    try { seeded = localStorage.getItem(SEED_KEY) === '1'; } catch (e) { }
    if (seeded) { done && done(); return; }
    var s = S.get();
    var ops = [];
    var at = new Date().toISOString();
    function add(day, region, field, key, val, prev) {
      ops.push({
        id: 'seed-' + day + '-' + field + '-' + (region || '') + '-' + (key || '') + '-' + Math.random().toString(36).slice(2, 6),
        at: at, day: day, region: region || '', field: field, key: key || '', val: val, prev: prev == null ? null : prev,
        role: S.role() || 'entry', dev: S.devId(), module: s.module || 'العبور'
      });
    }
    Object.keys(s.days || {}).forEach(function (dstr) {
      var d = s.days[dstr];
      (d.regions || []).forEach(function (r) { add(dstr, r, 'region', '', true, null); });
      Object.keys(d.qty || {}).forEach(function (r) {
        Object.keys(d.qty[r] || {}).forEach(function (c) { add(dstr, r, 'qty', c, d.qty[r][c], null); });
      });
      Object.keys(d.ship || {}).forEach(function (r) {
        Object.keys(d.ship[r] || {}).forEach(function (c) { add(dstr, r, 'ship', c, d.ship[r][c], null); });
      });
      Object.keys(d.status || {}).forEach(function (r) { add(dstr, r, 'status', '', d.status[r], null); });
      Object.keys(d.inv || {}).forEach(function (r) { add(dstr, r, 'inv', '', d.inv[r], null); });
      Object.keys(d.meta || {}).forEach(function (r) {
        Object.keys(d.meta[r] || {}).forEach(function (k) { add(dstr, r, 'meta', k, d.meta[r][k], null); });
      });
      if (d.lock) add(dstr, '', 'lock', '', d.lock, null);
    });
    (s.tickets || []).forEach(function (t) { add(t.day, t.region, 'ticket', t.id, t, null); });
    if (!ops.length) { try { localStorage.setItem(SEED_KEY, '1'); } catch (e) { } done && done(); return; }
    var q = S.outbox().concat(ops);
    S.saveOutbox(q);
    try { localStorage.setItem(SEED_KEY, '1'); } catch (e) { }
    done && done();
  }

  function sync(done) {
    if (!configured()) { done && done(); return; }
    if (running) { pending = true; return; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { done && done(); return; }
    running = true;
    push(function (e1) {
      if (e1) { running = false; done && done(e1); return; }
      pull(function (e2) {
        running = false;
        if (pending) { pending = false; schedule(800); }
        done && done(e2);
      });
    });
  }

  function schedule(ms) {
    if (!configured()) return;
    clearTimeout(timer);
    timer = setTimeout(function () { sync(); }, Math.max(400, ms || 1500));
  }

  function status() {
    var S = U();
    var pend = S ? S.outbox().length : 0;
    if (!configured()) return {
      on: false,
      text: pend ? ('محفوظ على الجهاز · ' + pend + ' تغيير في الانتظار') : 'بيانات هذا الجهاز فقط',
      pending: pend, last: lastAt(), err: ''
    };
    if (err()) return { on: true, text: 'تعذّر الاتصال — الشغل محفوظ وهيتابع', pending: pend, last: lastAt(), err: err() };
    var t = lastAt();
    var hm = '';
    if (t) {
      var d = new Date(t), p = function (n) { return String(n).padStart(2, '0'); };
      hm = p(d.getHours()) + ':' + p(d.getMinutes());
    }
    return {
      on: true, text: hm ? ('متصل · آخر مزامنة ' + hm) : 'متصل',
      pending: pend, last: t, err: ''
    };
  }

  function start() {
    if (!configured()) return;
    seed(function () { sync(); });
    setInterval(function () { sync(); }, 20000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) sync(); });
    window.addEventListener('online', function () { sync(); });
    window.addEventListener('focus', function () { schedule(500); });
  }

  window.UacCloud = {
    cfg: CFG, configured: configured, sync: sync, push: push, pull: pull, seed: seed,
    schedule: schedule, start: start, status: status, cursor: cursor
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
