/* ============================================================
   auth.js — الدخول بحساب جوجل + الدور من قاعدة البيانات
   - مفيش أي أداة خارجية: بيتكلم مع Supabase مباشرة (REST).
   - لو الإعدادات فاضية (UAC_CLOUD_CFG.url) الصفحات بتشتغل زي ما هي،
     والدخول بيتفعّل أول ما القاعدة تتظبط.
   - الدور بييجي من جدول profiles — مش من الجهاز.
   ============================================================ */
(function () {
  var SKEY = 'uac_session_v1';
  var PKEY = 'uac_profile_v1';

  function cfg() { return window.UAC_CLOUD_CFG || {}; }
  function on() { return cfg().kind === 'supabase' && !!cfg().url && !!cfg().key; }
  function url(p) { return String(cfg().url || '').replace(/\/+$/, '') + p; }

  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function write(k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) { } }

  function session() { return read(SKEY); }
  function profile() { return read(PKEY); }
  function signedIn() { var s = session(); return !!(s && s.access_token); }

  function setSession(s) {
    write(SKEY, s);
    if (s && s.user) write(PKEY, null);
  }
  function clear() { write(SKEY, null); write(PKEY, null); }

  /* ---------- استلام الرد من جوجل: #access_token=… ---------- */
  function takeHash() {
    if (!location.hash || location.hash.length < 8) return false;
    var h = new URLSearchParams(location.hash.slice(1));
    var at = h.get('access_token');
    if (!at) return false;
    var exp = Number(h.get('expires_in') || 3600);
    setSession({
      access_token: at,
      refresh_token: h.get('refresh_token') || '',
      expires_at: Date.now() + exp * 1000,
      user: null
    });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
    return true;
  }

  function signIn() {
    var back = location.origin + location.pathname + location.search;
    location.href = url('/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back));
  }

  function signOut() {
    var s = session();
    clear();
    if (s && s.access_token) {
      try {
        fetch(url('/auth/v1/logout'), {
          method: 'POST',
          headers: { apikey: cfg().key, Authorization: 'Bearer ' + s.access_token }
        });
      } catch (e) { }
    }
    location.href = 'index.html';
  }

  /* ---------- تجديد الجلسة ---------- */
  function refresh() {
    var s = session();
    if (!s || !s.refresh_token) return Promise.resolve(null);
    return fetch(url('/auth/v1/token?grant_type=refresh_token'), {
      method: 'POST',
      headers: { apikey: cfg().key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.access_token) { clear(); return null; }
      var nx = {
        access_token: j.access_token,
        refresh_token: j.refresh_token || s.refresh_token,
        expires_at: Date.now() + (Number(j.expires_in) || 3600) * 1000,
        user: j.user || null
      };
      setSession(nx);
      return nx;
    }).catch(function () { return null; });
  }

  /* توكن صالح للاستخدام في الطلبات */
  function token() {
    var s = session();
    if (!s) return Promise.resolve('');
    if (s.expires_at && s.expires_at - 60000 > Date.now()) return Promise.resolve(s.access_token);
    return refresh().then(function (n) { return n ? n.access_token : ''; });
  }

  /* ---------- بيانات المستخدم ودوره ---------- */
  function loadProfile() {
    return token().then(function (t) {
      if (!t) return null;
      return fetch(url('/rest/v1/profiles?select=id,full_name,role,active&id=eq.' + userOf(t)), {
        headers: { apikey: cfg().key, Authorization: 'Bearer ' + t }
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        var p = (rows && rows[0]) || null;
        write(PKEY, p);
        return p;
      }).catch(function () { return null; });
    });
  }

  function userOf(t) {
    try {
      var b = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      var j = JSON.parse(decodeURIComponent(escape(atob(b))));
      return j.sub || '';
    } catch (e) { return ''; }
  }

  function ready() {
    if (!on()) return Promise.resolve({ state: 'off' });
    if (takeHash()) { /* جلسة جديدة */ }
    if (!signedIn()) return Promise.resolve({ state: 'anon' });
    return loadProfile().then(function (p) {
      if (!p) return { state: 'anon' };
      if (!p.active) return { state: 'pending', profile: p };
      return { state: 'ok', profile: p };
    });
  }

  window.UacAuth = {
    on: on, session: session, profile: profile, signedIn: signedIn,
    signIn: signIn, signOut: signOut, token: token, ready: ready, refresh: refresh, loadProfile: loadProfile
  };
})();
