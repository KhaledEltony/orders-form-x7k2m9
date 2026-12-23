/* ============================================================
   search.js — طبقة البحث الواحدة لكل التطبيق
   قاعدة واحدة يستخدمها: جدول الطلبيات · الأرصدة · الجرد · الإعدادات.

   - تطبيع عربي صح: تشكيل، تطويل، همزات (أ إ آ ٱ)، ألف مقصورة (ى)،
     تاء مربوطة (ة)، واو/ياء مهموزة، ال التعريف في أول الكلمة.
   - المطابقة على الكلمات مش على أي حرف: الكلمة المطلوبة لازم تبدأ
     بها كلمة كاملة في الوصف (أو تبدأ بها بداية كود الصنف).
   - قاموس واحد موحّد (UAC_DICT): كلمة يكتبها المستخدم → بدائل بتظهر
     في أوصاف الأصناف. المصدر الوحيد للقاموس هو ملف dict.js — ممنوع
     كل صفحة تعمل قاموس لوحدها.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- التطبيع ---------- */
  var TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  var AR_DIG = /[\u0660-\u0669]/g;
  var FA_DIG = /[\u06F0-\u06F9]/g;

  function norm(s) {
    if (s === null || s === undefined) return '';
    var t = String(s).toLowerCase();
    t = t.replace(TASHKEEL, '');
    t = t.replace(AR_DIG, function (c) { return String(c.charCodeAt(0) - 0x0660); });
    t = t.replace(FA_DIG, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
    t = t.replace(/[أإآٱ]/g, 'ا').replace(/[ىئي]/g, 'ي').replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و').replace(/گ/g, 'ك').replace(/ژ/g, 'ز');
    t = t.replace(/[^\p{L}\p{N}]+/gu, ' ');
    /* شيل «ال» التعريف من أول كل كلمة (ومعاها لل/بال/كال) */
    t = t.split(' ').map(function (w) {
      if (w.length > 3) {
        if (w.indexOf('ال') === 0) w = w.slice(2);
        else if (w.indexOf('لل') === 0) w = w.slice(2);
      }
      return w;
    }).join(' ');
    return t.replace(/\s+/g, ' ').trim();
  }

  function words(s) {
    var n = norm(s);
    return n ? n.split(' ') : [];
  }

  /* ---------- القاموس الموحّد ---------- */
  function dict() {
    var d = window.UAC_DICT;
    return (d && typeof d === 'object') ? d : {};
  }
  /* بدائل الكلمة: هي نفسها + أي مدخلات قاموس بتشاور عليها */
  function alternatives(tok) {
    var out = [tok];
    var d = dict();
    Object.keys(d).forEach(function (k) {
      var key = norm(k);
      if (key !== tok) return;
      var vals = d[k];
      (Array.isArray(vals) ? vals : [vals]).forEach(function (v) {
        var nv = norm(v);
        if (nv && out.indexOf(nv) === -1) out.push(nv);
      });
    });
    return out;
  }

  /* كلمة في الوصف بتبدأ بالبديل؟ (مطابقة على حدود الكلمة) */
  function hasWord(wl, alt) {
    if (!alt) return false;
    for (var i = 0; i < wl.length; i++) {
      if (wl[i] === alt) return true;
      if (wl[i].indexOf(alt) === 0) return true;
    }
    return false;
  }

  /* البحث: كل كلمة في الاستعلام لازم تتحقق (AND)، والكود بيتطابق من أوله */
  function matches(query, name, code) {
    var q = words(query);
    if (!q.length) return true;
    var wl = words(name);
    var codeN = norm(code).replace(/\s+/g, '');
    for (var i = 0; i < q.length; i++) {
      var alts = alternatives(q[i]);
      var ok = false;
      for (var j = 0; j < alts.length && !ok; j++) {
        if (hasWord(wl, alts[j])) ok = true;
        else if (codeN && codeN.indexOf(alts[j]) === 0) ok = true;
        else if (codeN && codeN.indexOf(alts[j]) !== -1 && alts[j].length >= 3) ok = true;
      }
      if (!ok) return false;
    }
    return true;
  }

  /* فلترة قائمة أصناف [{code,name}] */
  function filterItems(items, query, nameOf) {
    var q = String(query || '').trim();
    if (!q) return items.slice();
    return items.filter(function (it) {
      var nm = nameOf ? nameOf(it) : (it.name || '');
      return matches(q, nm, it.code);
    });
  }

  window.UacSearch = {
    norm: norm, words: words, matches: matches, filterItems: filterItems,
    alternatives: alternatives, dict: dict
  };
})();
