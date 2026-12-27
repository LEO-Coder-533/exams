/**
 * امتحاناتي — سكريبت النتايج والتصحيح والإجابات الكتابة
 * نسخة ٨: كلمة سر المعلّم على السيرفر + عمود النسبة + ورقة «إجابات كتابة» + أكشن
 *          list اللي بيجيب كل النتايج للوحة المعلّم في الصفحة نفسها.
 *
 *   save      — بيستلم نتيجة محاولة (اختياري أو فيه كتابة)، بيمنع التكرار بنفس
 *               معرّف المحاولة، بيكتب صف في ورقة «النتائج»، وبيكتب إجابات الطالب
 *               المقالية في ورقة «إجابات كتابة» (صف لكل سؤال) لو اتبعتت معاه.
 *   submit    — تصحيح على السيرفر (اختياري بس) — متوافق مع أي صفحة قديمة.
 *   paper     — بيرجّع ورقة الامتحان (الأسئلة والاختيارات بس، من غير أي إجابة صح).
 *   mine      — نتيجة طالب واحد بس بمعرّف جهازه.
 *   adminLogin— كلمة سر لوحة المعلّم؛ التحقق هنا وبس، مش في ملفات الموقع.
 *               بيرجّع توكن صالح ٦ ساعات عشان الصفحة تقرا النتايج من غيره.
 *   list      — كل صفوف ورقة «النتائج» (بعد التحقق من كلمة السر أو التوكن)،
 *               ومعاها كام إجابة كتابة لسه مستنية تصحيح لكل محاولة.
 *   logout    — بيبطّل التوكن فورًا (مش مستني الست ساعات).
 *   recalc    — بيعيد حساب عمود النسبة من الدرجة والمنهج، وبيقفل حالة الإجابات
 *               اللي اتكتبت درجتها في ورقة «إجابات كتابة».
 *   pending   — بيرجّع عدد الإجابات الكتابة اللي لسه من غير درجة (رقم وبس).
 *
 * اللي لازم 3ly يعمله: يحط كلمة السر في سطر TEACHER_PASSWORD تحت، وبعدين
 * Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy
 * (نفس الرابط بيفضل، فمش محتاج يغيّر حاجة في الموقع).
 */
/* رقم النسخة — بيظهر في رد doGet عشان نتأكد إن اللي شغال هو الكود الجديد. */
var SCRIPT_VERSION = '11';

var SHEET_ID = '1TwKpeHLiFHqWFx8I87SyiT6xDLJ6KNnfz1UwQMjTj4U';
var TAB = 'النتائج';

/* ورقة الإجابات المقالية: صف لكل سؤال، عشان تتصحح وتتقرا سؤال سؤال. */
var WRITTEN_TAB = 'إجابات كتابة';
var WRITTEN_HEADER = [
  'التاريخ والوقت',
  'الاسم',
  'الامتحان',
  'رقم السؤال',
  'السؤال',
  'إجابة الطالب',
  'الحالة',
  'الدرجة',
  'معرّف الطالب',
  'معرّف المحاولة',
  'معرّف الامتحان'
];
var WRITTEN_PENDING = 'مستنية تصحيح';
/* الإجابات النموذجية للأسئلة الكتابية بتتقرا من تاب مخفي في الشيت، مش من papers.js
   (اللي بيحمّله متصفح الطالب) ومش من هنا (الكود ده منشور على صفحة code.html).
   التاب: الامتحان | رقم السؤال | الإجابة النموذجية. */
var MODEL_TAB = 'إجابات نموذجية';
function modelAnswers_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('modelAnswers:v1');
  if (hit) {
    try { return JSON.parse(hit); } catch (e) {}
  }
  var map = {};
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(MODEL_TAB);
  if (sheet) {
    var last = sheet.getLastRow();
    if (last > 1) {
      var rows = sheet.getRange(2, 1, last - 1, 3).getValues();
      for (var i = 0; i < rows.length; i++) {
        var exam = String(rows[i][0] || '').trim();
        var n = Number(rows[i][1]) || 0;
        var text = String(rows[i][2] || '').trim();
        if (!exam || !n || !text) continue;
        if (!map[exam]) map[exam] = {};
        map[exam][n] = text;
      }
    }
  }
  try { cache.put('modelAnswers:v1', JSON.stringify(map), 300); } catch (e) {}
  return map;
}

var WRITTEN_EMPTY = 'غير مجابة';
var WRITTEN_DONE = 'اتصححت';

/* الأعمدة التسعة الأولى ثابتة زي ما هي. الجديد بيتضاف في الآخر بس. */
var HEADER = [
  'التاريخ والوقت',
  'الاسم',
  'الامتحان',
  'الدرجة',
  'من إجمالي',
  'النسبة',
  'أول محاولة أو مكررة',
  'معرّف الطالب',
  'معرّف المحاولة',
  'عدد الغلط',
  'أرقام الأسئلة الغلط'
];

/* ============================================================
   كلمة سر لوحة المعلّم.
   مكانها هنا في السكريبت وبس - مش في أي ملف من ملفات الموقع.
   اكتب الكلمة بنفسك بين علامتي التنصيص، احفظ، وبعدين:
   Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy.
   ============================================================ */
var TEACHER_PASSWORD = 'حط كلمة السر هنا';

/* عدد محاولات الدخول الغلط المسموحة قبل ما نقفل الباب شوية. */
var LOGIN_TRIES = 8;
var LOGIN_WINDOW_SECONDS = 600;

var MIN_ID = 16;      /* أقل طول لمعرّف الطالب اللي نقبله كتوكن */
var MAX_NAME = 40;
var MAX_EXAM = 120;
var MAX_WRONG = 60;

/* الإجابات المقالية: قد إيه نقبل لكل محاولة، وطول النص المسموح. */
var MAX_WRITTEN = 40;
var MAX_ANSWER = 1500;
var MAX_QUESTION = 400;

/* ============================================================
   الأوراق — الأسئلة والإجابة الصح بتعيش هنا بس.
   الصفحة بتاخد نسخة من غير correct، فمفيش مفتاح إجابات في المتصفح.
   ============================================================ */

var PAPERS = {
  'science-u4-geo': {
    id: 'science-u4-geo',
    subject: 'علوم',
    title: 'الوحدة الرابعة: تاريخ كوكب الأرض',
    subtitle: 'السجل الحفري والأزمنة الجيولوجية',
    count: 19,
    countWord: 'سؤال',
    questions: [
      { n: 1,
        text: 'ماذا يُقصد بالحفرية؟',
        options: ['بقايا كائن حي عاش حديثًا', 'بقايا محفوظة لكائنات عاشت في الماضي السحيق', 'طبقات الصخور الرسوبية', 'معادن توجد في باطن الأرض'],
        correct: 1 },
      { n: 2,
        text: 'يمثل ......... التفاصيل الداخلية لهيكل كائن حي قديم.',
        options: ['الطابع', 'القالب', 'الحفرية المرشدة', 'حفرية الأثر'],
        correct: 1 },
      { n: 3,
        text: 'ماذا يُقصد بمقياس الزمن الجيولوجي؟',
        options: ['جهاز لقياس الزمن قديمًا', 'تقسيم تاريخ الأرض إلى فترات زمنية', 'طريقة لتحديد كثافة الصخور', 'جدول يوضح ترتيب طبقات الأرض'],
        correct: 1 },
      { n: 4,
        text: 'من أمثلة حفريات كائن كامل حفرية ......... المحفوظة في الجليد.',
        options: ['الأركيوبتركس', 'الأمونيت', 'الماموث', 'ثلاثيات الفصوص'],
        correct: 2 },
      { n: 5,
        text: 'إذا وجدت في تتابع طبقي صخري لم يتعرض للتشوه حفرية ديناصور في طبقة سفلية (X)، وحفرية حيوان ثديي في طبقة تعلوها (Y)، فماذا تستنتج؟',
        options: ['الثدييات سبقت الديناصورات في الظهور على كوكب الأرض', 'طبقة الصخور (X) أقدم من طبقة الصخور (Y)', 'طبقة الصخور (Y) أقدم من طبقة الصخور (X)', 'الديناصورات أثقل وزنًا من الثدييات'],
        correct: 1 },
      { n: 6,
        text: 'من المعادن التي تحل محل المواد العضوية في الحفريات المتحجرة مادة .........',
        options: ['البازلت', 'الجرانيت', 'السيليكا', 'الحجر الجيري'],
        correct: 2 },
      { n: 7,
        text: 'أي مما يلي يُعد مثالًا على التراكيب المتماثلة؟',
        options: ['جناح الفراشة وجناح الطائر', 'زعنفة الحوت وذراع الإنسان', 'جناح الخفاش وجناح الحشرة', 'زعنفة السمكة وجناح الخفاش'],
        correct: 1 },
      { n: 8,
        text: 'ما المقصود بقانون التعاقب الطبقي؟',
        options: ['في أي تتابع صخري رسوبي لم يتعرض للتشوه تكون الطبقات الأقدم في الأسفل والأحدث في الأعلى', 'تحديد العمر الفعلي للصخور بواسطة النشاط الإشعاعي', 'انتشار الحفريات في طبقات تنتمي لأزمنة جيولوجية متعددة', 'ترتيب الكائنات الحية حسب درجة تعقيدها'],
        correct: 0 },
      { n: 9,
        text: 'أي نوع من الحفريات التالية يُعد اختيارًا أفضل للحصول على عينة سليمة من أنسجة رخوة لكائن منقرض؟',
        options: ['حفرية الطابع للكائن في الحجر الجيري', 'حفرية أثر أقدام الكائن في طين متصلب', 'حفرية متحجرة للكائن', 'حفرية جسم الكائن كاملًا محفوظة في الجليد'],
        correct: 3 },
      { n: 10,
        text: 'تسمى الكوارث التي تؤدي إلى اختفاء أكثر من ٧٥٪ من الأنواع الحية في فترة قصيرة بـ .........',
        options: ['الانقراض الجماعي', 'الانتخاب الطبيعي', 'السعة التحملية', 'الانتخاب الصناعي'],
        correct: 0 },
      { n: 11,
        text: 'أي مما يلي يُعد من مميزات الحفريات المرشدة؟',
        options: ['انتشارها المحدود في منطقة معينة', 'وجودها في طبقات تنتمي لأزمنة جيولوجية متعددة', 'انتشارها الواسع، واستمرار وجودها لفترة قصيرة', 'وجودها في الصخور النارية والمتحولة'],
        correct: 2 },
      { n: 12,
        text: 'يجمع الأركيوبتركس بين صفات ......... وصفات الطيور ويُعد حلقة وصل بينهما.',
        options: ['الأسماك', 'البرمائيات', 'الثدييات', 'الزواحف'],
        correct: 3 },
      { n: 13,
        text: 'ماذا نستنتج من تشريح الجناحين لنوعين من الكائنات الطائرة، أحدهما مدعوم بعظام، والآخر يمثل امتدادًا للهيكل الخارجي للكائن؟',
        options: ['وجود روابط تطورية بينهما', 'لا يوجد أصل مشترك قريب بينهما', 'أيهما تطورا من نوع واحد نتيجة انعزال جغرافي', 'أيهما تطورا من نوع واحد نتيجة طفرات جينية'],
        correct: 1 },
      { n: 14,
        text: 'ما المقصود بالسجل الصخري؟',
        options: ['جميع طبقات الصخور وتكوينها في القشرة الأرضية', 'العناصر المشعة غير المستقرة في القشرة الأرضية', 'تصنيف الكائنات الحية حسب أزمنة ظهورها', 'نوع من الحفريات يدل على عمر الطبقة'],
        correct: 0 },
      { n: 15,
        text: 'أي العوامل التالية قد يؤدي إلى الانقراض الجماعي لبعض الكائنات؟',
        options: ['الانعزال الجغرافي', 'وفرة الغذاء', 'التغيرات البيئية الحادة', 'زيادة التنوع الحيوي'],
        correct: 2 },
      { n: 16,
        text: 'ما المقصود بالعناصر المشعة غير المستقرة؟',
        options: ['عناصر تبقى في القشرة الأرضية دون تحلل', 'عناصر تتحلل تلقائيًا بمعدل ثابت وتُستخدم في تحديد العمر المطلق للصخور، مثل اليورانيوم ٢٣٨ والكربون ١٤', 'معادن تحل محل المواد العضوية في الحفريات المتحجرة', 'عناصر تُستخدم في تحديد العمر النسبي بترتيب الطبقات'],
        correct: 1 },
      { n: 17,
        text: 'إذا احتوت عينة صخرية على ٥٠٪ فقط من الكمية الأصلية لعنصر مشع، كم عدد فترات «عمر النصف» التي مرت على هذا الصخر؟',
        options: ['فترة واحدة', 'فترتان', 'ثلاث فترات', 'أربع فترات'],
        correct: 0 },
      { n: 18,
        text: 'يُستدل من وجود حفريات لكائنات بحرية في منطقة صحراوية حالية على ................',
        options: ['حدوث زلازل مدمرة في المنطقة', 'أن المنطقة كانت مغطاة بالماء قديمًا', 'عدم تغير سطح الأرض منذ تكونها', 'انتقال هذه الكائنات للعيش في الصحراء'],
        correct: 1 },
      { n: 19,
        text: 'أي مما يلي يُعتبر طريقة دقيقة لتحديد عُمر عينة من الصخور بالسنوات؟',
        options: ['قانون التعاقب الطبقي', 'الحفريات المرشدة', 'التحلل الإشعاعي', 'التشريح المقارن'],
        correct: 2 }
    ]
  }
};

/* ============================================================
   لوحة المعلّم: التحقق من كلمة السر بيحصل هنا على السيرفر.
   الصفحة بتبعت الكلمة، وإحنا بنرد {ok:true} وتوكن بس لو الكلمة صح.
   التوكن بيقعد في كاش السكربت ٦ ساعات، وبيه الصفحة بتقرا النتايج من غير
   ما كلمة السر تتحفظ في المتصفح.
   مفيش أي كلمة سر في ملفات الموقع المنشورة.
   ============================================================ */

var ADMIN_SESSION_SECONDS = 21600;   /* ٦ ساعات */

/* لو فيه مشكلة في كلمة السر بترجّع كود الخطأ، ولو الكلمة صح بترجّع نص فاضي. */
function passProblem_(pass) {
  /* لسه محدش حط كلمة سر في السطر اللي فوق. */
  if (!TEACHER_PASSWORD || TEACHER_PASSWORD.indexOf('حط كلمة السر') === 0) return 'no_password_set';

  var cache = CacheService.getScriptCache();

  /* القفل عشان طلبات كتير في نفس اللحظة ما يعدّوش العداد من غير ما يتزود.
     لو القفل مش متاح، بنرفض بدل ما نكمل من غيره (أأمن من إن العداد يتعدى). */
  var lock = LockService.getScriptLock();
  var locked = false;
  try { locked = lock.tryLock(3000); } catch (e) { locked = false; }
  if (!locked) return 'busy';

  try {
    var tries = Number(cache.get('adminTries') || 0);
    if (tries >= LOGIN_TRIES) return 'too_many';

    if (String(pass) !== TEACHER_PASSWORD) {
      cache.put('adminTries', String(tries + 1), LOGIN_WINDOW_SECONDS);
      return 'wrong_password';
    }

    cache.remove('adminTries');
    return '';
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (e2) {} }
  }
}

/* توكن عشوائي للجلسة (٦٤ حرف). مش كلمة السر، وبيبطّل لوحده بعد ٦ ساعات. */
function newToken_() {
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
}

function adminLogin_(data) {
  var pass = String(data && data.password != null ? data.password : '');
  var problem = passProblem_(pass);

  if (problem) {
    var out = { ok: false, error: problem };
    if (problem === 'wrong_password') {
      out.triesLeft = Math.max(0, LOGIN_TRIES - Number(CacheService.getScriptCache().get('adminTries') || 0));
    }
    return json(out);
  }

  var token = newToken_();
  CacheService.getScriptCache().put('adminSession:' + token, '1', ADMIN_SESSION_SECONDS);

  return json({ ok: true, version: SCRIPT_VERSION, token: token });
}

/* قفل الجلسة: بيمسح التوكن من الكاش فورًا، فمش بيفضل صالح لحد ما وقته يخلص. */
function adminLogout_(data) {
  var token = String(data && data.token != null ? data.token : '').trim();
  if (token.length >= 32) CacheService.getScriptCache().remove('adminSession:' + token);
  return json({ ok: true });
}

/* التوكن اللي رجع من adminLogin كفاية، أو كلمة السر نفسها لو حد نادى الأكشن مباشرة.
   بترجّع كود الخطأ، أو نص فاضي لو مسموح. */
function adminAuth_(data) {
  var cache = CacheService.getScriptCache();
  var token = String(data && data.token != null ? data.token : '').trim();
  if (token.length >= 32 && cache.get('adminSession:' + token) === '1') return '';

  var pass = String(data && data.password != null ? data.password : '');
  if (!pass) return 'need_password';
  return passProblem_(pass);
}

/* مفتاح للمقارنة بين ورقة النتايج وورقة الإجابات لو معرّف المحاولة مش موجود. */
function examKey_(name, exam) {
  return String(name || '').trim() + '|' + String(exam || '').trim();
}

/* وقت الصف لمقارنة/ترتيب بس (الشيت بيرجّع تاريخ حقيقي أو نص). */
function rowTime_(value) {
  if (value instanceof Date) return value.getTime();
  var t = Date.parse(String(value == null ? '' : value).replace(' ', 'T'));
  return isFinite(t) ? t : 0;
}

/* كام إجابة كتابة لسه من غير درجة — لكل محاولة ولكل (اسم + امتحان) كمان. */
function writtenPending_() {
  var byAttempt = {};
  var byName = {};
  var total = 0;

  var sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(WRITTEN_TAB);
  var last = sheet ? sheet.getLastRow() : 0;
  if (last < 2) return { byAttempt: byAttempt, byName: byName, total: 0 };

  var width = Math.min(sheet.getMaxColumns(), WRITTEN_HEADER.length);
  var rows = sheet.getRange(2, 1, last - 1, width).getValues();
  for (var i = 0; i < rows.length; i++) {
    var grade = String(rows[i][7] == null ? '' : rows[i][7]).trim();
    if (grade !== '') continue;   /* الدرجة اتكتبت خلاص */
    total++;

    var attemptId = String(rows[i][9] == null ? '' : rows[i][9]).trim();
    if (attemptId) byAttempt[attemptId] = (byAttempt[attemptId] || 0) + 1;

    var key = examKey_(rows[i][1], rows[i][2]);
    byName[key] = (byName[key] || 0) + 1;
  }

  return { byAttempt: byAttempt, byName: byName, total: total };
}

/* كل صفوف «النتائج» للوحة المعلّم، الأحدث الأول.
   الأكشن ده هو الوحيد اللي بيرجّع أسماء ودرجات، ومحتاج كلمة السر أو التوكن. */
function adminList_(data) {
  var problem = adminAuth_(data);
  if (problem) return json({ ok: false, error: problem });

  var sheet = sheet_();
  var last = sheet.getLastRow();
  var width = Math.min(sheet.getMaxColumns(), HEADER.length);
  var cap = 2000;   /* أبعد حد بنعرضه، وبنقرا آخر الصفوف بس */

  /* بنقرا آخر cap صف بس بدل ما نقرا الورقة كلها. */
  var startRow = last > 1 ? Math.max(2, last - cap + 1) : 0;
  var rows = startRow ? sheet.getRange(startRow, 1, last - startRow + 1, width).getValues() : [];
  var pending = writtenPending_();

  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var name = String(r[1] == null ? '' : r[1]).trim();
    var exam = String(r[2] == null ? '' : r[2]).trim();
    var score = num_(r[3]);
    var total = num_(r[4]);

    /* النسبة بتتحسب من الدرجة والمنهج دايمًا. الخلية نفسها بتتقري بس لو الدرجة ناقصة
       (امتحان مقالي)، وبنحوّل الصيغ الرقمية زي 0.85 أو 85 لـ 85%. */
    var percent = '';
    if (score !== null && total) {
      percent = Math.round(score / total * 100) + '%';
    } else {
      var rawPct = num_(r[5]);
      if (rawPct !== null) percent = Math.round(rawPct <= 1 ? rawPct * 100 : rawPct) + '%';
      else percent = String(r[5] == null ? '' : r[5]).trim();
    }

    var attemptId = String(r[8] == null ? '' : r[8]).trim();
    var wrongText = String(r[10] == null ? '' : r[10]).replace(/^'/, '').trim();

    /* لو فيه معرّف محاولة نعتمد عليه لوحده؛ الرجوع للاسم+الامتحان بيخلي محاولتين
       لنفس الطالب في نفس الامتحان ياخدوا نفس العدد غلط. */
    var rowPending = attemptId
      ? (pending.byAttempt[attemptId] || 0)
      : (pending.byName[examKey_(name, exam)] || 0);

    var at = r[0] instanceof Date
      ? Utilities.formatDate(r[0], 'Africa/Cairo', 'yyyy-MM-dd HH:mm')
      : String(r[0] == null ? '' : r[0]).trim();
    /* لو الشيت رجّع نص فيه ثواني، بنشيلها عشان العرض يبقى زي بعضه. */
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(at)) at = at.slice(0, 16).replace('T', ' ');

    out.push({
      at: at,
      name: name,
      exam: exam,
      score: score,
      total: total,
      percent: percent,
      repeat: String(r[6] == null ? '' : r[6]).trim(),
      wrongCount: r[9] === '' || r[9] == null ? null : Number(r[9]),
      wrong: wrongText,
      pending: rowPending,
      t: rowTime_(r[0])
    });
  }

  out.sort(function (a, b) { return b.t - a.t; });

  var count = out.length;
  for (var k = 0; k < out.length; k++) delete out[k].t;

  return json({
    ok: true,
    version: SCRIPT_VERSION,
    count: count,
    shown: out.length,
    pending: pending.total,
    rows: out
  });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (String(p.action || '') === 'mine') return mine_(p);
  if (String(p.action || '') === 'paper') return paper_(p);
  if (String(p.action || '') === 'pending') return pending_(p);
  if (String(p.action || '') === 'recalc') return recalc_();
  return json({ ok: true, alive: true, version: SCRIPT_VERSION });
}

function doPost(e) {
  var data = {};
  try {
    data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json({ ok: false, error: 'bad_json' });
  }
  var action = String(data.action || '');
  if (action === 'paper') return paper_(data);
  if (action === 'submit') return submit_(data);
  if (action === 'save') return saveAttempt_(data);
  if (action === 'mine') return mine_(data);
  if (action === 'adminLogin') return adminLogin_(data);
  if (action === 'list') return adminList_(data);
  if (action === 'logout') return adminLogout_(data);
  if (action === 'recalc') return recalc_();
  if (action === 'pending') return pending_(data);
  return json({ ok: false, error: 'unknown_action' });
}

/* ورقة للعرض: نفس الأسئلة والاختيارات بالترتيب، من غير correct. */
function paper_(data) {
  var id = clean_(data.exam, MAX_EXAM);
  var paper = PAPERS[id];
  if (!paper) return json({ ok: false, error: 'unknown_exam' });
  var questions = [];
  for (var i = 0; i < paper.questions.length; i++) {
    var q = paper.questions[i];
    var options = [];
    for (var k = 0; k < q.options.length; k++) options.push(String(q.options[k]));
    questions.push({ n: q.n, text: q.text, options: options });
  }
  return json({
    ok: true,
    version: SCRIPT_VERSION,
    paper: {
      id: paper.id,
      subject: paper.subject,
      title: paper.title,
      subtitle: paper.subtitle,
      count: paper.count,
      countWord: paper.countWord,
      questions: questions
    }
  });
}

/* تصحيح على السيرفر: بنستلم اختيارات الطالب، بنحسب الدرجة والغلط هنا. */
function submit_(data) {
  var id = clean_(data.exam, MAX_EXAM);
  var paper = PAPERS[id];
  if (!paper) return json({ ok: false, error: 'unknown_exam' });

  var name = clean_(data.name, MAX_NAME);
  var studentId = clean_(data.studentId, 64);
  var attemptId = clean_(data.attemptId, 64);
  var answers = data.answers && typeof data.answers === 'object' ? data.answers : null;

  if (!name) return json({ ok: false, error: 'missing' });
  if (studentId.length < MIN_ID) return json({ ok: false, error: 'no_id' });
  if (attemptId.length < 8) return json({ ok: false, error: 'no_attempt' });
  if (!answers) return json({ ok: false, error: 'no_answers' });

  var score = 0;
  var wrong = [];
  var review = [];
  var picked = {};

  for (var i = 0; i < paper.questions.length; i++) {
    var q = paper.questions[i];
    var raw = answers[String(q.n)];
    var pick = (raw === null || raw === undefined || String(raw).trim() === '') ? null : Number(raw);
    if (pick === null || !isFinite(pick) || pick % 1 !== 0 || pick < 0 || pick >= q.options.length) pick = null;
    picked[q.n] = pick;
    if (pick === q.correct) {
      score++;
    } else {
      wrong.push(q.n);
      review.push({
        n: q.n,
        text: q.text,
        correct: q.options[q.correct],
        picked: pick === null ? '' : q.options[pick]
      });
    }
  }

  var total = paper.questions.length;
  var written = writeRow_(name, paper.title, score, total, wrong, studentId, attemptId, normalizeWritten_(data), id);

  return json({
    ok: true,
    version: SCRIPT_VERSION,
    score: score,
    total: total,
    wrong: wrong,
    review: review,
    duplicate: !!written.duplicate,
    repeat: !!written.repeat,
    written: written.written || 0
  });
}

function sheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(TAB) || ss.getActiveSheet();
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADER);
    return sheet;
  }
  /* لو الشيت قديم بتسع أعمدة، نضيف عنوانين العمودين الجديدين من غير ما نلمس القديم. */
  var width = sheet.getLastColumn();
  if (width < HEADER.length) {
    sheet.getRange(1, width + 1, 1, HEADER.length - width).setValues([HEADER.slice(width)]);
  }
  return sheet;
}

function clean_(value, max) {
  return String(value == null ? '' : value).replace(/[\r\n\t]/g, ' ').trim().slice(0, max);
}

function wrongNumbers_(data) {
  var wrong = data.wrong;
  if (!wrong && data.answers && data.key) {
    wrong = [];
    for (var n in data.key) {
      if (!Object.prototype.hasOwnProperty.call(data.key, n)) continue;
      var mine = data.answers[n] == null ? '' : String(data.answers[n]).trim();
      var right = data.key[n] == null ? '' : String(data.key[n]).trim();
      if (mine !== right) wrong.push(n);
    }
  }
  if (!wrong || !wrong.length) return [];
  var out = [];
  for (var i = 0; i < wrong.length && out.length < MAX_WRONG; i++) {
    var v = clean_(wrong[i], 8);
    if (v) out.push(v);
  }
  return out;
}

/* كتابة صف واحد. بترجّع {duplicate, repeat} ومش بترجّع أي بيانات تانية. */
/* الأرقام اللي جاية من الشيت بترجع نص أو رقم أو تاريخ — بنحوّلها رقم أو null. */
function num_(value) {
  if (value === '' || value == null) return null;
  var n = Number(String(value).replace(/[%\s]/g, '').replace(/[٠-٩۰-۹]/g, function (d) {
    var c = d.charCodeAt(0);
    return String(c >= 0x06F0 ? c - 0x06F0 : c - 0x0660);
  }));
  return isFinite(n) ? n : null;
}

/* ---------- الإجابات المقالية ---------- */

/* بنستقبل الإجابات بأي شكل من الأشكال دي:
   [{n: 3, q: '...', a: '...'}]  أو  [{n:3, answer:'...'}]  أو  [[3, '...']]  أو  {"3": "..."} */
function normalizeWritten_(data) {
  var raw = data ? data.written : null;
  if (raw == null) raw = data ? data.writtenAnswers : null;
  if (!raw) return [];

  var out = [];

  function add_(n, q, a) {
    if (out.length >= MAX_WRITTEN) return;
    var number = clean_(n, 8);
    if (!number) return;
    if (a && typeof a === 'object') a = '';
    out.push({
      n: number,
      q: clean_(q, MAX_QUESTION),
      a: clean_(a, MAX_ANSWER)
    });
  }

  if (Array.isArray(raw)) {
    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      if (item == null) continue;
      if (Array.isArray(item)) { add_(item[0], '', item[1]); continue; }
      if (typeof item === 'object') {
        var answer = item.a;
        if (answer == null) answer = item.answer;
        if (answer == null) answer = item.text;
        if (answer == null) answer = item.value;
        var question = item.q;
        if (question == null) question = item.question;
        if (question == null) question = item.stem;
        add_(item.n, question, answer);
      }
    }
  } else if (typeof raw === 'object') {
    for (var key in raw) {
      if (!Object.prototype.hasOwnProperty.call(raw, key)) continue;
      add_(key, '', raw[key]);
    }
  }

  return out;
}

/* ورقة «إجابات كتابة» — بتتعمل لوحدها أول مرة، ومفيش عمود بيتغير مكانه. */
function writtenSheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(WRITTEN_TAB);
  if (!sheet) sheet = ss.insertSheet(WRITTEN_TAB);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(WRITTEN_HEADER);
    sheet.setFrozenRows(1);
    return sheet;
  }
  var width = sheet.getLastColumn();
  if (width < WRITTEN_HEADER.length) {
    sheet.getRange(1, width + 1, 1, WRITTEN_HEADER.length - width)
      .setValues([WRITTEN_HEADER.slice(width)]);
  }
  return sheet;
}

/* بيكتب صف لكل سؤال. بيرجّع عدد الصفوف اللي اتكتبت (صفر لو المحاولة متسجلة قبل كده). */
function writeWritten_(items, name, exam, studentId, attemptId, examId) {
  if (!items || !items.length) return 0;

  var sheet = writtenSheet_();
  var last = sheet.getLastRow();

  if (last > 1) {
    var ids = sheet.getRange(2, 10, last - 1, 1).getValues();  /* معرّف المحاولة */
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === attemptId) return 0;            /* اتكتبت خلاص */
    }
  }

  var stamp = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss');
  var rows = [];
  for (var k = 0; k < items.length; k++) {
    rows.push([
      stamp,
      name,
      exam,
      items[k].n,
      items[k].q,
      items[k].a,
      /* الطالب اللي ساب السؤال فاضي مش زي اللي كتب إجابة مستنية تصحيح. */
      String(items[k].a == null ? '' : items[k].a).trim() ? WRITTEN_PENDING : WRITTEN_EMPTY,
      '',
      studentId,
      attemptId,
      String(examId || '')
    ]);
  }

  var start = sheet.getLastRow() + 1;
  /* الأعمدة دي لازم تفضل نص: رقم السؤال (٤)، معرّف الطالب (٩)، معرّف المحاولة (١٠). */
  sheet.getRange(start, 4, rows.length, 1).setNumberFormat('@');
  sheet.getRange(start, 9, rows.length, 2).setNumberFormat('@');
  sheet.getRange(start, 1, rows.length, WRITTEN_HEADER.length).setValues(rows);
  /* معرّف الامتحان نص، عشان «arabic-u1-parse» ما يتحولش لتاريخ أو رقم. */
  sheet.getRange(start, 11, rows.length, 1).setNumberFormat('@');
  return rows.length;
}

/* كتابة صف واحد في «النتائج» + صفوف الإجابات الكتابة، تحت قفل واحد.
   بترجّع {duplicate, repeat, written} ومش بترجّع أي بيانات تانية. */
function writeRow_(name, exam, score, total, wrong, studentId, attemptId, written, examId) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { duplicate: false, repeat: false, busy: true, written: 0 };

  try {
    var sheet = sheet_();
    var last = sheet.getLastRow();
    var width = Math.min(sheet.getMaxColumns(), HEADER.length);
    /* بنقرأ معرّف الطالب (٨) ومعرّف المحاولة (٩) واسم الامتحان (٣) على الأقل. */
    var rows = last > 1 ? sheet.getRange(2, 1, last - 1, width).getValues() : [];

    var sameExam = 0;
    var already = false;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][7]) !== studentId) continue;          /* معرّف الطالب */
      if (String(rows[i][8]) === attemptId) already = true;    /* نفس المحاولة */
      if (String(rows[i][2]) === exam) sameExam++;
    }

    /* نفس المحاولة اتبعتت تاني (دبل كليك أو نت قطع وردّت) — مش بنسجّل صف جديد. */
    if (already) return { duplicate: true, repeat: sameExam > 1, written: 0 };

    var repeat = sameExam > 0;

    /* الأعمدة دي لازم تفضل نص: معرّف الطالب (٨)، معرّف المحاولة (٩)، أرقام الأسئلة (١١).
       من غير كده شيت جوجل بيقرا "2, 3, 5" تاريخ و"11" رقم، والطالب يشوف تاريخ بدل رقم السؤال. */
    var row = sheet.getLastRow() + 1;
    [8, 9, 11].forEach(function (col) {
      sheet.getRange(row, col).setNumberFormat('@');
    });

    sheet.appendRow([
      Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss'),
      name,
      exam,
      score === null ? '' : score,   /* الدرجة: من الامتحان لو اختياري، فاضية لو مستنية تصحيح */
      total || '',
      /* النسبة: بتتحسب هنا وقت الكتابة (مش محتاجة لصق أو معادلة في الشيت).
         امتحان فيه إجابات كتابة لسه ما اتصححتش: النسبة تفضل فاضية لحد ما
         recalc يحسبها من المجموع النهائي بعد التصحيح. */
      (score === null || !total || (written && written.length)) ? '' : Math.round(score / total * 100) + '%',
      repeat ? 'مكررة' : 'أولى',
      studentId,
      attemptId,
      wrong.length,
      /* حاجتين مع بعض عشان مفيش لغة في الشيت تحوّلها تاريخ:
         الشرطة اللي في الأول بتجبر الخلية تبقى نص حرفي، والفاصلة العربي مش فاصل أرقام.
         الشيت بيشيل الشرطة وقت الحفظ، والموقع بيفصل على النوعين. */
      "'" + wrong.join('، ')
    ]);

    var writtenRows = writeWritten_(written, name, exam, studentId, attemptId, examId);

    return { duplicate: false, repeat: repeat, written: writtenRows };
  } finally {
    lock.releaseLock();
  }
}

/* إعادة حساب عمود النسبة (٦) من الدرجة (٤) والمنهج (٥)، وقفل حالة الإجابات الكتابة
   اللي اتكتبت درجتها. بتتنادى بعد التصحيح اليدوي في الشيت. */
function recalc_() {
  var sheet = sheet_();
  var last = sheet.getLastRow();
  var updated = 0;

  if (last > 1) {
    var width = Math.min(sheet.getMaxColumns(), HEADER.length);
    var rows = sheet.getRange(2, 1, last - 1, width).getValues();
    for (var i = 0; i < rows.length; i++) {
      var score = num_(rows[i][3]);
      var total = num_(rows[i][4]);
      if (score === null || !total) continue;
      var want = Math.round(score / total * 100) + '%';
      var have = String(rows[i][5] == null ? '' : rows[i][5]).trim();
      if (have === want) continue;
      sheet.getRange(i + 2, 6).setValue(want);
      updated++;
    }
  }

  var closed = 0;
  var written = writtenSheet_();
  var wLast = written.getLastRow();
  if (wLast > 1) {
    var wRows = written.getRange(2, 7, wLast - 1, 2).getValues();   /* الحالة + الدرجة */
    for (var k = 0; k < wRows.length; k++) {
      var grade = String(wRows[k][1] == null ? '' : wRows[k][1]).trim();
      var state = String(wRows[k][0] == null ? '' : wRows[k][0]).trim();
      if (grade === '' || state === WRITTEN_DONE || state === WRITTEN_EMPTY) continue;
      written.getRange(k + 2, 7).setValue(WRITTEN_DONE);
      closed++;
    }
  }

  return json({ ok: true, version: SCRIPT_VERSION, percents: updated, writtenClosed: closed });
}

/* كام إجابة كتابة لسه من غير درجة — رقم بس، من غير أي بيانات طلبة. */
function pending_() {
  var sheet = writtenSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return json({ ok: true, version: SCRIPT_VERSION, pending: 0 });

  var rows = sheet.getRange(2, 7, last - 1, 2).getValues();
  var pending = 0;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1] == null ? '' : rows[i][1]).trim() === '') pending++;
  }
  return json({ ok: true, version: SCRIPT_VERSION, pending: pending });
}

/* كتابة فقط، للصفحات القديمة أو أي امتحان بيبعت درجته جاهزة. */
function saveAttempt_(data) {
  var name = clean_(data.name, MAX_NAME);
  var exam = clean_(data.exam, MAX_EXAM);
  var studentId = clean_(data.studentId, 64);
  var attemptId = clean_(data.attemptId, 64);
  var total = Number(data.total);
  /* امتحان الاختياري بيتصحح لوحده، فبييجي معاه درجته. امتحان التكملة بييجي من غير درجة. */
  var hasScore = data.score !== undefined && data.score !== null && String(data.score).trim() !== '';
  var score = hasScore ? Number(data.score) : null;

  if (!name || !exam) return json({ ok: false, error: 'missing' });
  if (studentId.length < MIN_ID) return json({ ok: false, error: 'no_id' });
  if (attemptId.length < 8) return json({ ok: false, error: 'no_attempt' });
  if (!isFinite(total) || total < 0 || total > 1000) return json({ ok: false, error: 'bad_total' });
  if (hasScore && (!isFinite(score) || score < 0 || (total > 0 && score > total))) {
    return json({ ok: false, error: 'bad_score' });
  }

  var wrong = wrongNumbers_(data);
  var written = writeRow_(name, exam, score, total, wrong, studentId, attemptId, normalizeWritten_(data));
  if (written.busy) return json({ ok: false, error: 'busy' });
  return json({ ok: true, version: SCRIPT_VERSION, duplicate: written.duplicate, repeat: written.repeat, scored: score !== null, written: written.written || 0 });
}

/* قراءة نتيجة طالب واحد بس، بمعرّف جهازه. مفيش أسماء ولا صفوف حد تاني. */
function mine_(data) {
  var studentId = clean_(data.studentId, 64);
  if (studentId.length < MIN_ID) return json({ ok: false, error: 'no_id' });

  var sheet = sheet_();
  var last = sheet.getLastRow();
  if (last < 2) return json({ ok: true, results: [] });

  var rows = sheet.getRange(2, 1, last - 1, HEADER.length).getValues();

  /* درجات الأسئلة الكتابية مجمّعة بمعرّف المحاولة، عشان الصندوق يورّي الطالب نقص فين. */
  var wByAttempt = {};
  var wSheet = writtenSheet_();
  var wLast = wSheet.getLastRow();
  if (wLast > 1) {
    var wRows = wSheet.getRange(2, 1, wLast - 1, WRITTEN_HEADER.length).getValues();
    for (var k = 0; k < wRows.length; k++) {
      var aid = String(wRows[k][9] || '').trim();
      if (!aid) continue;
      if (!wByAttempt[aid]) wByAttempt[aid] = [];
      var wN = Number(wRows[k][3]) || 0;
      var wGrade = wRows[k][7] === '' || wRows[k][7] == null ? null : Number(wRows[k][7]);
      /* درجة غير صالحة (نص، أو بره ٠–١) بتتعامل زي «لسه ما اتصححتش»،
         عشان الإجابة النموذجية ما تتكشفش غير بعد تصحيح سليم. */
      if (wGrade !== null && (!isFinite(wGrade) || wGrade < 0 || wGrade > 1)) wGrade = null;
      var wExamId = String(wRows[k][10] || '').trim();
      var wExam = String(wRows[k][2] || '').trim();
      var wAll = modelAnswers_();
      var wModel = wAll[wExamId] || wAll[wExam] || {};
      wByAttempt[aid].push({
        n: wN,
        q: String(wRows[k][4] || ''),
        a: String(wRows[k][5] || ''),
        state: String(wRows[k][6] || ''),
        grade: wGrade,
        /* الإجابة النموذجية بتتبعت بعد التصحيح بس. */
        answer: wGrade === null ? '' : String(wModel[wN] || '')
      });
    }
  }

  var out = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][7]) !== studentId) continue;   /* عمود معرّف الطالب */
    var score = rows[i][3];
    out.push({
      attemptId: String(rows[i][8] || ''),
      exam: String(rows[i][2] || ''),
      submittedAt: rows[i][0] instanceof Date
        ? Utilities.formatDate(rows[i][0], 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss')
        : String(rows[i][0] || ''),
      score: score === '' || score == null ? null : Number(score),
      total: rows[i][4] === '' ? null : Number(rows[i][4]),
      wrongCount: rows[i][9] === '' ? null : Number(rows[i][9]),
      wrong: String(rows[i][10] || '')
        .split(',')
        .map(function (s) { return s.trim(); })
        .filter(function (s) { return s !== ''; }),
      written: wByAttempt[String(rows[i][8] || '').trim()] || []
    });
  }
  return json({ ok: true, results: out });
}
