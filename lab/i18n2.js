/* ============================================================
   i18n2.js — تبديل اللغة الفوري (عربي فصحى ↔ English) بدون إعادة تحميل
   - بيترجم النصوص الظاهرة في الصفحة (بما فيها اللي بتترسم بالجافاسكريبت)
   - بيقلب اتجاه الصفحة RTL/LTR
   - بيحفظ الاختيار في uac_lang_v1
   ============================================================ */
(function () {
  'use strict';
  var KEY = 'uac_lang_v1';
  var DICT = {
    /* ---- الهيدر + شاشة الإعدادات (صفوف موبايل) ---- */
    'كل الصلاحيات': 'All permissions',
    'شاشته بس': 'their screens only',
    'أدمن': 'Admin',
    'أمين مخزن': 'Storekeeper',
    'مسؤول شحن': 'Shipping officer',
    'مدير': 'Manager',
    'مستخدم': 'User',
    'دايمًا': 'Always',
    'عربي': 'Arabic',
    'بعد التحميل': 'After loading',
    'متوقع': 'Expected',
    'الصلاحيات': 'Permissions',
    'مين يشوف إيه ويعمل إيه': 'Who sees what and does what',
    'الستاندرد والقيم': 'Standards and values',
    'سعر الصنف وستاندرد الباليت والشرينكة': 'Item price, pallet standard and shrink',
    'المناطق': 'Regions',
    'كل منطقة: مجمع ولا وكيل': 'Each region: complex or agent',
    'سعة السيارة': 'Truck capacity',
    'السعة بالستاندرد (افتراضي ٢٦)': 'Capacity in standards (default 26)',
    'امسح وابدأ من الأول': 'Clear and start over',
    'نوع المناطق': 'Region type',
    /* ---- سعة الشاحنة ووضع التحميل (المرحلة ٥) ---- */
    /* ---- التعلّم (سعة الشاحنة) ---- */
    'عدد السكيب': 'Skid count',
    'اكتب عدد السكيب، أو كلمة فرط': 'Type the skid count, or the word loose',
    'رقم = سكيب · كلمة فرط = تحميل فرط': 'A number means skids · the word loose means a loose load',
    'العربيات': 'Trucks',
    'إجمالي': 'Total',
    'مفيش شحنات مؤكدة النهارده': 'No confirmed shipments today',
    'متعلّم من': 'Learned from',
    'يوم': 'days',
    'رحلة': 'trips',
    'يدوي': 'Manual',
    'افتراضي': 'Default',
    'ثبّت يدوي': 'Keep manual',
    'استخدم المتعلّم': 'Use learned',
    'بقى على المتعلّم': 'Now using the learned value',
    'اتثبّت يدوي': 'Fixed as manual',
    'وحدة': 'units',
    'قربت من الحد': 'close to the limit',
    'تجاوزت الحد': 'over the limit',
    'وضع التحميل': 'Load mode',
    'سكيب': 'Skids',
    'الشحنة': 'Load',
    'السعة': 'Capacity',
    'سعة الفرط': 'Loose-units capacity',
    'حدد سعة الفرط في الإعدادات': 'Set the loose-units capacity in settings',
    'تجاوزت السعة': 'over capacity',
    'قربت من السعة': 'close to capacity',
    'فتح الإعدادات': 'Open settings',
    'سعة السيارة بالسكيب (ستاندرد)': 'Truck capacity with skids (standards)',
    'سعة السيارة بالفرط (من غير سكيب)': 'Truck capacity loose (no skids)',
    'بالسكيب (افتراضي ٢٦) وبالفرط': 'With skids (default 26) and loose',
    'السكيب بياخد مساحة الهوا، فالعربية بالفرط بتشيل أكتر. الوحدة مختلفة: السكيب بالستاندارد (افتراضي ٢٦ ستاندرد)، والفرط بالوحدة (افتراضي ٥١٠٠ وحدة، والعدد بيوصل من ٥٠٠٠ لـ ٥٢٠٠). في المرحلة ٥ بتختار وضع التحميل، والعداد بيتحسب بالوحدة المناسبة: سكيب ← تنبيه عند ٩٠٪ من السعة، فرط ← تنبيه أصفر عند ٥٠٠٠ وحمر عند ٥٢٠٠. لو مسحت رقم الفرط مفيش تنبيه غلط، بيقولك «حدد سعة الفرط في الإعدادات». تنبيه بس — مش بيمنع الإدخال.':
      'Skids take up air space, so a loose load carries more. The unit differs: skids are counted in standards (default 26 standards), loose loads in units (default 5,100 units, typically 5,000 to 5,200). Stage 5 lets you pick the load mode and the counter follows that unit: skids warn at 90% of capacity, loose loads warn yellow at 5,000 and red at 5,200. If you clear the loose number there is no false warning, it just says "Set the loose-units capacity in settings". A warning only, it does not block entry.',
    'السكيب بياخد مساحة الهوا، فالعربية بالفرط بتشيل أكتر. الستاندرد = عدد الفرط في الستاندرد الواحد لكل صنف (افتراضي ٢٦ ستاندرد). في المرحلة ٥ بتختار وضع التحميل: سكيب ولا فرط، والعداد وتنبيه الـ٩٠٪ بيتحسبوا على الرقم المختار. خانة الفرط فاضية لحد ما تبعت الرقم — وطول ما هي فاضية مفيش تنبيه غلط، بيقولك «حدد سعة الفرط في الإعدادات». تنبيه بس — مش بيمنع الإدخال.':
      'Skids take up air space, so a loose load carries more. Stage 5 lets you pick the load mode and the counter follows that number.',
    'نوع المنطقة': 'Region type',
    'النوع بيحدد التابات والفلترة في كل التطبيق.': 'The type sets the tabs and filtering across the whole app.',
    'هيتم مسح كل المحفوظ على الجهاز: المراحل، المناطق المختارة، الأرصدة، الإعدادات، أنواع المناطق. مفيش رجوع بعد المسح.':
      'This clears everything saved on this device: stages, picked regions, stock, settings and region types. It cannot be undone.',
    'اللي مش متعلّم له بيختفي خالص من شاشته. خالد دايمًا شايف كل حاجة.':
      'Anything not ticked disappears from their screens. Khaled always sees everything.',
    'الستاندرد = عدد الفرط في الستاندرد الواحد لكل صنف. الرقم ده بيستخدم في تنبيه المرحلة ٣ لما الشحنة توصل ٩٠٪ من السعة (٢٦ ستاندرد ← التنبيه عند ٢٣٫٤). تنبيه بس — مش بيمنع الإدخال.':
      'A standard is how many units one standard holds for an item. Stage 3 warns you when the load reaches 90% of capacity (26 standards gives a warning at 23.4). A warning only, it does not block entry.',
    /* ---- الشريط العلوي والمراحل ---- */
    'نموذج الطلبيات — العبور': 'Order Form — Al-Obour',
    /* ---- جُمل كاملة (الاستبدال كلمة بكلمة بيكسر الجملة) ---- */
    'ارفع شيت الستوك — بيتقرأ مرة واحدة وبيتحفظ على الجهاز': 'Upload the stock sheet — it is read once and kept on this device',
    'بتفتح بعد ما تخلّص «رفع الأرصدة»': 'Opens after you finish "Upload stock"',
    'بتفتح بعد ما تخلّص «اختيار المناطق»': 'Opens after you finish "Pick regions"',
    'بتفتح بعد ما تخلّص «إدخال الكميات»': 'Opens after you finish "Enter quantities"',
    'بتفتح بعد ما تخلّص «تأكيد الطلبيات»': 'Opens after you finish "Confirm orders"',
    'بتفتح بعد ما تخلّص «تأكيد الشحن»': 'Opens after you finish "Confirm shipping"',
    'بتفتح بعد ما تخلّص «تقرير آخر اليوم»': 'Opens after you finish "End-of-day report"',
    'مقفولة': 'Locked',
    'قيد التنفيذ': 'In progress',
    'لسه': 'Not started',
    'عرض شيت الأرصدة': 'View stock sheet',
    'اختار ملف الأرصدة (Excel)': 'Choose the stock file (Excel)',
    'ابحث بالكود أو باسم الصنف...': 'Search by code or item name...',
    'تمام، كمّل لاختيار المناطق ›': 'Done, continue to regions ›',
    'خلصت، المرحلة اللي بعدها ›': 'Done, next stage ›',
    'تأكيد وكمّل للكميات ›': 'Confirm and continue to quantities ›',
    'المرحلة دي بتفتح بعد اللي قبلها': 'This stage opens after the previous one',
    'المرحلة دي لسه مقفولة': 'This stage is still locked',
    /* ---- صفحة تأكيد الطلبيات ---- */
    'لسه مفيش طلبية مؤكدة.': 'No confirmed orders yet.',
    'مافيش طلبيات في اليوم ده. ارجع للمرحلة ٣ «إدخال الكميات» واكتب كميات المناطق الأول.':
      'No orders for this day. Go back to stage 3 "Enter quantities" and enter the region quantities first.',
    'لما الأصناف والكميات تبقى مظبوطة، اضغط «تأكيد» على الطلبية. الطلبية المؤكدة بتتحول للأخضر وبتتفتح للمرحلة اللي بعدها.':
      'When items and quantities look right, press "Confirm" on the order. A confirmed order turns green and opens the next stage.',
    'اختار الطلبية': 'Pick an order',
    'عدّل أصناف الطلبية': 'Edit order items',
    'أكّد الطلبية': 'Confirm the order',
    'راجع قبل ما تكمّل': 'Review before moving on',
    'تعديل الطلبية': 'Edit order',
    'حفظ التعديل': 'Save changes',
    'كل صف = طلبية لمنطقة واحدة. الرقم اللي جانبه عدد الأصناف، واللي بعده إجمالي الفرط. اختار الطلبية اللي عايز تعدّلها.':
      'Each row is one region order. The number shows item count and total units. Pick the order you want to edit.',
    'السطر ده بيجمع لك الصورة: كام طلبية، كام صنف، وكام فرط في اليوم كله.':
      'This line sums it up: how many orders, how many items, and total units for the day.',
    'مشروع العبور': 'Al-Obour project',
    /* ---- مركز القيادة + السجل ---- */
    'مركز القيادة': 'Command center',
    'سجل التعديلات': 'Change log',
    'طلبية محتاجة تدخل': 'Order needs attention',
    'نقص مخزون': 'Stock shortage',
    'خطأ شحن': 'Shipping problem',
    'اتعدلت بعد التأكيد': 'Edited after confirmation',
    'اتعدلت كمياتها بعد التأكيد — راجعها واتأكد تاني': 'Its quantities changed after confirmation — review and confirm again',
    'راجع الطلبية': 'Review order',
    'مفيش طلبيات اتعدلت بعد التأكيد.': 'No orders edited after confirmation.',
    'ناقص قبل البدء': 'Missing before start',
    'مفيش طلبيات مستنية تأكيد.': 'No orders waiting for confirmation.',
    'مفيش نقص مخزون في الأصناف المطلوبة.': 'No stock shortage in the requested items.',
    'مفيش أخطاء شحن.': 'No shipping problems.',
    'كل حاجة تمام النهارده ✓': 'Everything is fine today ✓',
    'مفيش استثناءات محتاجة تدخلك — كمّل من المراحل اللي تحت.': 'No exceptions need you — continue from the stages below.',
    'افتح التأكيد': 'Open confirmation',
    'عدّل الكمية': 'Fix quantity',
    'افتح الشحن': 'Open shipping',
    'كمّل البيانات': 'Complete the data',
    'ارفع الأرصدة': 'Upload stock',
    'اختار المناطق': 'Pick regions',
    'مفيش ملف أرصدة مرفوع': 'No stock file uploaded',
    'مفيش مناطق مختارة': 'No regions selected',
    'بيانات الشحن ناقصة (مسؤول / بوابة / وقت)': 'Shipping data missing (officer / gate / time)',
    'اضغط الحل عشان تروح للمرحلة': 'Press the fix to jump to the stage',
    'الوقت': 'Time',
    'مين': 'Who',
    'العملية': 'Action',
    'المنطقة': 'Region',
    'المفتاح': 'Key',
    'من': 'From',
    'إلى': 'To',
    'اليوم': 'Day',
    'بحث': 'Search',
    'تنزيل CSV': 'Download CSV',
    'مفيش عمليات مسجّلة في اليوم ده.': 'No actions logged for this day.',
    'كمية': 'Quantity',
    'كمية شحن': 'Shipping quantity',
    'حالة': 'Status',
    'بيانات طلبية': 'Order data',
    'فاتورة': 'Invoice',
    'إقفال دفعة': 'Batch lock',
    'جرد': 'Stock count',
    'نوع منطقة': 'Region type',
    'مستخدم': 'User',
    'أضيف': 'added',
    'اتشال': 'removed',
    'اتقفلت': 'locked',
    'اتفتحت': 'unlocked',
    'إعداد': 'Setting',
    'تم': 'Done',
    'رفع الأرصدة': 'Upload stock',
    'اختيار المناطق': 'Pick regions',
    'إدخال الكميات': 'Enter quantities',
    'تأكيد الطلبيات': 'Confirm orders',
    'تأكيد الشحن': 'Confirm shipping',
    'تقرير آخر اليوم': 'End-of-day report',
    'الصلاحيات': 'Permissions',
    'الستاندرد والقيم': 'Standards & values',
    'المناطق': 'Regions',
    'سعة السيارة': 'Truck capacity',
    'الإعدادات': 'Settings',
    'بداية جديدة': 'Start over',
    'حفظ تلقائي': 'Autosave',
    'قيد التنفيذ': 'In progress',
    'مقفولة': 'Locked',
    'تم': 'Done',
    'الكود': 'Code',
    'الصنف': 'Item',
    'السعر': 'Price',
    'الباليت': 'Pallet',
    'الافتتاحي': 'Opening',
    'المسحوب': 'Drawn',
    'المتبقي': 'Remaining',
    'ستاندرد البالته': 'Pallet std',
    'منطقة': 'region',
    'مناطق': 'regions',
    'صنف': 'item',
    'أصناف': 'items',
    'فرط': 'Units',
    'ستاندرد': 'standards',
    'مؤكدة': 'Confirmed',
    'مسودة': 'Draft',
    'مجمع': 'Complex',
    'وكيل': 'Agent',
    'غير محدد': 'Not set',
    'الكل': 'All',
    'المجمعات': 'Complexes',
    'الوكلاء': 'Agents',
    'تعديل': 'Edit',
    'حذف': 'Delete',
    'تأكيد': 'Confirm',
    'إلغاء التأكيد': 'Unconfirm',
    'إلغاء': 'Cancel',
    'حفظ التعديل': 'Save changes',
    'أضف': 'Add',
    'الكمية': 'Quantity',
    'إغلاق': 'Close',
    '‹ الأقسام': '‹ Sections',
    'ابحث بالكود أو باسم الصنف…': 'Search by code or item name…',
    'ابحث باسم المنطقة أو الوكيل…': 'Search by region or agent…',
    'مين يشوف إيه ويعمل إيه': 'Who can see and do what',
    'سعر الصنف وستاندرد الباليت والشرينكة': 'Item price, pallet standard and shrink',
    'كل منطقة: مجمع ولا وكيل': 'Each region: complex or agent',
    'السعة بالستاندرد (افتراضي ٢٦)': 'Capacity in standards (default 26)',
    'سعة السيارة (ستاندرد)': 'Truck capacity (standards)',
    'عرض شيت الأرصدة ›': 'View stock sheet ›',
    'اختار ملف الأرصدة (Excel)': 'Choose stock file (Excel)',
    'استبدال ملف الأرصدة': 'Replace stock file',
    'تمام، كمّل لاختيار المناطق ›': 'Done, continue to regions ›',
    'تأكيد وكمّل للكميات ›': 'Confirm and continue to quantities ›',
    'تم، المرحلة اللي بعدها ›': 'Done, next stage ›',
    'خلصت، المرحلة اللي بعدها ›': 'Finished, next stage ›',
    '‹ تعديل مناطق': '‹ Edit regions',
    'تصدير PDF': 'Export PDF',
    'تصدير إكسل': 'Export Excel',
    'حفظ تلقائي': 'Autosave',
    'التقرير': 'Report',
    'الجرد': 'Stock count',
    'لوحة الحالة': 'Status board',
    /* ---- المرحلة ٤ ---- */
    'اختار الطلبية': 'Pick an order',
    'عدّل أصناف الطلبية': 'Edit order items',
    'أكّد الطلبية': 'Confirm the order',
    'راجع قبل ما تكمّل': 'Review before moving on',
    'تعديل طلبية': 'Edit order',
    'مفيش طلبيات في اليوم ده. ارجع للمرحلة ٣ «إدخال الكميات» واكتب كميات المناطق الأول.':
      'No orders today. Go back to stage 3 "Enter quantities" and enter region quantities first.',
    'كل صف تحت = طلبية منطقة واحدة. الرقم اللي جانبها عدد الأصناف، واللي بعده إجمالي الفرط. اختار الطلبية اللي عايز تعدلها.':
      'Each row is one region order. The numbers show item count and total units. Pick the order you want to edit.',
    'من زرار «تعديل» بتفتح نافذة فيها أكواد الطلبية: تغيّر الكمية، تحذف صنف، أو تضيف كود جديد بالكمية.':
      'The "Edit" button opens a window with the order codes: change a quantity, delete an item, or add a new code with its quantity.',
    'لما الأصناف والكميات تبقى مظبوطة، اضغط «تأكيد» على الطلبية. الطلبية المؤكدة بتتحول للأخضر وبتتفتح للمرحلة اللي بعدها.':
      'When items and quantities are right, press "Confirm". A confirmed order turns green and unlocks the next stage.',
    'السطر ده بيجمع لك الصورة: كام طلبية، كام صنف، وكام فرط في اليوم كله.':
      'This line sums it up: how many orders, items and units in the whole day.',
    'اختار «تعديل» من أي طلبية فوق.': 'Choose "Edit" on any order above.',
    'لسه مفيش طلبية مؤكدة.': 'No confirmed order yet.',
    'طلبيات': 'Orders',
    'إجمالي فرط': 'Total units',
    'مؤكدة': 'Confirmed',
    'مشروع العبور': 'Al-Obour project',
    'تلقائي': 'Auto',
    'نهاري': 'Light',
    'ليلي': 'Dark',
    'عرض الأرصدة': 'View stock',
    'اتحفظ': 'Saved',
    'الحفظ مش شغال': 'Save failed',
    'باليت': 'pallet',
    'ستاندرد': 'standards',
    'إجمالي الشحنة': 'Shipment total',
    'السعة': 'Capacity',
    'الرصيد من': 'Stock from',
    'ملف الأرصدة': 'stock file',
    'تعديل': 'Edit',
    'مفيش أصناف محمّلة — ارفع ملف الأرصدة الأول، وبعدها الجدول هيتملي لوحده.': 'No items loaded — upload the stock file first, the table will fill in automatically.',
    'ارفع ملف الأرصدة ›': 'Upload stock file ›',
    'حفظ تلقائي': 'Autosave'
  };

  var ATTRS = ['placeholder', 'title', 'aria-label'];

  /* أنماط متغيرة (فيها أرقام) بتترجم بالقواعد */
  var PATS = [
    [/^متعلّم من (\d+) يوم · متوسط ([\d٬,\.]+) (ستاندرد|وحدة)$/, 'Learned from $1 days · average $2 $3'],
    [/^يدوي · التعلّم محتاج ١٠ أيام \(عندك (\d+)\)$/, 'Manual · learning needs 10 days (you have $1)'],
    [/^يدوي · المتعلّم جاهز \((\d+) يوم\)$/, 'Manual · learning is ready ($1 days)'],
    [/^مفيش رقم — اكتب سعة، أو استنى التعلّم \(محتاج ١٠ أيام، عندك (\d+)\)$/, 'No number — enter a capacity, or wait for learning (needs 10 days, you have $1)'],
    [/^متعلّم من (\d+) يوم$/, 'Learned from $1 days'],
    [/^متعلّم من (\d+) رحلة · متوسط ([\d.]+) (ستاندرد|وحدة)$/, 'Learned from $1 trips · average $2 $3'],
    [/^يدوي · التعلّم محتاج ١٠ رحلات \(عندك (\d+)\)$/, 'Manual · learning needs 10 trips (you have $1)'],
    [/^يدوي · المتعلّم جاهز \((\d+) رحلة\)$/, 'Manual · learning is ready ($1 trips)'],
    [/^مفيش رقم — اكتب سعة، أو استنى التعلّم \(محتاج ١٠ رحلات، عندك (\d+)\)$/, 'No number — enter a capacity, or wait for learning (needs 10 trips, you have $1)'],
    [/^متعلّم من (\d+) رحلة$/, 'Learned from $1 trips'],
      [/^سعة السكيب بقت (\d+) ستاندرد$/, 'Skid capacity is now $1 standards'],
    [/^رجعت للسعة الافتراضية ٢٦ ستاندرد$/, 'Back to the default 26 standards'],
    [/^سعة الفرط بقت (\d+) وحدة$/, 'Loose capacity is now $1 units'],
    [/^سعة الفرط بقت (\d+) فرط$/, 'Loose capacity is now $1 units'],
    [/^سعة الفرط اتشالت — مش هطلع تنبيه لحد ما تحددها$/, 'Loose capacity cleared — no warning until you set it'],
    [/^وضع التحميل فرط — (.+)$/, 'Load mode loose — $1'],
    [/^(.+) · السعة ([\d,\.٠-٩]+) ستاندرد$/, '$1 · capacity $2 standards'],
    [/^(.+) · السعة ([\d,\.٠-٩]+) فرط$/, '$1 · capacity $2 units'],
    [/^إجمالي الشحنة: (.+)$/, 'Shipment total: $1'],
    [/^اتحفظ ✓ (\d{1,2}:\d{2}) م$/, 'Saved ✓ $1 PM'],
    [/^اتحفظ ✓ (\d{1,2}:\d{2}) ص$/, 'Saved ✓ $1 AM'],
    [/^اتحفظ ✓ (.+) م$/, 'Saved ✓ $1 PM'],
    [/^اتحفظ ✓ (.+) ص$/, 'Saved ✓ $1 AM'],
    [/^الحفظ مش شغال ✕$/, 'Saving is not working ✕'],
    [/^محفوظ على الجهاز · (\d+) تغيير في الانتظار · (\d+) للرفع$/, 'Saved on device · $1 pending · $2 to upload'],
    [/^محفوظ على الجهاز · (\d+) تغيير في الانتظار$/, 'Saved on device · $1 pending changes'],
    [/^(.+) · (\d{4}-\d{2}-\d{2}) · كل الصلاحيات$/, '$1 · $2 · All permissions'],
    [/^(.+) · (\d{4}-\d{2}-\d{2}) · شاشته بس$/, '$1 · $2 · their screens only'],
    [/^(\d{1,2}\/\d{1,2}) · ([\d\u0660-\u0669]{1,2}:[\d\u0660-\u0669]{2}) م$/, '$1 · $2 PM'],
    [/^(\d{1,2}\/\d{1,2}) · ([\d\u0660-\u0669]{1,2}:[\d\u0660-\u0669]{2}) ص$/, '$1 · $2 AM'],
    [/^(.+) · أدمن$/, '$1 · Admin'],
    [/^(.+) · أمين مخزن$/, '$1 · Storekeeper'],
    [/^(.+) · مسؤول شحن$/, '$1 · Shipping officer'],
    [/^(.+) · مدير$/, '$1 · Manager'],
    [/^إجمالي الشحنة:\s*(.+?)\s*فرط\s*=\s*(.+?)\s*ستاندرد\s*·\s*السعة\s*(.+?)\s*ستاندرد$/, 'Shipment total: $1 units = $2 std · Capacity $3 std'],
    [/^الشحنة قربت من حد السيارة:\s*(.+?)\s*من\s*(.+?)\s*ستاندرد\s*\((\d+)٪\)/, 'Shipment is near the truck limit: $1 of $2 std ($3%)'],
    [/^تجاوزت سعة السيارة:\s*(.+?)\s*من\s*(.+?)\s*ستاندرد\s*\((\d+)٪\)/, 'Truck capacity exceeded: $1 of $2 std ($3%)'],
    [/^الرصيد من:\s*(.+?)\s*·\s*تعديل$/, 'Stock from: $1 · edit'],
    [/^(\d+)\s*من\s*(\d+)\s*صنف$/, '$1 of $2 items'],
    [/^(\d+)\s*منطقة\s*·\s*(\d+)\s*صنف مُدخل\s*·\s*الإجمالي\s*(\d+)\s*فرط(.*)$/, '$1 regions · $2 items entered · total $3 units$4'],
    [/^(\d+)\s*مناطق?:\s*(.*)$/, '$1 regions: $2'],
    [/^الخطوة\s*(\d+)\s*من\s*(\d+)$/, 'Step $1 of $2'],
    [/^محفوظ على الجهاز\s*·\s*([\d\u0660-\u0669]+)\s*تغيير في الانتظار$/, 'Saved on this device · $1 pending change'],
    [/^على الجهاز · (\d+) تغيير في الانتظار · (\d+) للرفع$/, 'On device · $1 pending · $2 to upload'],
    [/^على الجهاز · (\d+) تغيير في الانتظار$/, 'On device · $1 pending changes'],
    [/^بيانات هذا الجهاز فقط$/, 'This device only'],
    [/^(\d+)\s*مناطق?\s*في اليوم$/, '$1 regions today'],
    [/^(\d+)\s*صنف\s*·\s*([\d,.]+)\s*فرط$/, '$1 item(s) · $2 units'],
    [/^(\d+)\s*صنف$/, '$1 items'],
    [/^(\d+)\s*منطقة$/, '$1 regions'],
    [/^اتحفظ\s*✓\s*(.+)$/, 'Saved ✓ $1'],
    [/^باقي\s*(\d+)\s*طلبية\.$/, '$1 orders left.'],
    [/^([\u0660-\u0669\d]+)\.\s*(.+)$/, '__NUMDOT__'],
    [/^(\d+)\s*مناطق?\s*·\s*(\d+)\s*صنف\s*مُدخل\s*·\s*الإجمالي\s*(\d+)\s*فرط(.*)$/, '$1 regions · $2 items entered · total $3 units$4'],
    [/^(\d+)\s*مناطق?\s*·\s*(\d+)\s*أصناف?\s*·\s*الإجمالي\s*(\d+)\s*فرط(.*)$/, '$1 regions · $2 items · total $3 units$4'],
    [/^(\d+)\s*مناطق?\s*·\s*(\d+)\s*صنف\s*·\s*الإجمالي\s*(\d+)\s*فرط(.*)$/, '$1 regions · $2 items · total $3 units$4'],
    [/^(\d+)\s*صنف\s*مُدخل$/, '$1 items entered'],
    [/^(\d+)\s*مناطق?\s*·\s*الإجمالي\s*(\d+)\s*فرط$/, '$1 regions · total $2 units'],
    [/^الإجمالي\s*(\d+)\s*فرط$/, 'Total $1 units'],
    [/^ملف:\s*(.+)$/, 'File: $1'],
    [/^([\d\u0660-\u0669.,\u066B]+)\s*فرط$/, '$1 units']
  ];

  /* كلمات بتتبدل جوه النص الطويل (لما الجملة مش مطابقة بالكامل) */
  var WORDS = [
    ['إجمالي الشحنة', 'Shipment total'],
    ['الرصيد من', 'Stock from'],
    ['ملف الأرصدة', 'stock file'],
    ['ستاندرد', 'standards'],
    ['فرط', 'units'],
    ['باليت', 'pallet'],
    ['السعة', 'Capacity'],
    ['صنف', 'items'],
    ['منطقة', 'regions'],
    ['تعديل', 'edit'],
    ['مؤكدة', 'Confirmed'],
    ['مسودة', 'Draft'],
    ['مُدخل', 'entered'],
    ['مُدخلة', 'entered'],
    ['الإجمالي', 'Total'],
    ['الأصناف', 'items'],
    ['المناطق', 'regions'],
    ['طلبيات', 'orders'],
    ['طلبية', 'order'],
    ['محفوظ', 'saved'],
    ['حفظ', 'Save'],
    ['إلغاء', 'Cancel'],
    ['رجوع', 'Back'],
    ['التالي', 'Next'],
    ['خطأ', 'Error'],
    ['تنبيه', 'Warning']
    ,['وحدة', 'units']
    ,['مستنية تأكيد', 'waiting for confirm']
    ,['مطلوب', 'needed']
    ,['متاح', 'available']
    ,['ناقص', 'short']
    ,['صنف كمان', 'more items']
    ,['استثناءات اليوم', 'Today exceptions']
    ,['في اليوم', 'today']
    ,['على الجهاز', 'On device']
    ,['تغيير في الانتظار', 'pending']
    ,['للرفع', 'to upload']
  ];
  function wordsTranslate(txt) {
    var out = txt;
    WORDS.forEach(function (w) { out = out.split(w[0]).join(w[1]); });
    return toLatin(out);
  }
  function toLatin(s) {
    return String(s).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
                    .replace(/٫/g, '.');
  }
  function patternTranslate(raw) {
    var t = norm(raw);
    for (var i = 0; i < PATS.length; i++) {
      var m = t.match(PATS[i][0]);
      if (m) return toLatin(t.replace(PATS[i][0], PATS[i][1]));
    }
    return null;
  }
  var saved = new WeakMap();      /* text node -> original arabic */
  var savedAttr = new WeakMap();  /* element -> {attr: original} */

  function lang() { try { return localStorage.getItem(KEY) || 'ar'; } catch (e) { return 'ar'; } }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function lookup(s) {
    var k = norm(s);
    if (Object.prototype.hasOwnProperty.call(DICT, k)) return DICT[k];
    var E = window.UAC_EN;
    if (E && Object.prototype.hasOwnProperty.call(E, k)) return E[k];
    return null;
  }

  var curLang = 'ar';
  /* تنسيق الأرقام في الوضع العربي: أرقام عربية وفاصل آلاف عربي ٬ */
  function arGroups(s) {
    return String(s).replace(/[0-9٠-٩]{1,3}(?:,[0-9٠-٩]{3})+(?:\.[0-9٠-٩]+)?/g, function (m) {
      return m.replace(/,/g, '\u066C').replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
    });
  }
  var ARNUM = /[0-9٠-٩]{1,3}(?:,[0-9٠-٩]{3})+/;
  function numPass(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      if (root.nodeValue && ARNUM.test(root.nodeValue)) root.nodeValue = arGroups(root.nodeValue);
      return;
    }
    if (!root.querySelectorAll) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) {
      var p = n.parentNode && n.parentNode.nodeName;
      if (p === 'SCRIPT' || p === 'STYLE') continue;
      if (n.nodeValue && ARNUM.test(n.nodeValue)) n.nodeValue = arGroups(n.nodeValue);
    }
  }

  function translateTree(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (!n.nodeValue || !norm(n.nodeValue)) return NodeFilter.FILTER_REJECT;
        var p = n.parentNode && n.parentNode.nodeName;
        if (p === 'SCRIPT' || p === 'STYLE') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      if (!saved.has(node)) saved.set(node, node.nodeValue);
      var ar = saved.get(node), en = lookup(ar);
      if (en) { node.nodeValue = node.nodeValue.replace(norm(ar), en); return; }
      var pat = patternTranslate(ar);
      if (pat) {
        if (pat === '__NUMDOT__') {
          var mm = norm(ar).match(/^([\u0660-\u0669\d]+)\.\s*(.+)$/);
          var rest = mm ? (lookup(mm[2]) || wordsTranslate(mm[2])) : norm(ar);
          node.nodeValue = (mm ? toLatin(mm[1]) : '') + '. ' + rest;
        } else { node.nodeValue = pat; }
        return;
      }
      if (/[\u0600-\u06FF]/.test(ar)) {
        var wt = wordsTranslate(ar);
        if (wt !== ar) { node.nodeValue = wt; return; }
      }
      /* أرقام عربية → لاتينية */
      if (/[٠-٩]/.test(node.nodeValue)) node.nodeValue = toLatin(node.nodeValue);
    });
    var els = root.querySelectorAll ? root.querySelectorAll('*') : [];
    [].forEach.call(els, function (el) {
      ATTRS.forEach(function (a) {
        if (!el.hasAttribute || !el.hasAttribute(a)) return;
        var map = savedAttr.get(el) || {};
        if (!(a in map)) map[a] = el.getAttribute(a);
        savedAttr.set(el, map);
        var en2 = lookup(map[a]);
        if (en2) el.setAttribute(a, en2);
      });
    });
  }

  function restoreTree(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) { if (saved.has(n)) n.nodeValue = saved.get(n); }
    var els = root.querySelectorAll ? root.querySelectorAll('*') : [];
    [].forEach.call(els, function (el) {
      var map = savedAttr.get(el);
      if (map) Object.keys(map).forEach(function (a) { el.setAttribute(a, map[a]); });
    });
  }

  var obs = null;
  function observe(on) {
    if (obs) { obs.disconnect(); obs = null; }
    if (!on || !window.MutationObserver) return;
    obs = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        [].forEach.call(m.addedNodes || [], function (nd) {
          if (nd.nodeType === 1) { if (curLang === 'en') translateTree(nd); else numPass(nd); }
          else if (nd.nodeType === 3 && nd.parentNode) { if (curLang === 'en') translateTree(nd.parentNode); else numPass(nd.parentNode); }
        });
      });
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function apply(l) {
    var L = l || lang();
    document.documentElement.lang = (L === 'en' ? 'en' : 'ar');
    document.documentElement.dir = (L === 'en' ? 'ltr' : 'rtl');
    if (L === 'en') { translateTree(document.body); observe(true); }
    else { observe(true); restoreTree(document.body); numPass(document.body); }
    curLang = (L === 'en' ? 'en' : 'ar');
    try { localStorage.setItem(KEY, L); } catch (e) { }
    document.dispatchEvent(new CustomEvent('uac:lang', { detail: { lang: L } }));
    return L;
  }
  function toggle() { return apply(lang() === 'ar' ? 'en' : 'ar'); }

  window.UacI18n = { lang: lang, apply: apply, toggle: toggle, t: function (s) { return lang() === 'en' ? (lookup(s) || s) : s; }, dict: DICT };

  /* تطبيق عند التحميل لو اللغة إنجليزي */
  /* لو الشل غيّر اللغة في تبويب/إطار تاني */
  window.addEventListener('storage', function (e) {
    if (e && e.key === KEY && (e.newValue === 'ar' || e.newValue === 'en')) apply(e.newValue);
  });
  window.addEventListener('message', function (e) {
    var d = e && e.data; if (!d || typeof d !== 'object') return;
    if (d.type === 'uac:lang' && (d.lang === 'ar' || d.lang === 'en')) apply(d.lang);
  });
  function boot() { apply(lang()); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
