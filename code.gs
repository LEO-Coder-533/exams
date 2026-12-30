/**
 * امتحاناتي — سكريبت النتايج والتصحيح والإجابات الكتابة
 * نسخة ١٥: التصحيح كله على السيرفر، والإجابات الصح بره كود الموقع خالص.
 *
 *          اللي اتغير في ٢٤:
 *          - بصمة الإجابات بقت SHA-256 (Utilities.computeDigest) بدل FNV-1a
 *            ٣٢ بت، عشان تصادم البصمات يبقى مستحيل عمليًا.
 *
 *          اللي اتغير في ٢٣:
 *          - بصمة للإجابات (answersHash) بتتحفظ مع المحاولة وقت الكتابة، ولو
 *            نفس معرّف المحاولة وصل تاني بإجابات مختلفة بيترفض attempt_conflict
 *            بدل ما نرجّع درجة مش بتاعة الطلب. لو البصمة مش موجودة (صف قديم
 *            أو الكاش ضاع) بنرجع لمقارنة الدرجة وقائمة الغلط زي ٢٢.
 *
 *          اللي اتغير في ٢٢ (تسليم النتايج بقى بتذكرة من السيرفر):
 *          - أكشن جديد ticket: بيرجّع تذكرة موقّعة بـ HMAC بمفتاح سرّي في
 *            ScriptProperties (مش في الكود المنشور)، مربوطة بالورقة وبصمتها
 *            وبمفتاح الجهاز وبمعرّف الطالب وبمعرّف المحاولة، ومتخزّنة في
 *            الكاش ٤ ساعات.
 *          - submit بقى بيرفض أي طلب من غير تذكرة صالحة (no_ticket /
 *            bad_ticket). الفحص والحرق بقوا جوه نفس القفل بتاع الكتابة،
 *            والتذكرة بتتحرق قبل الصف، فمفيش إعادة استخدام ولا طلبين
 *            متزامنين بنفس التذكرة يعدّوا.
 *          - الاسم بقى بيتفحص: حروف بس، من غير أرقام ولا رموز ولا لينكات.
 *          - سقوف جديدة: لكل اسم في اليوم، ولكل اسم في الامتحان، وسقف عام
 *            للموقع في الساعة واليوم. العدّ بيتحسب من صفوف الشيت نفسها
 *            (مش كاش) فمش بيضيع، وسقف إصدار التذاكر لكل جهاز بقى تحت قفل.
 *          - سجل للمحاولات المرفوضة: عدّاد لكل سبب في اليوم + آخر ١٥ محاولة،
 *            وبيظهر في لوحة المعلّم في list تحت blocked.
 *
 *          اللي اتغير في ١٧ (الجولة التانية من المراجعة):
 *          - سقف التسليمات بقى جوه القفل وبعد فحص التكرار (المحاولة المكررة
 *            مابتاكلش من السقف ومابترجعش too_many)، وعدّاد اليوم بقى في
 *            ScriptProperties (الكاش أقصاه ٦ ساعات) فمش بيخلص نص اليوم.
 *          - «مفتاح الجهاز»: توكن عشوائي في المتصفح بيتسجل مع كل صف (عمود ١٣)،
 *            وmine بيطلب مطابقته. معرّف الطالب لوحده مش كفاية لقراءة النتايج.
 *          - الإجابات الكتابية في mine بتتجمع بمعرّف المحاولة + الطالب + الامتحان.
 *
 *          اللي اتغير في ١٦ (بعد مراجعة أمنية):
 *          - save بقى مرفوض خالص: مفيش أي مسار بيقبل درجة جاهزة من المتصفح.
 *          - المحاولة المكررة بترجّع الدرجة الأصلية المسجلة في الشيت، مش
 *            إعادة حساب لطلب جديد.
 *          - منع التكرار بقى بمعرّف الامتحان كمان (عمود ١٢ في «النتائج»).
 *          - الإجابة الصح مابتترجعش لسؤال الطالب ماسابش عليه إجابة، عشان
 *            محدش يستخرج المفتاح بطلبات فاضية.
 *          - حد أقصى للتسليمات لكل جهاز في الساعة واليوم.
 *          - readPapers_ بيرفض الورقة كلها لو فيها صف غلط أو رقم سؤال مكرر
 *            أو ترقيم مش متسلسل، بدل ما يتخطى السؤال.
 *          - البصمة بقت تشمل نوع السؤال والمقطع، وفيه بصمة قديمة مقبولة
 *            مؤقتًا (بس للصفحات اللي في الكاش).
 *
 *          اللي اتغير في ١٥:
 *          - الأسئلة والإجابة الصح بقت في ورقة «أوراق» جوه الشيت (خاصة
 *            بحساب 3ly)، مش في كود السكريبت ولا في ملفات الموقع. السبب:
 *            الكود ده نفسه منشور على code.html وعلى الريبو العام، فلو
 *            الإجابات فيه تبقى مكشوفة زي ما كانت في papers.js.
 *          - أكشن papers: بيرجّع الأوراق بعددها وبصمتها بس (من غير أسئلة
 *            ولا إجابات) عشان الفحص يقارنها باللي في الموقع.
 *          - submit بقى بيتأكد من بصمة الورقة (sig) اللي جاية من الصفحة؛
 *            لو مش مطابقة للي على السيرفر بيرفض بدل ما يطلع درجة غلط.
 *          - paper بقى بيقرا من الشيت كمان، وبيرجّع العنوان والبصمة.
 *          - save بقى بيرفض تصحيح امتحان معروف من غير إجابات الطالب
 *            (مفيش درجة جاهزة من المتصفح بعد كده).
 *
 *          اللي اتغير في ١٤:
 *          - عمودين جداد في ورقة «رسايل»: «الرد» و«وقت الرد»، وعمود
 *            «معرّف الرسالة» عشان الرد يمسك الرسالة نفسها مهما اتغير ترتيب الصفوف.
 *          - أكشن reply: المعلّم بيرد على رسالة (محتاج توكن أو كلمة السر).
 *          - أكشن mine_msgs: الطالب بيقرا رسايله وردود المعلّم بمعرّف جهازه.
 *          - وقت الرسالة والرد بيتعرض بتوقيت الشيت نفسه (كان بيطلع +٢ ساعات).
 *
 *          اللي كان في ١٣:
 *          - أكشن msg: بيستقبل رسالة من طالب (من غير توكن، الطلبة هما اللي بيبعتوا)
 *            وبيكتبها في ورقة «رسايل»، ومعاها فاصل زمني وسقف في الساعة لنفس الجهاز.
 *          - أكشن messages: بيرجّع الرسايل للوحة المعلّم (محتاج توكن أو كلمة السر).
 *          - ورقة «رسايل» بتتعمل لوحدها أول مرة، وعناوينها ثابتة.
 *          - الرد على msg مابيرجّعش أي حاجة عن الشيت: ok وبس.
 *
 *          اللي كان في ١٢:
 *          - recalc بقى محتاج توكن المعلّم (أو كلمة السر) زي list.
 *          - عدّاد «مستنية تصحيح» مابيعدّش الإجابات الفاضية («غير مجابة»).
 *          - قفل كلمة السر بمدة ثابتة: ٨ غلطات بتقفل ١٠ دقايق، ومحاولة غلط
 *            تانية مش بتطوّل القفل، وبعد الـ١٠ دقايق بيرجع لوحده.
 *          - مفيش رجوع لـgetActiveSheet: لو تاب «النتائج» اتغير اسمه بندوّر
 *            على تاب بنفس العناوين، ومش بنكتب في ورقة تانية بالغلط.
 *          - قراءة نتايج الطالب مابتكريش تاب «إجابات كتابة» لو مش موجود.
 *          - أرقام الغلط بتتفصل على الفاصلة الإنجليزية والعربي.
 *          - الإجابات النموذجية بتتقري مرة واحدة بدل مرة لكل سؤال.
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
 *   msg       — بيستقبل رسالة من طالب (اقتراح / سؤال / غلط في امتحان / شكوى)
 *               ويكتبها في ورقة «رسايل».
 *   messages  — كل الرسايل الأحدث الأول (بعد التحقق من كلمة السر أو التوكن).
 *   reply     — المعلّم بيرد على رسالة، والرد بيتكتب في نفس صفها.
 *   mine_msgs — رسايل طالب واحد وردود المعلّم عليها، بمعرّف جهازه.
 *
 * اللي لازم 3ly يعمله: يحط كلمة السر في سطر TEACHER_PASSWORD تحت، وبعدين
 * Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy
 * (نفس الرابط بيفضل، فمش محتاج يغيّر حاجة في الموقع).
 */
/* رقم النسخة — بيظهر في رد doGet عشان نتأكد إن اللي شغال هو الكود الجديد. */
var SCRIPT_VERSION = '24';

/* معرّف الشيت. الكود ده منشور على صفحة code.html، فالمعرّف بيبان لأي حد — وده
   مش سر: الشيت نفسه خاص بحساب 3ly، ومعرّف الشيت لوحده مش بيدّي أي صلاحية عليه،
   ولينك السكريبت (الـweb app) عام أصلًا عشان الطلبة يبعتوا نتايجهم. اللي بيحمي
   البيانات هو صلاحيات جوجل على الملف، مش إخفاء المعرّف.
   لو عايز يبقى بره الكود: Project Settings > Script properties > SHEET_ID،
   والقيمة اللي تحت بتبقى احتياطي لو الخاصية مش موجودة. */
var SHEET_ID = (function () {
  try {
    var fromProps = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    if (fromProps) return String(fromProps).trim();
  } catch (e) {}
  return '1TwKpeHLiFHqWFx8I87SyiT6xDLJ6KNnfz1UwQMjTj4U';
})();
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

/* ورقة رسايل الطلبة: صف لكل رسالة. الطالب بيبعت من صفحة الرسايل في الموقع،
   والصف هنا هو اللي لوحة المعلّم بتقراه. الأعمدة ثابتة، والجديد بيتضاف في الآخر بس. */
var MSG_TAB = 'رسايل';
var MSG_HEADER = [
  'التاريخ والوقت',
  'الاسم',
  'النوع',
  'الامتحان',
  'الرسالة',
  'معرّف الطالب',
  'الرد',
  'وقت الرد',
  'معرّف الرسالة'
];
/* أرقام الأعمدة (١ للأول) عشان الكود يفضل مقروء. */
var MSG_COL = { at: 1, name: 2, kind: 3, exam: 4, text: 5, student: 6, reply: 7, repliedAt: 8, id: 9 };
/* الأنواع المسموحة. أي حاجة تانية بتتكتب «رسالة» بدل ما نرفضها. */
var MSG_KINDS = ['اقتراح', 'سؤال', 'غلط في امتحان', 'شكوى', 'رسالة'];
var MSG_KIND_DEFAULT = 'رسالة';

var MAX_MSG = 1000;            /* أقصى طول للرسالة */
var MSG_GAP_SECONDS = 20;      /* نفس الجهاز ما يبعتش أسرع من كده */
var MSG_PER_HOUR = 12;         /* ولا أكتر من كده في الساعة لنفس الجهاز */
/* سقف عام لكل الموقع: لو حد عرف اللينك وحب يغرق الشيت برسايل، ميقدرش.
   عالي كفاية إنه مايمنعش دفعة رسايل حقيقية بعد امتحان. */
var MSG_PER_HOUR_TOTAL = 300;
var MSG_LIST_CAP = 300;        /* أبعد حد بترجّعه لوحة المعلّم */
var MSG_MINE_CAP = 40;         /* أبعد حد بيرجّعه للطالب في صفحة الرسايل */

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
  'أرقام الأسئلة الغلط',
  'معرّف الامتحان',
  'مفتاح الجهاز'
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

/* الإجابات المقالية: قد إيه نقبل لكل محاولة، وطول النص المسموح. */
var SUB_PER_HOUR = 20;   /* أقصى تسليمات من نفس الجهاز في الساعة */
var SUB_PER_DAY = 60;    /* وأقصى تسليمات في اليوم */
var SUB_PER_DAY_COMPAT = 2;   /* صفحات قديمة من غير مفتاح جهاز: سقف صغير جدًا */
var LEGACY_KEY_UNTIL = '2027-01-31';  /* بعد التاريخ ده مفيش قراءة لصفوف من غير مفتاح جهاز */

var MAX_WRITTEN = 40;
var MAX_ANSWER = 1500;
var MAX_QUESTION = 400;

/* ============================================================
   تذكرة التسليم (v22): كل تسليم لازم يبقى معاه تذكرة طلعت من السيرفر،
   مربوطة بالورقة والجهاز والطالب والمحاولة، وبتتحرق قبل ما الصف يتكتب.
   ============================================================ */
var TICKET_TTL = 14400;            /* ٤ ساعات (أقصى الكاش ٦) */
var TICKET_PER_DEVICE_HOUR = 40;   /* تذاكر لنفس الجهاز في الساعة */
var TICKET_TOTAL_HOUR = 500;       /* وتذاكر للموقع كله في الساعة */
var SUB_PER_NAME_DAY = 12;         /* تسليمات لنفس الاسم في اليوم */
var SUB_PER_NAME_EXAM_DAY = 8;     /* ومنها لنفس الامتحان */
var SUB_TOTAL_PER_DAY = 900;       /* سقف الموقع كله في اليوم */
var SUB_TOTAL_PER_HOUR = 400;      /* وسقفه في الساعة */
var REJECT_REASONS = ['bad_name', 'no_id', 'no_attempt', 'no_device',
  'paper_mismatch', 'no_ticket', 'bad_ticket', 'too_many', 'ticket_flood'];

/* ============================================================
   الأوراق — الأسئلة والإجابة الصح بتعيش في ورقة «أوراق» جوه الشيت
   (الشيت خاص بحساب 3ly). مش في كود الموقع ومش في كود السكريبت نفسه،
   لأن الاتنين منشورين على النت. الصفحة بتاخد نسخة من غير إجابة صح.
   ============================================================ */

var PAPER_TAB = 'أوراق';
var PAPER_HEADER = ['الامتحان', 'رقم', 'النص', 'الاختيارات', 'الإجابة', 'المقطع', 'النوع', 'العنوان', 'المصدر'];
var PAPER_COL = { exam: 1, n: 2, text: 3, options: 4, correct: 5, passage: 6, kind: 7, title: 8, source: 9 };

/* ورقة «أوراق»: بتتعمل لوحدها أول مرة، وعناوينها ثابتة. */
function papersSheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(PAPER_TAB);
  if (!sheet) {
    var all = ss.getSheets();
    for (var s = 0; s < all.length; s++) {
      if (headerMatches_(all[s], PAPER_HEADER)) { sheet = all[s]; break; }
    }
  }
  if (!sheet) sheet = ss.insertSheet(PAPER_TAB);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(PAPER_HEADER);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/* بصمة الورقة: نفس الحساب في exam.js بالظبط، عشان لو الأسئلة اللي في المتصفح
   مش هي اللي على السيرفر (نسخة قديمة في الكاش مثلًا) نرفض التصحيح بدل ما
   نطلع درجة غلط. الحساب على أرقام الحروف (UTF-16) فمفيش مشكلة ترميز. */
function paperSig_(questions) {
  var s = '';
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i];
    s += q.n + '\u0001' + q.text + '\u0001' + (q.options || []).join('\u0002') +
         '\u0001' + (q.kind || 'mcq') + '\u0001' + (q.passage || '') + '\u0003';
  }
  return hash32_(s + '\u0005' + answersRev_(questions));
}

/* البصمة القديمة (من غير النوع والمقطع). مقبولة مؤقتًا للصفحات اللي لسه
   في الكاش، وبعد ما الكاش يتحدّث ممكن تتشال. */
function paperSigLegacy_(questions) {
  var s = '';
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i];
    s += q.n + '\u0001' + q.text + '\u0001' + (q.options || []).join('\u0002') + '\u0003';
  }
  return hash32_(s);
}

function hash32_(str) {
  var h = 0x811c9dc5;
  for (var k = 0; k < str.length; k++) {
    h ^= str.charCodeAt(k);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  var hex = h.toString(16);
  while (hex.length < 8) hex = '0' + hex;
  return hex;
}

/* قراءة كل الأوراق من الشيت مرة واحدة.
   بترجّع {id: {id, title, questions, count, mcq, sig}}. */
function readPapers_() {
  var sheet = papersSheet_();
  var last = sheet.getLastRow();
  var out = {};
  var broken = {};   /* امتحان فيه صف غلط: بنرفضه كله، مش بنتخطى السؤال */
  if (last < 2) return out;
  var rows = sheet.getRange(2, 1, last - 1, PAPER_HEADER.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var id = String(r[PAPER_COL.exam - 1] == null ? '' : r[PAPER_COL.exam - 1]).trim();
    if (!id) continue;
    var paper = out[id];
    if (!paper) paper = out[id] = { id: id, title: '', questions: [], broken: '' };
    var title = String(r[PAPER_COL.title - 1] == null ? '' : r[PAPER_COL.title - 1]).trim();
    if (!paper.title && title) paper.title = title;
    if (paper.broken) continue;

    var text = String(r[PAPER_COL.text - 1] == null ? '' : r[PAPER_COL.text - 1]).trim();
    var n = Number(r[PAPER_COL.n - 1]);
    if (!text) { paper.broken = 'empty_text_row_' + (i + 2); continue; }
    if (!isFinite(n) || n <= 0 || n % 1 !== 0) { paper.broken = 'bad_number_row_' + (i + 2); continue; }

    var kind = String(r[PAPER_COL.kind - 1] || '').trim() === 'written' ? 'written' : 'mcq';
    var rawOptions = String(r[PAPER_COL.options - 1] == null ? '' : r[PAPER_COL.options - 1]).trim();
    var options = [];
    if (rawOptions) {
      try { options = JSON.parse(rawOptions) || []; } catch (e) { options = []; }
      if (!Array.isArray(options)) options = [];
    }
    var opts = [];
    var emptyOption = false;
    for (var k = 0; k < options.length; k++) {
      var opt = String(options[k] == null ? '' : options[k]).trim();
      if (!opt) emptyOption = true;
      opts.push(opt);
    }
    var rawCorrect = r[PAPER_COL.correct - 1];
    var correct = (rawCorrect === '' || rawCorrect == null) ? -1 : Number(rawCorrect);

    if (kind === 'written') {
      if (!opts.length) { /* عادي: سؤال كتابة من غير اختيارات */ }
    } else {
      if (opts.length < 2 || opts.length > 6 || emptyOption) { paper.broken = 'bad_options_row_' + (i + 2); continue; }
      if (!isFinite(correct) || correct % 1 !== 0 || correct < 0 || correct >= opts.length) {
        paper.broken = 'bad_answer_row_' + (i + 2);
        continue;
      }
    }
    paper.questions.push({
      n: n,
      text: text,
      options: opts,
      correct: kind === 'written' ? -1 : correct,
      passage: String(r[PAPER_COL.passage - 1] || '').trim(),
      kind: kind
    });
  }
  for (var key in out) {
    if (!Object.prototype.hasOwnProperty.call(out, key)) continue;
    var p = out[key];
    if (p.broken || !p.questions.length) { delete out[key]; continue; }
    p.questions.sort(function (a, b) { return a.n - b.n; });
    /* الترقيم لازم يكون ١..ن بالظبط ومن غير تكرار، وإلا الورقة مش موثوقة. */
    var okNumbering = true;
    for (var j = 0; j < p.questions.length; j++) {
      if (p.questions[j].n !== j + 1) { okNumbering = false; break; }
    }
    if (!okNumbering) { delete out[key]; continue; }
    p.count = p.questions.length;
    var mcq = 0;
    for (var m = 0; m < p.questions.length; m++) {
      if (p.questions[m].kind !== 'written') mcq++;
    }
    p.mcq = mcq;
    p.sig = paperSig_(p.questions);
    p.sigLegacy = paperSigLegacy_(p.questions);
    delete p.broken;
  }
  return out;
}

function paperById_(id) {
  if (!id) return null;
  var all = readPapers_();
  return all[id] || null;
}

/* للصفحات القديمة اللي بتبعت اسم الامتحان بس (من غير معرّف). */
function paperByTitle_(title) {
  if (!title) return null;
  var all = readPapers_();
  for (var id in all) {
    if (!Object.prototype.hasOwnProperty.call(all, id)) continue;
    if (all[id].title && all[id].title === title) return all[id];
  }
  return null;
}

/* ============================================================
   لوحة المعلّم: التحقق من كلمة السر بيحصل هنا على السيرفر.
   الصفحة بتبعت الكلمة، وإحنا بنرد {ok:true} وتوكن بس لو الكلمة صح.
   التوكن بيقعد في كاش السكربت ٦ ساعات، وبيه الصفحة بتقرا النتايج من غير
   ما كلمة السر تتحفظ في المتصفح.
   مفيش أي كلمة سر في ملفات الموقع المنشورة.
   ============================================================ */

var ADMIN_SESSION_SECONDS = 21600;   /* ٦ ساعات */

/* لو فيه مشكلة في كلمة السر بترجّع كود الخطأ، ولو الكلمة صح بترجّع نص فاضي.
   القفل بمدة ثابتة: أول ما العداد يوصل LOGIN_TRIES بنقفل LOGIN_WINDOW_SECONDS
   من اللحظة دي، وأي محاولة غلط بعد كده مابتطوّلش القفل (قبل كده كان كل غلط
   بيعيد العداد من الأول، فأي حد يقدر يقفل لوحة المعلّم على طول). */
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
    var now = new Date().getTime();
    var until = Number(cache.get('adminLockUntil') || 0);
    /* القفل شغال: بنرفض كل حاجة لحد ما وقته يخلص، ومش بنمدده. */
    if (until > now) return 'too_many';

    if (String(pass) !== TEACHER_PASSWORD) {
      var tries = Number(cache.get('adminTries') || 0) + 1;
      if (tries >= LOGIN_TRIES) {
        cache.put('adminLockUntil', String(now + LOGIN_WINDOW_SECONDS * 1000), LOGIN_WINDOW_SECONDS);
        cache.remove('adminTries');
        return 'too_many';
      }
      cache.put('adminTries', String(tries), LOGIN_WINDOW_SECONDS);
      return 'wrong_password';
    }

    cache.remove('adminTries');
    cache.remove('adminLockUntil');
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
    /* الطالب اللي ساب السؤال فاضي مش «مستني تصحيح»: مفيش حاجة تتصحح أصلًا.
       كان بيتعدّ، فالرقم اللي المعلّم شايفه يفضل أكبر من الحقيقة على طول. */
    if (String(rows[i][6] == null ? '' : rows[i][6]).trim() === WRITTEN_EMPTY) continue;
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
    blocked: rejectedToday_(),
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
  if (String(p.action || '') === 'papers') return papers_(p);
  if (String(p.action || '') === 'pending') return pending_(p);
  if (String(p.action || '') === 'recalc') return recalc_(p);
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
  if (action === 'papers') return papers_(data);
  if (action === 'ticket') return issueTicket_(data);
  if (action === 'submit') return submit_(data);
  if (action === 'save') return saveAttempt_(data);
  if (action === 'mine') return mine_(data);
  if (action === 'adminLogin') return adminLogin_(data);
  if (action === 'list') return adminList_(data);
  if (action === 'msg') return msg_(data);
  if (action === 'messages') return messages_(data);
  if (action === 'reply') return reply_(data);
  if (action === 'mine_msgs') return mineMessages_(data);
  if (action === 'logout') return adminLogout_(data);
  if (action === 'recalc') return recalc_(data);
  if (action === 'pending') return pending_(data);
  return json({ ok: false, error: 'unknown_action' });
}

/* ورقة للعرض: نفس الأسئلة والاختيارات بالترتيب، من غير correct. */
function paper_(data) {
  var paper = paperById_(clean_(data.exam, MAX_EXAM));
  if (!paper) return json({ ok: false, error: 'unknown_exam' });
  var questions = [];
  for (var i = 0; i < paper.questions.length; i++) {
    var q = paper.questions[i];
    var item = { n: q.n, text: q.text, options: q.options };
    if (q.kind === 'written') item.kind = 'written';
    if (q.passage) item.passage = q.passage;
    questions.push(item);
  }
  return json({
    ok: true,
    version: SCRIPT_VERSION,
    paper: {
      id: paper.id,
      title: paper.title,
      count: paper.count,
      mcq: paper.mcq,
      sig: paper.sig,
      questions: questions
    }
  });
}

/* كل الأوراق: الأرقام والبصمة بس، من غير أي سؤال ولا إجابة.
   الفحص (scripts/check-papers.js) بيستخدمها عشان يتأكد إن اللي على السيرفر
   هو هو اللي في papers.js بنفس الترتيب. */
function papers_(data) {
  var all = readPapers_();
  var out = [];
  for (var id in all) {
    if (!Object.prototype.hasOwnProperty.call(all, id)) continue;
    out.push({ id: id, title: all[id].title, count: all[id].count, mcq: all[id].mcq, sig: all[id].sig });
  }
  out.sort(function (a, b) { return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0); });
  return json({ ok: true, version: SCRIPT_VERSION, count: out.length, exams: out });
}

/* تصحيح على السيرفر: بنستلم اختيارات الطالب، بنحسب الدرجة والغلط هنا.
   الإجابة الصح بترجع بس للأسئلة اللي الطالب غلط فيها (عشان «اعرف غلطك»). */
function submit_(data) {
  var id = clean_(data.exam, MAX_EXAM);
  var paper = paperById_(id);
  if (!paper) return json({ ok: false, error: 'unknown_exam' });

  var name = clean_(data.name, MAX_NAME);
  var studentId = clean_(data.studentId, 64);
  var attemptId = clean_(data.attemptId, 64);
  var answers = data.answers && typeof data.answers === 'object' ? data.answers : null;
  var sig = clean_(data.sig, 40);
  var deviceKey = clean_(data.deviceKey, 64);

  if (!name) return json({ ok: false, error: 'missing' });
  /* الاسم لازم يبقى اسم طالب حقيقي: حروف عربي/إنجليزي، من غير أرقام ولا
     رموز ولا لينكات. اللي مش كده بيترفض قبل ما يوصل للشيت. */
  var nameProblem = nameProblem_(name);
  if (nameProblem) {
    noteReject_(nameProblem, name, id, deviceKey);
    return json({ ok: false, error: nameProblem });
  }
  if (studentId.length < MIN_ID) {
    noteReject_('no_id', name, id, deviceKey);
    return json({ ok: false, error: 'no_id' });
  }
  if (attemptId.length < 8) {
    noteReject_('no_attempt', name, id, deviceKey);
    return json({ ok: false, error: 'no_attempt' });
  }
  if (!answers) return json({ ok: false, error: 'no_answers' });
  if (!sig) return json({ ok: false, error: 'no_sig' });
  if (deviceKey.length < MIN_ID) {
    noteReject_('no_device', name, id, deviceKey);
    return json({ ok: false, error: 'no_device' });
  }
  /* الورقة اللي في المتصفح لازم تكون هي نفسها اللي هنا، بنفس الترتيب. */
  if (sig !== paper.sig && sig !== paper.sigLegacy) {
    noteReject_('paper_mismatch', name, id, deviceKey);
    return json({ ok: false, error: 'paper_mismatch', sig: paper.sig });
  }
  /* فحص رخيص للتذكرة قبل أي قراءة للشيت أو قفل: التوقيع والكاش. الفحص
     النهائي (الحرق والكتابة) جوه القفل تحت. كده طلب بتذكرة باطلة مابيقراش
     الشيت ولا بيقفل التسليم على حد. */
  var preTicket = ticketCheck_(data.ticket, id, sig, studentId, attemptId, deviceKey);
  if (!preTicket.ok) {
    noteReject_(preTicket.error, name, id, deviceKey);
    return json({ ok: false, error: preTicket.error });
  }

  var score = 0;
  var total = 0;
  var wrong = [];
  var review = [];

  for (var i = 0; i < paper.questions.length; i++) {
    var q = paper.questions[i];
    /* الأسئلة الكتابية مش بتتصحح هنا: بتروح للمعلّم في ورقة «إجابات كتابة». */
    if (q.kind === 'written') continue;
    total++;
    var raw = answers[String(q.n)];
    var pick = (raw === null || raw === undefined || String(raw).trim() === '') ? null : Number(raw);
    if (pick === null || !isFinite(pick) || pick % 1 !== 0 || pick < 0 || pick >= q.options.length) pick = null;
    if (pick === q.correct) { score++; continue; }
    wrong.push(q.n);
    /* الإجابة الصح بترجع بس لو الطالب جاوب فعلًا. سؤال فاضي = مفيش إجابة
       صح في الرد، عشان محدش يستخرج المفتاح بطلب كله فاضي. */
    review.push({
      n: q.n,
      text: q.text,
      correct: pick === null ? '' : q.options[q.correct],
      picked: pick === null ? '' : q.options[pick],
      unanswered: pick === null
    });
  }

  var writtenItems = normalizeWritten_(data);
  var aHash = answersHash_(answers, writtenItems);
  var written = writeRow_(
    name,
    paper.title || id,
    score,
    total,
    wrong,
    studentId,
    attemptId,
    writtenItems,
    id,
    deviceKey,
    sig,
    data.ticket,
    aHash
  );
  if (written.busy) return json({ ok: false, error: 'busy' });
  /* التذكرة بتتفحص جوه قفل الكتابة (تحت)، وبنرجّع سبب الرفض زي ما هو. */
  if (written.ticketError) {
    noteReject_(written.ticketError, name, id, deviceKey);
    return json({ ok: false, error: written.ticketError });
  }
  if (written.limited) {
    noteReject_('too_many', name, id, deviceKey);
    return json({ ok: false, error: 'too_many' });
  }
  if (written.conflict) return json({ ok: false, error: 'attempt_conflict' });

  /* المحاولة اتسجلت قبل كده: بنرجّع الدرجة الأصلية من الشيت، مش حساب جديد. */
  if (written.duplicate) {
    var stored = written.stored || {};
    return json({
      ok: true,
      version: SCRIPT_VERSION,
      exam: id,
      score: stored.score == null ? null : stored.score,
      total: stored.total == null ? total : stored.total,
      wrong: stored.wrong || [],
      review: [],
      duplicate: true,
      stored: true,
      repeat: !!written.repeat,
      written: 0
    });
  }

  return json({
    ok: true,
    version: SCRIPT_VERSION,
    exam: id,
    score: score,
    total: total,
    wrong: wrong,
    review: review,
    duplicate: false,
    repeat: !!written.repeat,
    written: written.written || 0
  });
}

/* سقف التسليمات لنفس الجهاز في الساعة واليوم.
   بيتنادى من جوه writeRow_ (تحت القفل) وبعد فحص التكرار، فمش بيتنفذ لمحاولة
   مسجلة قبل كده، والعدّين متسلسلين. عدّاد اليوم في ScriptProperties لأن
   الكاش أقصى مدة فيه ٦ ساعات. */
function countSubmit_(studentId, deviceKey) {
  var hourBucket = Math.floor(Date.now() / 3600000);
  var day = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
  /* السقف بيتحسب للجهاز مش لرقم الطالب. من غير مفتاح جهاز (صفحة قديمة)
     فيه مسار توافق بسقف أقل بكتير. */
  var key = deviceKey ? 'd:' + deviceKey : 's:' + studentId;
  var dayCap = deviceKey ? SUB_PER_DAY : SUB_PER_DAY_COMPAT;
  var hourKey = key + '|' + hourBucket;
  try {
    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty('sub_daily');
    var data = null;
    if (raw) {
      try { data = JSON.parse(raw); } catch (e) { data = null; }
    }
    /* يوم جديد: بنصفّر العدّادين مع بعض. */
    if (!data || data.day !== day || !data.counts || !data.hours) data = { day: day, counts: {}, hours: {} };

    var dayCount = Number(data.counts[key] || 0);
    var hourCount = Number(data.hours[hourKey] || 0);
    if (dayCount >= dayCap) return false;
    if (hourCount >= SUB_PER_HOUR) return false;

    /* عدّاد الساعة واليوم بيتكتبوا في خاصية واحدة: يا الاتنين يتحدّثوا يا ولا
       واحد، فمفيش زيادة يومية من غير تسليم ولا تجاوز للسقف بسبب فشل الكاش. */
    data.counts[key] = dayCount + 1;
    data.hours[hourKey] = hourCount + 1;
    props.setProperty('sub_daily', JSON.stringify(data));
    return true;
  } catch (e) {
    /* فشل العدّاد مش سبب للسماح: بنمنع التسليم، والطالب يعيد المحاولة.
       المحاولة محفوظة على جهازه وبتتبعت لوحدها لما النت يرجع. */
    return false;
  }
}

/* بصمة مفتاح الإجابات: بتتغير لو أي إجابة صح اتعدلت في الشيت، حتى لو
   نص السؤال والاختيارات زي ما هم. مش بتكشف المفتاح لأنها hash بس. */
function answersRev_(questions) {
  var s = '';
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i];
    var c = q.kind === 'written' ? -1 : (q.correct == null ? -1 : q.correct);
    s += q.n + ':' + c + ';';
  }
  return hash32_(s);
}

/* عناوين أول صف مطابقة للعناوين المتوقعة؟ بنستخدمها عشان نلاقي تاب اتغير اسمه. */
function headerMatches_(sheet, header) {
  if (!sheet || sheet.getLastRow() < 1) return false;
  if (sheet.getLastColumn() < header.length) return false;
  var row = sheet.getRange(1, 1, 1, header.length).getValues()[0];
  for (var i = 0; i < header.length; i++) {
    if (String(row[i] == null ? '' : row[i]).trim() !== header[i]) return false;
  }
  return true;
}

function sheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(TAB);
  /* لو التاب مش بالاسم ده: بندوّر على تاب عناوينه عناوين النتايج (اتغير اسمه
     مثلًا)، وبعد كده بنعمل واحد جديد. مفيش getActiveSheet هنا، عشان ما نكتبش
     في ورقة تانية بالغلط لمجرد إنها اللي مفتوحة قدام حد. */
  if (!sheet) {
    var all = ss.getSheets();
    for (var s = 0; s < all.length; s++) {
      if (headerMatches_(all[s], HEADER)) { sheet = all[s]; break; }
    }
  }
  if (!sheet) sheet = ss.insertSheet(TAB);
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
  for (var i = 0; i < wrong.length; i++) {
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

/* بيدوّر على تاب «إجابات كتابة» من غير ما يعمله لو مش موجود (للقراءة بس). */
function findWrittenSheet_() {
  return SpreadsheetApp.openById(SHEET_ID).getSheetByName(WRITTEN_TAB);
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
    /* منع التكرار بالمفتاح المركّب: الطالب + المحاولة + الامتحان. */
    var ids = sheet.getRange(2, 9, last - 1, 3).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][1]) !== attemptId) continue;
      if (String(ids[i][0]).trim() !== studentId) continue;
      if (String(ids[i][2]).trim() !== String(examId || '')) continue;
      return 0;                                                 /* اتكتبت خلاص */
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
function writeRow_(name, exam, score, total, wrong, studentId, attemptId, written, examId, deviceKey, sig, ticketValue, answersHash) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { duplicate: false, repeat: false, busy: true, written: 0 };

  try {
    var sheet = sheet_();
    var last = sheet.getLastRow();
    var width = Math.min(sheet.getMaxColumns(), HEADER.length);
    /* بنقرأ معرّف الطالب (٨) ومعرّف المحاولة (٩) واسم الامتحان (٣) على الأقل. */
    var rows = last > 1 ? sheet.getRange(2, 1, last - 1, width).getValues() : [];

    /* فحص واحد لكل الصفوف: التكرار، وعدّاد اليوم لكل اسم/امتحان، والسقف
       العام. العدّ من الشيت نفسه مش من كاش، فمش بيضيع ولا بيرجع صفر. */
    var sameExam = 0;
    var already = null;
    var day = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
    var hourAgo = new Date().getTime() - 3600000;
    var wantName = normName_(name);
    var todayName = 0;
    var todayNameExam = 0;
    var todayTotal = 0;
    var hourTotal = 0;
    for (var i = 0; i < rows.length; i++) {
      var rowExamId = String(rows[i][11] == null ? '' : rows[i][11]).trim();
      /* الامتحان: بالمعرّف لو موجود، وإلا بعنوانه (للصفوف القديمة). */
      var samePaper = rowExamId ? rowExamId === String(examId || '') : String(rows[i][2]) === exam;
      var rowAt = rowTime_(rows[i][0]);
      if (rowAt) {
        if (rowAt >= hourAgo) hourTotal++;
        if (Utilities.formatDate(new Date(rowAt), 'Africa/Cairo', 'yyyy-MM-dd') === day) {
          todayTotal++;
          if (normName_(rows[i][1]) === wantName) {
            todayName++;
            if (samePaper) todayNameExam++;
          }
        }
      }
      if (String(rows[i][7]) !== studentId) continue;          /* معرّف الطالب */
      /* نفس المحاولة = نفس الطالب + نفس المحاولة + نفس الامتحان. */
      if (String(rows[i][8]) === attemptId && samePaper) already = rows[i];
      if (samePaper) sameExam++;
    }

    /* التذكرة بتتفحص هنا جوه القفل، مربوطة بالورقة والجهاز والطالب والمحاولة.
       كده طلبين متزامنين بنفس التذكرة مايعدّوش: واحد بس بيلاقيها في الكاش. */
    var ticket = ticketCheck_(ticketValue, examId, sig, studentId, attemptId, deviceKey);

    /* نفس المحاولة اتبعتت تاني (دبل كليك أو نت قطع وردّت) — مش بنسجّل صف
       جديد، وبنرجّع الدرجة الأصلية اللي في الشيت زي ما هي. */
    if (already) {
      /* المحاولة مسجلة قبل كده: مفيش صف جديد، بس التذكرة لازم تكون صالحة
         (الصفحة بتطلب واحدة جديدة لو القديمة اتحرقت). */
      if (!ticket.ok) return { duplicate: false, repeat: false, ticketError: ticket.error, written: 0 };
      var storedWrong = String(already[10] || '')
        .split(/[,،]/)
        .map(function (v) { return v.trim().replace(/^'/, ''); })
        .filter(function (v) { return v !== ''; });
      /* فشل جزئي: الصف اتسجل وإجابات الكتابي لأ. بنكملها هنا قبل ما نرجّع
         نتيجة التكرار، وإلا كانت هتفضل ناقصة للأبد. */
      /* نفس معرّف المحاولة بإجابات مختلفة = مش إعادة إرسال، ده تعارض.
         المقارنة الأساسية ببصمة الإجابات اللي اتحفظت وقت الكتابة؛ لو مش
         موجودة (صف قديم أو الكاش ضاع) بنرجع للدرجة وقائمة الغلط. */
      var storedScore = num_(already[3]);
      var storedHash = '';
      try {
        storedHash = String(CacheService.getScriptCache().get('ah:' + studentId + '|' + attemptId) || '');
      } catch (e3) { storedHash = ''; }
      var conflict = false;
      if (storedHash && answersHash) {
        conflict = storedHash !== String(answersHash);
      } else {
        var sameWrong = storedWrong.join(',') === wrong.map(String).join(',');
        conflict = storedScore !== null && (Number(storedScore) !== Number(score) || !sameWrong);
      }
      if (conflict) return { duplicate: false, repeat: false, conflict: true, written: 0 };
      var doneWritten = writeWritten_(written, name, exam, studentId, attemptId, examId);
      return {
        duplicate: true,
        repeat: sameExam > 1,
        written: doneWritten,
        stored: { score: storedScore, total: num_(already[4]), wrong: storedWrong }
      };
    }

    if (!ticket.ok) return { duplicate: false, repeat: false, ticketError: ticket.error, written: 0 };

    /* السقوف بتتحسب بعد فحص التكرار: المحاولة المكررة مابتاكلش من السقف.
       سقف الاسم والامتحان والسقف العام من صفوف الشيت (فوق)، وسقف الجهاز
       من ScriptProperties زي الأول. */
    if (todayName >= SUB_PER_NAME_DAY || todayNameExam >= SUB_PER_NAME_EXAM_DAY ||
        todayTotal >= SUB_TOTAL_PER_DAY || hourTotal >= SUB_TOTAL_PER_HOUR) {
      return { duplicate: false, repeat: false, limited: true, written: 0 };
    }
    if (!countSubmit_(studentId, deviceKey)) return { duplicate: false, repeat: false, limited: true, written: 0 };

    /* التذكرة بتتحرق قبل الكتابة: مفيش استخدام تاني ليها، ولو الكتابة فشلت
       الصفحة بتطلب تذكرة جديدة وتعيد بنفس معرّف المحاولة. */
    ticketBurn_(ticket.nonce);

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
      "'" + wrong.join('، '),
      examId || '',
      deviceKey || ''
    ]);

    /* بصمة الإجابات بتتحفظ بعد الكتابة، عشان إعادة الإرسال بنفس المحاولة
       تتقارن بيها. مدة ٦ ساعات كافية جدًا لأي إعادة إرسال. */
    try {
      if (answersHash) CacheService.getScriptCache().put('ah:' + studentId + '|' + attemptId, String(answersHash), 21600);
    } catch (e4) {}

    var writtenRows = writeWritten_(written, name, exam, studentId, attemptId, examId);

    return { duplicate: false, repeat: repeat, written: writtenRows };
  } finally {
    lock.releaseLock();
  }
}

/* إعادة حساب عمود النسبة (٦) من الدرجة (٤) والمنهج (٥)، وقفل حالة الإجابات الكتابة
   اللي اتكتبت درجتها. بتتنادى بعد التصحيح اليدوي في الشيت. */
function recalc_(data) {
  /* نفس حماية list: توكن المعلّم أو كلمة السر. قبل كده كان أي حد يقدر ينادي
     عليه من لينك ويعيد كتابة عمود النسبة. */
  var problem = adminAuth_(data);
  if (problem) return json({ ok: false, error: problem });

  return json(recalcBody_());
}

/* الشغل نفسه، من غير تحقق — بيتنادى من recalc_ بعد التحقق، أو من المحرر. */
function recalcBody_() {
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

  return { ok: true, version: SCRIPT_VERSION, percents: updated, writtenClosed: closed };
}

/* تشغيل من محرر Apps Script بس (مش من الموقع): اختار الدالة دي واضغط Run.
   مفيدة بعد ما تصحح إجابات كتابة بإيدك في الشيت. */
function recalcFromEditor() {
  var out = recalcBody_();
  Logger.log(out);
  return out;
}

/* كام إجابة كتابة لسه من غير درجة — رقم بس، من غير أي بيانات طلبة. */
function pending_() {
  /* قراءة بس: لو التاب مش موجود الرقم صفر، مش بنكريه. */
  var sheet = findWrittenSheet_();
  var last = sheet ? sheet.getLastRow() : 0;
  if (last < 2) return json({ ok: true, version: SCRIPT_VERSION, pending: 0 });

  var rows = sheet.getRange(2, 7, last - 1, 2).getValues();   /* الحالة + الدرجة */
  var pending = 0;
  for (var i = 0; i < rows.length; i++) {
    var grade = String(rows[i][1] == null ? '' : rows[i][1]).trim();
    if (grade !== '') continue;                                                   /* اتصححت */
    if (String(rows[i][0] == null ? '' : rows[i][0]).trim() === WRITTEN_EMPTY) continue;  /* فاضية */
    pending++;
  }
  return json({ ok: true, version: SCRIPT_VERSION, pending: pending });
}

/* ---------- رسايل الطلبة ---------- */

/* نص الرسالة: بنسيب السطور الجديدة (الطالب بيكتب فقرة)، وبنشيل أي فراغات
   زيادة، وبنحدّد الطول. مش بنستخدم clean_ لأنه بيمسح السطور. */
function msgText_(value, max) {
  return String(value == null ? '' : value)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

/* بيدوّر على ورقة «رسايل» من غير ما يعملها (للقراءة بس). */
function findMessagesSheet_() {
  return SpreadsheetApp.openById(SHEET_ID).getSheetByName(MSG_TAB);
}

/* ورقة «رسايل» — بتتعمل لوحدها أول مرة، ومفيش عمود بيتغير مكانه. */
function messagesSheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(MSG_TAB);
  if (!sheet) sheet = ss.insertSheet(MSG_TAB);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(MSG_HEADER);
    sheet.setFrozenRows(1);
    return sheet;
  }
  var width = sheet.getLastColumn();
  if (width < MSG_HEADER.length) {
    sheet.getRange(1, width + 1, 1, MSG_HEADER.length - width)
      .setValues([MSG_HEADER.slice(width)]);
  }
  return sheet;
}

/* توقيت الشيت نفسه. الصفوف بتتخزن في جوجل كتاريخ، ولو عرضناها بتوقيت القاهرة
   والساعة في الشيت على توقيت تاني تطلع غلط (كانت بتطلع +٢ ساعات). */
function sheetTimeZone_() {
  try {
    var tz = SpreadsheetApp.openById(SHEET_ID).getSpreadsheetTimeZone();
    if (tz) return tz;
  } catch (e) {}
  return 'Africa/Cairo';
}

/* التاريخ والوقت من خلية: تاريخ أو نص، بيتعرض زي ما الشيت بيعرضه. */
function stamp_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, sheetTimeZone_(), 'yyyy-MM-dd HH:mm');
  }
  var text = String(value == null ? '' : value).trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text)) return text.slice(0, 16).replace('T', ' ');
  return text;
}

/* رسالة من طالب. مفيش توكن هنا: الطلبة هما اللي بيبعتوا.
   الحماية: طول محدود، نوع من قايمة معروفة، وفاصل زمني + سقف في الساعة لنفس الجهاز.
   الرد مابيرجّعش أي حاجة عن الشيت ولا عن باقي الرسايل. */
function msg_(data) {
  var name = clean_(data.name, MAX_NAME);
  var text = msgText_(data.text, MAX_MSG);
  var exam = clean_(data.exam, MAX_EXAM);
  var studentId = clean_(data.studentId, 64);
  var kind = clean_(data.kind, 20);
  if (MSG_KINDS.indexOf(kind) < 0) kind = MSG_KIND_DEFAULT;

  if (!name) return json({ ok: false, error: 'missing_name' });
  if (text.length < 3) return json({ ok: false, error: 'short_message' });
  if (studentId.length < MIN_ID) return json({ ok: false, error: 'no_id' });

  var cache = CacheService.getScriptCache();
  var now = new Date().getTime();
  var last = Number(cache.get('msgAt:' + studentId) || 0);
  if (last && now - last < MSG_GAP_SECONDS * 1000) return json({ ok: false, error: 'too_fast' });
  var sent = Number(cache.get('msgCount:' + studentId) || 0);
  if (sent >= MSG_PER_HOUR) return json({ ok: false, error: 'too_many' });
  var total = Number(cache.get('msgTotal') || 0);
  if (total >= MSG_PER_HOUR_TOTAL) return json({ ok: false, error: 'too_many' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json({ ok: false, error: 'busy' });
  try {
    var sheet = messagesSheet_();
    var row = sheet.getLastRow() + 1;
    /* معرّف الطالب ومعرّف الرسالة لازم يفضلوا نص، زي باقي الأوراق. */
    sheet.getRange(row, MSG_COL.student).setNumberFormat('@');
    sheet.getRange(row, MSG_COL.id).setNumberFormat('@');
    sheet.appendRow([
      Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss'),
      name,
      kind,
      exam,
      text,
      studentId,
      '',
      '',
      'msg-' + Utilities.getUuid()
    ]);
  } finally {
    lock.releaseLock();
  }

  /* العداد بيتكتب بعد ما الصف يتكتب، عشان رسالة فشلت ماتحسبش على الطالب. */
  cache.put('msgAt:' + studentId, String(now), MSG_GAP_SECONDS * 2);
  cache.put('msgCount:' + studentId, String(sent + 1), 3600);
  cache.put('msgTotal', String(total + 1), 3600);

  return json({ ok: true, version: SCRIPT_VERSION });
}

/* رسايل الطلبة للوحة المعلّم، الأحدث الأول. زي list: محتاجة كلمة السر أو التوكن. */
function messages_(data) {
  var problem = adminAuth_(data);
  if (problem) return json({ ok: false, error: problem });

  var sheet = findMessagesSheet_();
  var last = sheet ? sheet.getLastRow() : 0;
  if (last < 2) return json({ ok: true, version: SCRIPT_VERSION, count: 0, rows: [] });

  var width = Math.min(sheet.getMaxColumns(), MSG_HEADER.length);
  var startRow = Math.max(2, last - MSG_LIST_CAP + 1);
  var rows = sheet.getRange(startRow, 1, last - startRow + 1, width).getValues();

  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    out.push({
      at: stamp_(r[0]),
      name: String(r[MSG_COL.name - 1] == null ? '' : r[MSG_COL.name - 1]).trim(),
      kind: String(r[MSG_COL.kind - 1] == null ? '' : r[MSG_COL.kind - 1]).trim(),
      exam: String(r[MSG_COL.exam - 1] == null ? '' : r[MSG_COL.exam - 1]).trim(),
      text: String(r[MSG_COL.text - 1] == null ? '' : r[MSG_COL.text - 1]).trim(),
      id: String(r[MSG_COL.id - 1] == null ? '' : r[MSG_COL.id - 1]).trim(),
      reply: String(r[MSG_COL.reply - 1] == null ? '' : r[MSG_COL.reply - 1]).trim(),
      repliedAt: stamp_(r[MSG_COL.repliedAt - 1]),
      t: rowTime_(r[0]),
      /* رقم الصف في الورقة: رسايل في نفس الثانية بتترتب بالأحدث الأول كمان،
         وبيستعمل كرجوع احتياطي لو الرسالة قديمة ومن غير معرّف. */
      row: startRow + i,
      i: i
    });
  }

  out.sort(function (a, b) { return (b.t - a.t) || (b.i - a.i); });
  for (var k = 0; k < out.length; k++) { delete out[k].t; delete out[k].i; }

  return json({ ok: true, version: SCRIPT_VERSION, count: out.length, rows: out });
}

/* رد المعلّم على رسالة: بيتكتب في نفس صف الرسالة (عمود «الرد» و«وقت الرد»).
   بيدوّر على معرّف الرسالة، ولو مش موجود (صف قديم قبل v14) بيقبل رقم الصف. */
function reply_(data) {
  var problem = adminAuth_(data);
  if (problem) return json({ ok: false, error: problem });

  var text = msgText_(data.text, MAX_MSG);
  if (!text) return json({ ok: false, error: 'short_message' });

  var id = clean_(data.id, 64);
  var wantedRow = Number(data.row) || 0;
  if (!id && !wantedRow) return json({ ok: false, error: 'no_message' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json({ ok: false, error: 'busy' });
  var stamp;
  try {
    var sheet = messagesSheet_();
    var last = sheet.getLastRow();
    if (last < 2) return json({ ok: false, error: 'no_message' });

    var ids = sheet.getRange(2, MSG_COL.id, last - 1, 1).getValues();
    var target = 0;
    for (var i = 0; i < ids.length; i++) {
      if (id && String(ids[i][0] || '').trim() === id) { target = i + 2; break; }
    }
    if (!target && wantedRow >= 2 && wantedRow <= last) {
      /* رجوع للصف نفسه (رسالة قديمة من غير معرّف). */
      var at = sheet.getRange(wantedRow, MSG_COL.text).getValue();
      if (String(at == null ? '' : at).trim()) target = wantedRow;
    }
    if (!target) return json({ ok: false, error: 'no_message' });

    stamp = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss');
    sheet.getRange(target, MSG_COL.reply).setValue(text);
    sheet.getRange(target, MSG_COL.repliedAt).setValue(stamp);
  } finally {
    lock.releaseLock();
  }

  return json({ ok: true, version: SCRIPT_VERSION, at: String(stamp || '').slice(0, 16).replace('T', ' ') });
}

/* رسايل طالب واحد وردود المعلّم عليها، بمعرّف جهازه. زي mine: من غير كلمة سر،
   وبيرجّع رسايل صاحب المعرّف ده بس. */
function mineMessages_(data) {
  var studentId = clean_(data.studentId, 64);
  if (studentId.length < MIN_ID) return json({ ok: false, error: 'no_id' });

  var sheet = findMessagesSheet_();
  var last = sheet ? sheet.getLastRow() : 0;
  if (last < 2) return json({ ok: true, version: SCRIPT_VERSION, count: 0, rows: [] });

  var width = Math.min(sheet.getMaxColumns(), MSG_HEADER.length);
  var rows = sheet.getRange(2, 1, last - 1, width).getValues();

  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[MSG_COL.student - 1] == null ? '' : r[MSG_COL.student - 1]).trim() !== studentId) continue;
    out.push({
      at: stamp_(r[0]),
      kind: String(r[MSG_COL.kind - 1] == null ? '' : r[MSG_COL.kind - 1]).trim(),
      exam: String(r[MSG_COL.exam - 1] == null ? '' : r[MSG_COL.exam - 1]).trim(),
      text: String(r[MSG_COL.text - 1] == null ? '' : r[MSG_COL.text - 1]).trim(),
      reply: String(r[MSG_COL.reply - 1] == null ? '' : r[MSG_COL.reply - 1]).trim(),
      repliedAt: stamp_(r[MSG_COL.repliedAt - 1]),
      t: rowTime_(r[0]),
      i: i
    });
  }

  out.sort(function (a, b) { return (b.t - a.t) || (b.i - a.i); });
  for (var k = 0; k < out.length; k++) { delete out[k].t; delete out[k].i; }
  if (out.length > MSG_MINE_CAP) out = out.slice(0, MSG_MINE_CAP);

  return json({ ok: true, version: SCRIPT_VERSION, count: out.length, rows: out });
}

/* كتابة فقط، للصفحات القديمة أو أي امتحان بيبعت درجته جاهزة. */
function saveAttempt_(data) {
  /* مفيش أي درجة جاهزة من المتصفح، ولا لأي امتحان. كل تصحيح لازم يعدّي على
     submit، والدرجة بتتحسب من إجابات الطالب هنا. (المسار ده سايبينه بيرد
     خطأ واضح للصفحات القديمة اللي لسه في الكاش، ومش بيسجل أي حاجة.) */
  return json({ ok: false, error: 'use_submit' });
}

/* قراءة نتيجة طالب واحد بس، بمعرّف جهازه. مفيش أسماء ولا صفوف حد تاني. */
function legacyExpired_(value) {
  var s = '';
  if (value instanceof Date && !isNaN(value.getTime())) {
    s = Utilities.formatDate(value, 'Africa/Cairo', 'yyyy-MM-dd');
  } else {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value == null ? '' : value).trim());
    if (m) {
      /* لازم يكون تاريخ حقيقي في التقويم، مش مجرد أرقام. */
      var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      var probe = new Date(Date.UTC(y, mo - 1, d));
      if (probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d) {
        s = m[1] + '-' + m[2] + '-' + m[3];
      }
    }
  }
  /* تاريخ مش معروف أو مش صالح: بنعتبره منتهي، مش صالح للأبد. */
  if (!s) return true;
  return s > LEGACY_KEY_UNTIL;
}

function mine_(data) {
  var studentId = clean_(data.studentId, 64);
  var deviceKey = clean_(data.deviceKey, 64);
  if (studentId.length < MIN_ID) return json({ ok: false, error: 'no_id' });

  var sheet = sheet_();
  var last = sheet.getLastRow();
  if (last < 2) return json({ ok: true, results: [] });

  var width = Math.min(sheet.getMaxColumns(), HEADER.length);
  var rows = sheet.getRange(2, 1, last - 1, width).getValues();

  /* درجات الأسئلة الكتابية مجمّعة بمفتاح المحاولة + الطالب + الامتحان. */
  var wByAttempt = {};
  var wSheet = findWrittenSheet_();
  var wLast = wSheet ? wSheet.getLastRow() : 0;
  if (wLast > 1) {
    var wRows = wSheet.getRange(2, 1, wLast - 1, WRITTEN_HEADER.length).getValues();
    var wAll = modelAnswers_();
    for (var k = 0; k < wRows.length; k++) {
      var aid = String(wRows[k][9] || '').trim();
      if (!aid) continue;
      var wStudent = String(wRows[k][8] || '').trim();   /* معرّف الطالب */
      var wExamId = String(wRows[k][10] || '').trim();
      var wExam = String(wRows[k][2] || '').trim();
      var key = aid + '|' + wStudent + '|' + (wExamId || wExam);
      if (!wByAttempt[key]) wByAttempt[key] = [];
      var wN = Number(wRows[k][3]) || 0;
      var wGrade = wRows[k][7] === '' || wRows[k][7] == null ? null : Number(wRows[k][7]);
      if (wGrade !== null && (!isFinite(wGrade) || wGrade < 0 || wGrade > 1)) wGrade = null;
      var wModel = wAll[wExamId] || wAll[wExam] || {};
      wByAttempt[key].push({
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
    var rowKey = String(rows[i][12] == null ? '' : rows[i][12]).trim();
    /* الصف فيه مفتاح جهاز: لازم يطابق. الصفوف القديمة (من غير مفتاح) بتتعرض
       بمعرّف الطالب زي الأول، عشان نتايج الطالب القديمة ماتختفيش. */
    if (rowKey && rowKey !== deviceKey) continue;
    /* صفوف قديمة من غير مفتاح جهاز: بتتعرض لحد تاريخ معيّن وبعدها لأ. */
    if (!rowKey && legacyExpired_(rows[i][0])) continue;
    var score = rows[i][3];
    var rowAttempt = String(rows[i][8] || '').trim();
    var rowExamId = String(rows[i][11] == null ? '' : rows[i][11]).trim();
    out.push({
      attemptId: rowAttempt,
      exam: String(rows[i][2] || ''),
      submittedAt: rows[i][0] instanceof Date
        ? Utilities.formatDate(rows[i][0], 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss')
        : String(rows[i][0] || ''),
      score: score === '' || score == null ? null : Number(score),
      total: rows[i][4] === '' ? null : Number(rows[i][4]),
      wrongCount: rows[i][9] === '' ? null : Number(rows[i][9]),
      wrong: String(rows[i][10] || '')
        .split(/[,،]/)
        .map(function (v) { return v.trim().replace(/^'/, ''); })
        .filter(function (v) { return v !== ''; }),
      written: wByAttempt[rowAttempt + '|' + studentId + '|' + (rowExamId || String(rows[i][2] || ''))] || []
    });
  }
  return json({ ok: true, results: out });
}

/* ============================================================
   تذكرة التسليم (v22)
   قبل كده submit كان بيقبل أي اسم وأي معرّف، فأي حد يعرف لينك السكريبت
   (اللي في كود الموقع) يقدر يكتب صفوف في الشيت. دلوقتي الصفحة بتطلب تذكرة
   من السيرفر قبل التسليم، والتذكرة:
     - موقّعة بـ HMAC بمفتاح سرّي في ScriptProperties (مش في الكود المنشور)،
     - مربوطة بمعرّف الورقة وبصمتها وبمفتاح الجهاز وبمعرّف الطالب والمحاولة،
     - متخزّنة في الكاش بمدة محدودة، وبتتفحص وبتتحرق جوه قفل الكتابة.
   الطالب مش بيعمل أي خطوة زيادة: الصفحة بتطلبها لوحدها وقت التسليم.
   ============================================================ */

function ticketSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SUBMIT_SECRET');
  if (!secret || secret.length < 32) {
    secret = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('SUBMIT_SECRET', secret);
  }
  return secret;
}

function ticketMac_(body) {
  var raw = Utilities.computeHmacSha256Signature(body, ticketSecret_());
  return Utilities.base64EncodeWebSafe(raw).replace(/=+$/, '');
}

/* مقارنة بوقت ثابت (مش بترجع أول حرف مختلف). */
function constantTimeEqual_(a, b) {
  a = String(a == null ? '' : a);
  b = String(b == null ? '' : b);
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* إصدار تذكرة: بترفض ورقة مش معروفة أو بصمة مش مطابقة، وبسقف لكل جهاز
   وللموقع، والعدّ تحت قفل عشان طلبين متزامنين ماياخدوش نفس الرقم. */
function issueTicket_(data) {
  var id = clean_(data.exam, MAX_EXAM);
  var paper = paperById_(id);
  if (!paper) return json({ ok: false, error: 'unknown_exam' });

  var sig = clean_(data.sig, 40);
  var deviceKey = clean_(data.deviceKey, 64);
  if (!sig || (sig !== paper.sig && sig !== paper.sigLegacy)) {
    noteReject_('paper_mismatch', '', id, deviceKey);
    return json({ ok: false, error: 'paper_mismatch', sig: paper.sig });
  }
  if (deviceKey.length < MIN_ID) return json({ ok: false, error: 'no_device' });

  var studentId = clean_(data.studentId, 64);
  var attemptId = clean_(data.attemptId, 64);
  if (studentId.length < MIN_ID) return json({ ok: false, error: 'no_id' });
  if (attemptId.length < 8) return json({ ok: false, error: 'no_attempt' });

  var cache = CacheService.getScriptCache();
  var hourBucket = Math.floor(Date.now() / 3600000);
  var devKey = 'tkd:' + deviceKey + '|' + hourBucket;
  var allKey = 'tkall:' + hourBucket;

  var lock = LockService.getScriptLock();
  var locked = false;
  try { locked = lock.tryLock(5000); } catch (e) { locked = false; }
  if (!locked) return json({ ok: false, error: 'busy' });
  try {
    var devCount = Number(cache.get(devKey) || 0);
    var allCount = Number(cache.get(allKey) || 0);
    if (devCount >= TICKET_PER_DEVICE_HOUR || allCount >= TICKET_TOTAL_HOUR) {
      noteReject_('ticket_flood', '', id, deviceKey);
      return json({ ok: false, error: 'too_many' });
    }
    cache.put(devKey, String(devCount + 1), 3600);
    cache.put(allKey, String(allCount + 1), 3600);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (e2) {} }
  }

  var nonce = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  var body = id + '\u0001' + sig + '\u0001' + deviceKey + '\u0001' + studentId + '\u0001' + attemptId +
    '\u0001' + Date.now();
  cache.put('tk:' + nonce, body, TICKET_TTL);
  return json({
    ok: true,
    version: SCRIPT_VERSION,
    ticket: nonce + '.' + ticketMac_(nonce + '\u0001' + body),
    ttl: TICKET_TTL
  });
}

/* فحص التذكرة: التوقيع + وجودها في الكاش + مطابقتها للورقة والجهاز
   والطالب والمحاولة + إن وقت إصدارها لسه في المدة. */
function ticketCheck_(value, examId, sig, studentId, attemptId, deviceKey) {
  var raw = String(value == null ? '' : value).trim();
  var dot = raw.indexOf('.');
  if (dot < 16 || raw.length > 400) return { ok: false, error: 'no_ticket' };
  var nonce = raw.slice(0, dot);
  var mac = raw.slice(dot + 1);
  if (!mac) return { ok: false, error: 'no_ticket' };

  var body = CacheService.getScriptCache().get('tk:' + nonce);
  if (!body) return { ok: false, error: 'no_ticket' };
  if (!constantTimeEqual_(mac, ticketMac_(nonce + '\u0001' + body))) {
    return { ok: false, error: 'bad_ticket' };
  }

  var parts = String(body).split('\u0001');
  if (parts.length !== 6) return { ok: false, error: 'bad_ticket' };
  if (parts[0] !== String(examId || '')) return { ok: false, error: 'bad_ticket' };
  if (parts[1] !== String(sig || '')) return { ok: false, error: 'bad_ticket' };
  if (parts[2] !== String(deviceKey || '')) return { ok: false, error: 'bad_ticket' };
  if (parts[3] !== String(studentId || '')) return { ok: false, error: 'bad_ticket' };
  if (parts[4] !== String(attemptId || '')) return { ok: false, error: 'bad_ticket' };
  var issued = Number(parts[5]);
  if (!isFinite(issued) || issued <= 0) return { ok: false, error: 'bad_ticket' };
  if (Date.now() - issued > TICKET_TTL * 1000) return { ok: false, error: 'no_ticket' };
  return { ok: true, nonce: nonce };
}

function ticketBurn_(nonce) {
  if (!nonce) return;
  try { CacheService.getScriptCache().remove('tk:' + nonce); } catch (e) {}
}

/* الاسم لازم يبقى اسم طالب حقيقي: حروف عربي/إنجليزي ومسافات وشرطة،
   من غير أرقام ولا رموز ولا لينكات، ومش حرف واحد متكرر. */
function nameProblem_(name) {
  var s = String(name == null ? '' : name).trim();
  if (s.length < 2) return 'bad_name';
  if (!/[\u0621-\u064Aa-zA-Z]/.test(s)) return 'bad_name';
  if (/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(s)) return 'bad_name';
  if (/[<>@\/\\:;=+*#$%^&|~`"\[\]{}()!?]/.test(s)) return 'bad_name';
  if (/https?:/i.test(s)) return 'bad_name';
  if (/^(.)\1+$/.test(s.replace(/\s/g, ''))) return 'bad_name';
  return '';
}

/* توحيد الاسم للمقارنة: مسافات واحدة، من غير فراغات زيادة، وحروف صغيرة. */
function normName_(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().toLowerCase();
}

/* عدّاد المحاولات المرفوضة لكل سبب في اليوم + آخر ١٥ محاولة. كتابة الخاصية
   متقيّدة بـ ٣٠ ثانية لكل سبب، عشان موجة محاولات مرفوضة ماتاكلش حصة الكتابة. */
function noteReject_(reason, name, examId, deviceKey) {
  var code = String(reason || '').slice(0, 40);
  try {
    var cache = CacheService.getScriptCache();
    var day = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
    var countKey = 'rej:' + day + ':' + code;
    cache.put(countKey, String(Number(cache.get(countKey) || 0) + 1), 21600);

    var throttleKey = 'rejlog:' + code;
    if (cache.get(throttleKey)) return;
    cache.put(throttleKey, '1', 30);

    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty('reject_log');
    var list = [];
    if (raw) {
      try { list = JSON.parse(raw) || []; } catch (e) { list = []; }
    }
    list.push({
      t: Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss'),
      r: code,
      n: String(name || '').slice(0, 40),
      e: String(examId || '').slice(0, 60),
      d: String(deviceKey || '').slice(0, 10)
    });
    while (list.length > 15) list.shift();
    props.setProperty('reject_log', JSON.stringify(list));
  } catch (e) {}
}

/* عدّاد اليوم من الكاش، بيتعرض في لوحة المعلّم (list) تحت blocked. */
function rejectedToday_() {
  var out = {};
  try {
    var cache = CacheService.getScriptCache();
    var day = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
    for (var i = 0; i < REJECT_REASONS.length; i++) {
      var n = Number(cache.get('rej:' + day + ':' + REJECT_REASONS[i]) || 0);
      if (n) out[REJECT_REASONS[i]] = n;
    }
  } catch (e) {}
  return out;
}

/* بصمة إجابات المحاولة: الاختيارات مرتّبة برقم السؤال + الإجابات الكتابية.
   بتتحفظ وقت الكتابة، وبتتقارن لو نفس معرّف المحاولة وصل تاني. */
function answersHash_(answers, written) {
  var keys = [];
  if (answers && typeof answers === 'object') {
    for (var k in answers) {
      if (!Object.prototype.hasOwnProperty.call(answers, k)) continue;
      keys.push(String(k));
    }
  }
  keys.sort(function (a, b) { return Number(a) - Number(b); });
  var s = '';
  for (var i = 0; i < keys.length; i++) {
    var v = answers[keys[i]];
    s += keys[i] + ':' + (v === null || v === undefined ? '' : String(v)) + ';';
  }
  s += '|';
  if (written && written.length) {
    for (var j = 0; j < written.length; j++) {
      s += String(written[j].n == null ? '' : written[j].n) + ':' +
        String(written[j].a == null ? '' : written[j].a).replace(/\s+/g, ' ').trim() + ';';
    }
  }
  /* SHA-256: مقاوم للتصادم، مش زي FNV-1a اللي كان في ٢٣. */
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(raw).replace(/=+$/, '');
}
