/* ============================================================
   learn.js — طبقة التعلّم البسيطة (مسار التجربة)
   - كل شحنة بتتحول «تم الشحن» بتتسجل: اليوم، المنطقة، وضع التحميل، الوحدات، الستاندارد
   - متوسط سعة الفرط = متوسط وحدات آخر ٣٠ يوم من رحلات الفرط المشحونة
   - الحد الأدنى للتعلّم ١٠ رحلات، وقبل كده يفضل الرقم اليدوي
   - خالد يقدر يثبّت رقم يدوي (Override) ويلغي التعلّم، ويرجّعه وقت ما يحب
   - مصدر كل رقم ظاهر: يدوي / متعلَّم من N رحلة / افتراضي
   ============================================================ */
(function () {
  'use strict';
  var TRIPS = 'uac_trips_v1';
  var CMODE = 'uac_capmode_v1';     /* {fart:'auto'|'manual', skip:'auto'|'manual'} */
  var SKIP_MANUAL = 'uac_truckstd_v1';
  var FART_MANUAL = 'uac_truckfart_v1';
  var FART_DEF = 5100, SKIP_DEF = 26, MIN_DAYS = 10, DAYS = 30;

  function num(k, d) { var v = 0; try { v = Number(localStorage.getItem(k)) || 0; } catch (e) { } return v > 0 ? v : d; }
  /* الرقم اليدوي: مفتاح مش موجود = الافتراضي، ومفتاح = 0 معناها المستخدم مسحه (مفيش رقم) */
  function manualVal(k, def) {
    try { var v = localStorage.getItem(k); if (v === null) return def; return Number(v) || 0; } catch (e) { return def; }
  }
  function modeState() {
    var o = { fart: 'auto', skip: 'auto' };
    try { var v = JSON.parse(localStorage.getItem(CMODE) || 'null'); if (v && typeof v === 'object') { o.fart = v.fart === 'manual' ? 'manual' : 'auto'; o.skip = v.skip === 'manual' ? 'manual' : 'auto'; } } catch (e) { }
    return o;
  }
  function setMode(which, m) {
    var o = modeState(); o[which] = (m === 'manual' ? 'manual' : 'auto');
    try { localStorage.setItem(CMODE, JSON.stringify(o)); } catch (e) { }
    return o;
  }
  function trips() {
    try { var a = JSON.parse(localStorage.getItem(TRIPS) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function saveTrips(a) { try { localStorage.setItem(TRIPS, JSON.stringify(a.slice(-600))); } catch (e) { } }

  /* تسجيل رحلة — مرة واحدة لكل (يوم + منطقة) */
  function logTrip(t) {
    if (!t || !t.day || !t.region) return false;
    var a = trips(), key = t.day + '|' + t.region;
    if (a.some(function (x) { return x.day + '|' + x.region === key; })) return false;
    a.push({
      day: t.day, region: t.region, mode: (t.mode === 'fart' ? 'fart' : 'skip'),
      units: Math.round(Number(t.units) || 0), std: Math.round((Number(t.std) || 0) * 100) / 100,
      items: t.items || [], at: new Date().toISOString()
    });
    saveTrips(a);
    return true;
  }

  function recent() {
    var cut = Date.now() - DAYS * 864e5;
    return trips().filter(function (t) {
      var ts = Date.parse(t.at || (t.day + 'T12:00:00'));
      return isFinite(ts) ? ts >= cut : true;
    });
  }

  /* متوسط الرحلات لوضع معيّن: الفرط بالوحدات، السكيب بالستاندارد */
  function avgFor(mode) {
    var w = recent().filter(function (t) { return (t.mode || 'skip') === mode; });
    w = w.filter(function (t) { return mode === 'fart' ? Number(t.units) > 0 : Number(t.std) > 0; });
    if (!w.length) return { n: 0, days: 0, avg: 0 };
    var sum = 0, seen = {};
    w.forEach(function (t) { sum += (mode === 'fart' ? Number(t.units) : Number(t.std)); seen[t.day] = 1; });
    return { n: w.length, days: Object.keys(seen).length, avg: sum / w.length };
  }

  /* الرقم النهائي + مصدره */
  function cap(mode) {
    var st = modeState(), a = avgFor(mode);
    var manual = manualVal(mode === 'fart' ? FART_MANUAL : SKIP_MANUAL, mode === 'fart' ? FART_DEF : SKIP_DEF);
    var label = (mode === 'fart' ? 'fart' : 'skip');
    if (st[label] === 'manual') return { value: manual, source: 'manual', n: a.n, days: a.days, avg: a.avg };
    if (a.days >= MIN_DAYS) return { value: Math.round(a.avg), source: 'learned', n: a.n, days: a.days, avg: a.avg };
    if (!manual) return { value: 0, source: 'unset', n: a.n, days: a.days, avg: a.avg };
    return { value: manual, source: (manual === (mode === 'fart' ? FART_DEF : SKIP_DEF) ? 'default' : 'manual'), n: a.n, days: a.days, avg: a.avg };
  }

  function setManual(mode, n) {
    var k = mode === 'fart' ? FART_MANUAL : SKIP_MANUAL;
    var v = Math.round(Number(n) || 0);
    try { if (v > 0) localStorage.setItem(k, String(v)); else localStorage.removeItem(k); } catch (e) { }
    setMode(mode, 'manual');
    return cap(mode);
  }
  function useLearned(mode) { setMode(mode, 'auto'); return cap(mode); }

  /* متوسط الوحدات لكل صنف من الرحلات (للاقتراح، مش بيتحفظ لوحده) */
  function itemAverages() {
    var map = {};
    recent().forEach(function (t) {
      (t.items || []).forEach(function (it) {
        var c = it[0], q = Number(it[1]) || 0;
        if (!c || !q) return;
        if (!map[c]) map[c] = { code: c, n: 0, sum: 0 };
        map[c].n++; map[c].sum += q;
      });
    });
    return Object.keys(map).map(function (c) { return { code: c, n: map[c].n, avg: map[c].sum / map[c].n }; });
  }

  window.UacLearn = {
    MIN_DAYS: MIN_DAYS, DAYS: DAYS,
    trips: trips, logTrip: logTrip, recent: recent, avgFor: avgFor,
    cap: cap, setManual: setManual, useLearned: useLearned, modeState: modeState, setMode: setMode,
    itemAverages: itemAverages,
    clear: function () { try { localStorage.removeItem(TRIPS); localStorage.removeItem(CMODE); } catch (e) { } }
  };
})();
