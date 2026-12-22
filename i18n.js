/* ============================================================
   i18n.js — اللغة (عربي فصحى / English) والوضع الليلي
   - اللغة والثيم بيتحفظوا على الجهاز.
   - عربي = RTL · إنجليزي = LTR.
   - الترجمة بتشتغل على النصوص الظاهرة (text nodes) والـ placeholder/title،
     فأي نص عربي ليه مقابل في EN بيتحول، واللي ملوش مقابل بيفضل زي ما هو.
   ============================================================ */
(function () {
  var LK = 'uac_lang_v1', TK = 'uac_theme_v1';

  function ls(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function ss(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }

  /* ---------- الترجمة ---------- */
  var EN = window.UAC_EN || {};

  /* قواعد للنصوص المركّبة (فيها أسماء مناطق أو أرقام) */
  var RULES = [
    [/^تم تأكيد طلبية (.+) — وأُرسلت إلى الشحن$/, 'Order $1 confirmed — sent to shipping'],
    [/^أُرجعت إلى مسودة: (.+)$/, 'Back to draft: $1'],
    [/^لا توجد كميات في (.+) — أدخل الطلب أولًا$/, 'No quantities in $1 — enter the order first'],
    [/^تم تأكيد (\d+) منطقة(?: · (\d+) من دون كميات)?$/, function (m) {
      return m[2] ? (m[1] + ' region(s) confirmed · ' + m[2] + ' skipped (no quantities)') : (m[1] + ' region(s) confirmed');
    }],
    [/^لا توجد مناطق بها كميات للتأكيد$/, 'No regions with quantities to confirm'],
    [/^الطلبية (.+) (.*) — لا يوجد تعديل مباشر$/, 'Order $1 is $2 — no direct editing'],
    [/^الطلبية (.*) — لا يمكن إرجاعها إلى مسودة$/, 'Order is $1 — cannot return to draft'],
    [/^أُرسل طلب تعديل لـ (.+) — بانتظار موافقة المدير$/, 'Edit request sent for $1 — awaiting admin approval'],
    [/^اكتب المطلوب أو غيّر كمية أولًا$/, 'Write the request or change a quantity first'],
    [/^تم حفظ رابط فاتورة (.+)$/, 'Invoice link saved for $1'],
    [/^تم مسح رابط فاتورة (.+)$/, 'Invoice link cleared for $1'],
    [/^الشاحنة قيد التحميل الآن: (.+)$/, 'Truck now loading: $1'],
    [/^تم تعليم (.+) كـ«لم تصل»$/, '$1 marked as not arrived'],
    [/^أُرجعت إلى الانتظار: (.+)$/, 'Back to waiting: $1'],
    [/^تم شحن (.+) — ناقص (\d+) صنف$/, '$1 shipped — $2 item(s) short'],
    [/^تم شحن (.+) كاملة ✓$/, '$1 shipped in full ✓'],
    [/^تم تنفيذ التعديل على (.+)$/, 'Change applied to $1'],
    [/^تم رفض الطلب: (.+)$/, 'Ticket rejected: $1'],
    [/^الطلب غير مفتوح$/, 'Ticket is not open'],
    [/^تعليم «(.+)» كـ«لم تصل»؟$/, 'Mark "$1" as not arrived?'],
    [/^إرجاع «(.+)» إلى حالة «بانتظار التحميل»؟$/, 'Return "$1" to "Waiting to load"?'],
    [/^رابط فاتورة SAP لمنطقة (.+):$/, 'SAP invoice link for $1:'],
    [/^تم الانتقال إلى يوم (.+?)( — يوم جديد فارغ)?$/, function (m) { return 'Switched to ' + m[1] + (m[2] ? ' — new empty day' : ''); }],
    [/^مسح اختيار المناطق؟ الكميات المكتوبة ستبقى محفوظة\.$/, 'Clear the selected regions? Typed quantities stay saved.'],
    [/^(\d+) منطقة مختارة$/, '$1 region(s) selected'],
    [/^ابدأ الإدخال(?: \((\d+)\))?$/, function (m) { return m[1] ? ('Start entry (' + m[1] + ')') : 'Start entry'; }],
    [/^تأكيد الطلبيات (\d+) \/ (\d+)$/, 'Order confirmation $1 / $2'],
    [/^(\d+) صنف$/, '$1 item(s)'],
    [/^(\d+) صنف · ([\d,\.]+)$/, '$1 item(s) · $2'],
    [/^(\d+) صنف · ([\d,\.]+) فرط$/, '$1 item(s) · $2 fart'],
    [/^(\d+) صنف مُدخل · الإجمالي$/, '$1 item(s) filled · total'],
    [/^(\d+) منطقة في اليوم$/, '$1 region(s) today'],
    [/^(\d+) منطقة مطلوبة$/, '$1 region(s) ordered'],
    [/^· (\d+) مفتوح$/, '· $1 open'],
    [/^· (\d+) مفتوح$/, '· $1 open'],
    [/^(.+) · (\d+) منطقة في اليوم$/, '$1 · $2 region(s) today'],
    [/^(.+) · (\d+) منطقة مطلوبة · (\d+)% تنفيذ$/, '$1 · $2 region(s) ordered · $3% executed'],
    [/^(.+) — (بانتظار التحميل|قيد التحميل الآن|تم الشحن|لم تصل|مسودة)$/, function (m) {
      var st = { 'بانتظار التحميل': 'Waiting to load', 'قيد التحميل الآن': 'Loading now', 'تم الشحن': 'Shipped', 'لم تصل': 'Not arrived', 'مسودة': 'Draft' };
      return m[1] + ' — ' + (st[m[2]] || m[2]);
    }],
    [/^تم التأكيد (\d+:\d+) (ص|م|AM|PM)$/, 'Confirmed $1 $2'],
    [/^بدأ التحميل (\d+:\d+) (ص|م|AM|PM)$/, 'Loading started $1 $2'],
    [/^تم الشحن (\d+:\d+) (ص|م|AM|PM)$/, 'Shipped $1 $2'],
    [/^طُبع: (\d+:\d+) (ص|م|AM|PM)$/, 'Printed: $1 $2'],
    [/^يوم (\d+)\/(\d+) · (.+) · (.+)$/, function (m) {
      var k = { 'كمية': 'Quantity', 'إلغاء صنف': 'Remove item', 'كود خاطئ': 'Wrong code', 'أخرى': 'Other' };
      return 'Day ' + m[1] + '/' + m[2] + ' · ' + m[3] + ' · ' + (k[m[4]] || m[4]);
    }],
    [/^ناقص (\d+) صنف$/, '$1 item(s) short'],
    [/^\(المطلوب ([\d,\.]+)\)$/, '(ordered $1)'],
    [/^الرصيد من: (.+) · تعديل$/, 'Balance from: $1 · edit'],
    [/^ملف: (.+) · آخر تحديث (.+)$/, 'File: $1 · last update $2'],
    [/^تأكيد الطلبيات (\d+) \/ (\d+)$/, 'Order confirmation $1 / $2'],
    [/^لا توجد مناطق مختارة$/, 'No regions selected']
  ];

  function tr(s) {
    if (s == null) return s;
    var raw = String(s);
    var key = raw.trim();
    if (!key) return raw;
    if (Object.prototype.hasOwnProperty.call(EN, key)) return raw.replace(key, EN[key]);
    for (var i = 0; i < RULES.length; i++) {
      var m = key.match(RULES[i][0]);
      if (m) {
        var rep = RULES[i][1];
        var out = typeof rep === 'function' ? rep(m) : rep.replace(/\$(\d)/g, function (_, d) { return m[+d] == null ? '' : m[+d]; });
        return raw.replace(key, out);
      }
    }
    return raw;
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1 };
  function translateNode(node) {
    if (!node || SKIP[node.nodeName]) return;
    if (node.nodeType === 3) {
      var v = node.nodeValue;
      if (v && /[\u0600-\u06FF]/.test(v)) {
        var nv = tr(v);
        if (nv !== v) node.nodeValue = nv;
      }
      return;
    }
    if (node.nodeType !== 1) return;
    ['placeholder', 'title', 'aria-label', 'alt'].forEach(function (a) {
      var val = node.getAttribute && node.getAttribute(a);
      if (val && /[\u0600-\u06FF]/.test(val)) {
        var nv = tr(val);
        if (nv !== val) node.setAttribute(a, nv);
      }
    });
    for (var i = 0; i < node.childNodes.length; i++) translateNode(node.childNodes[i]);
  }

  var obs = null;
  function startObserver() {
    if (obs) return;
    obs = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') translateNode(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) translateNode(m.addedNodes[j]);
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- الثيم واللغة ---------- */
  function lang() { return ls(LK, 'ar'); }
  function theme() { return ls(TK, 'light'); }

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
  }
  function setTheme(t) { ss(TK, t); applyTheme(t); }
  function toggleTheme() { setTheme(theme() === 'dark' ? 'light' : 'dark'); }
  function setLang(l) {
    ss(LK, l);
    location.reload();
  }
  function toggleLang() { setLang(lang() === 'ar' ? 'en' : 'ar'); }

  /* أزرار التبديل (بتتحط في شريط التنقّل) */
  function toggleHtml() {
    var isEn = lang() === 'en', dark = theme() === 'dark';
    return '<button type="button" class="tgl" id="langTgl" title="Language">' +
      '<svg viewBox="0 0 24 24"><path d="M4 6h9M8.5 6v-2M11 6c0 4-3 7-7 8M6 9c1 2 3 4 6 5"/><path d="M13 20l4-10 4 10M14.5 17h5"/></svg>' +
      (isEn ? 'العربية' : 'English') + '</button>' +
      '<button type="button" class="tgl" id="themeTgl" title="Theme">' +
      (dark
        ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/></svg>') +
      '</button>';
  }

  function wireToggles() {
    var l = document.getElementById('langTgl');
    if (l) l.addEventListener('click', toggleLang);
    var t = document.getElementById('themeTgl');
    if (t) t.addEventListener('click', toggleTheme);
  }

  function boot() {
    var l = lang(), t = theme();
    document.documentElement.lang = l;
    document.documentElement.dir = (l === 'ar' ? 'rtl' : 'ltr');
    applyTheme(t);
    if (l === 'en') {
      translateNode(document.body);
      startObserver();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.I18n = {
    T: tr, lang: lang, setLang: setLang, toggleLang: toggleLang,
    theme: theme, setTheme: setTheme, toggleTheme: toggleTheme,
    toggleHtml: toggleHtml, wireToggles: wireToggles, boot: boot,
    isEn: function () { return lang() === 'en'; }
  };
})();
