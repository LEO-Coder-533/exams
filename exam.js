/* صفحة الامتحان — بتقرا الورقة من papers.js، وبتسجّل المحاولة في نفس
 صندوق النتايج اللي على الموقع (نفس الـ localStorage) وتبعت النتيجة للشيت.

 اللينك اللي بييجي من الموقع: exam.html?student=…&exam=…&attempt=…
 الورقة بتتحدد بالـ id اللي في ?exam=.

 الصفحة فيها وضعين: «سؤال بسؤال» و«عرض الكل»، وفوقهم خريطة أسئلة بتفرّق
 بلون بين اللي الطالب جاوبه واللي لسه، ومؤقت تنازلي جنب العدّاد.
*/

(function () {
 "use strict";

 var IDENTITY_KEY = "exams.identity";
 var ATTEMPTS_KEY = "exams.attempts";
 var DRAFTS_KEY = "exams.drafts";
 var DEADLINES_KEY = "exams.deadlines";
 var ATTEMPT_IDS_KEY = "exams.attemptIds";
 var DEVICE_KEY = "exams.device";
 var MARKS = ["أ", "ب", "ج", "د"];
 var SITE_NAME = "امتحاناتي";
 var MINUTE = 60000;
 var WARN_MS = 5 * MINUTE;
 var LOW_MS = 1 * MINUTE;

 var params = new URLSearchParams(location.search);
 var examId = String(params.get("exam") || "").trim();
 var studentIdParam = String(params.get("student") || "").trim();
 var attemptId = String(params.get("attempt") || "").trim();

 var paper = (window.EXAM_PAPERS || {})[examId] || null;
 var questions = cleanQuestions(paper, examId);

 var screenEl = document.getElementById("screen");
 var subjectEl = document.getElementById("subject");
 var titleEl = document.getElementById("title");
 var topEl = document.getElementById("topbar");
 var boardEl = document.getElementById("board");
 var progressEl = document.getElementById("progress");
 var barEl = document.getElementById("bar-fill");
 var counterEl = document.getElementById("counter");
 var answeredEl = document.getElementById("answered");
 var timerEl = document.getElementById("timer");
 var timerNumEl = document.getElementById("timer-num");
 var mapBody = document.getElementById("map-body");
 var mapGrid = document.getElementById("map-grid");
 var mapToggle = document.getElementById("map-toggle");
 var modeSingleBtn = document.getElementById("mode-single");
 var modeAllBtn = document.getElementById("mode-all");
 var footEl = document.getElementById("foot");
 var prevBtn = document.getElementById("prev");
 var nextBtn = document.getElementById("next");
 var gateEl = document.getElementById("gate");
 var gateForm = document.getElementById("gate-form");
 var gateName = document.getElementById("gate-name");
 var gateNote = document.getElementById("gate-note");

 /* الحركة والهزّة من motion.js. البديل ده بيخلي الصفحة تشتغل عادي لو الملف ماحملش. */
 var motion = window.motion || {
 haptic: function () {},
 /* من غير motion.js مفيش حركة، بس تقليل الحركة لازم يتفضل محترم:
 بنقراه من إعداد الجهاز نفسه. */
 reduced: function () {
 return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 },
 onReducedChange: function () {},
 offReducedChange: function () {},
 duration: function (name, fallback) { return fallback; },
 openSheet: function (el) { if (el) el.hidden = false; },
 closeSheet: function (el, done) { if (el) el.hidden = true; if (done) done(); }
 };

 var identity = readIdentity();
 var studentId = resolveStudentId();
 var answers = {}; /* رقم السؤال -> ترتيب الاختيار */
 var current = 0;
 var mode = "single";
 var shownPassage = "";
 var passageState = {};
 var isSubmitting = false;
 var currentSubmit = null;   /* طلب التسليم الأخير، عشان الإعادة لو النت قطع */
 var mascotFloat = null;     /* الماسكوت العايم اللي بيلف في الصفحة */
 var sayPriority = 0;        /* أولوية آخر سطر اتقال */
 var sayToken = 0;           /* رقم آخر سطر، عشان مؤقت قديم مايقطعش جديد */
 var changeToken = 0;        /* رقم آخر «غيّرت إجابتك» */
 var glanced = false;       /* نظرة المؤقت في آخر ١٠ ثواني — مرة واحدة */
 var examActive = false;     /* الطالب في الأسئلة دلوقتي (مش على النتيجة) */
 var returnTimer = 0;        /* مؤقت رسالة «رجعت؟» — واحد بس */
 var encouraged = false;     /* اطمنّاه عند ٨٠٪ — مرة واحدة في المحاولة */
 var lastFocus = null;
 var deadline = 0;
 var timerId = null;
 var timeUpShown = false;
 var mapReady = false;

 /* ---------- أدوات ---------- */

 function el(tag, className, text) {
 var node = document.createElement(tag);
 if (className) node.className = className;
 if (text != null) node.textContent = text;
 return node;
 }

 /* اتجاه كل نص من النص نفسه: اللي فيه حروف عربي rtl واللي إنجليزي ltr.
    الاتجاه بيتحدد للعنصر نفسه (مع عزل bidi في الـCSS) عشان العربي مايورثش
    اتجاه الصفحة ولا يتأثر باتجاه اللي جنبه، والأقواس تطلع في مكانها الصح. */
 /* حروف عربي بس (حروف وحركات). علامات الترقيم العربي زي «،» و«؛» و«؟» مش
    حروف: النص اللي كلّه أرقام ورموز زي {−3، 3} بيتعامل LTR، وده اللي بيمنع
    الأقواس من إنها تتقلب. */
 var ARABIC_LETTERS = /[\u0621-\u065F\u0670-\u06D3\u06D5\u06E5\u06E6\u06EE\u06EF\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

 function dirOf(text) {
 return ARABIC_LETTERS.test(String(text == null ? "" : text)) ? "rtl" : "ltr";
 }

 function setDir(node, text) {
 node.setAttribute("dir", dirOf(text));
 return node;
 }

 /* المعادلات والصيغ اللاتينية جوه نص عربي بتتقلب لو سبتها RTL (الـ + والسهم
    والأرقام بيطلعوا بترتيب غلط)، فبنلف كل جزء لاتيني/رياضي في span اتجاهه ltr
    ومعزول عن النص العربي.
    الرموز اللي بتربط حاجات جوه نفس التعبير (~ | * ^) والعلامات اللي بتتركب
    على الحرف (زي الخط فوق x̄) داخلة هنا كمان عشان التعبير يفضل جزء واحد. */
 var MATH_BODY = "A-Za-z0-9\u00b2\u00b3\u00b9\u2070-\u2079\u207a-\u207f\u2080-\u2089\u02b0-\u02ff\u1d00-\u1dbf\u0370-\u03ff\u0300-\u036f\u2032-\u2033\u2200-\u22ff\u00b0\u00b7\u002b\u002d\u003d\u2212\u00d7\u00f7\u221a\u2260\u2264\u2265\u2208\u222a\u2190-\u2193~|^*()\\[\\]{}\\/.,:;% \u2060";
 var MATH_CORE = "A-Za-z0-9\u00b2\u00b3\u00b9\u2070-\u2079\u207a-\u207f\u2080-\u2089\u02b0-\u02ff\u1d00-\u1dbf\u0370-\u03ff\u2032-\u2033\u2200-\u22ff\u2190-\u2193";
 var LATIN_RUN = new RegExp("[" + MATH_BODY + "]*[" + MATH_CORE + "][" + MATH_BODY + "]*", "g");

 /* الفاصلة العربية «،» والفاصلة المنقوطة «؛» بين رقمين أو رموز جزء من نفس
    التعبير: {−3، 3} و 2، 3، 5 لازم يطلعوا زي ما هما. أما لو الفاصلة جاية بعد
    التعبير ومفيش تعبير تاني بعدها، بتفضل بره وتاخد مكانها في العربي عادي. */
 var LIST_GAP = /^\s*[\u060C\u061B]\s*$/;

 /* كل الأجزاء الرياضية في النص، بعد ما نضم اللي بينهم فاصلة عربية. */
 function mathRuns(text) {
 var runs = [];
 var m;
 LATIN_RUN.lastIndex = 0;
 while ((m = LATIN_RUN.exec(text)) !== null) {
 if (!m[0].length) { LATIN_RUN.lastIndex++; continue; }
 var start = m.index;
 var end = m.index + m[0].length;
 var prev = runs.length ? runs[runs.length - 1] : null;
 if (prev && LIST_GAP.test(text.slice(prev.end, start))) {
 prev.end = end;
 prev.text = text.slice(prev.start, end);
 } else {
 runs.push({ start: start, end: end, text: text.slice(start, end) });
 }
 }
 return runs;
 }

 /* علامات الترقيم (’ ' " , . ; : ? !) مش بتفصل كلمة عن اللي جنبها:
   بنحط Word Joiner (U+2060) عشان المتصفح ميعملش كسر سطر عندها. */
function noBreak(text) {
  return String(text == null ? "" : text)
    .replace(/([^\s])([\u2019'",.;:!?)\]])(?=\s|$)/g, "$1\u2060$2")
    .replace(/([\u2019'",.;:!?(\[])(?=[^\s])/g, "$1\u2060");
}

function richText(node, value) {
 var text = noBreak(value);
 /* نص من غير حروف عربي (إنجليزي أو رموز رياضية بس): من غير أي تقسيم،
    الحاوية نفسها dir=ltr فعلامات الترقيم تفضل في مكانها ومبتنزلش سطر لوحدها. */
 if (!ARABIC_LETTERS.test(text)) { node.textContent = text; return node; }
 var last = 0;
 var runs = mathRuns(text);
 for (var i = 0; i < runs.length; i++) {
 var run = runs[i];
 var lead = run.text.match(/^\s*/)[0].length;
 var trail = run.text.match(/\s*$/)[0].length;
 var core = run.text.slice(lead, run.text.length - trail);
 if (last < run.start + lead) node.appendChild(document.createTextNode(text.slice(last, run.start + lead)));
 if (core) {
 /* المعادلة بتاخد سطر لوحدها، والكلمة اللاتينية العادية تفضل جوه السطر. */
 var isEq = /[\u2192\u2190\u2191\u2193=+]/.test(core) || /[0-9]\s*[A-Za-z]/.test(core) || /[A-Za-z]\s*[0-9]/.test(core);
 var box = document.createElement("span");
 box.className = isEq ? "eq" : "ltr";
 box.textContent = core;
 node.appendChild(box);
 }
 last = run.start + run.text.length - trail;
 }
 if (last < text.length) node.appendChild(document.createTextNode(text.slice(last)));
 return node;
 }

 function ar(n) { return Number(n).toLocaleString("ar-EG"); }

 /* أرقام المؤقت بأرقام عربية زي باقي الصفحة، والنقطتين بتفضل زي ما هي. */
 function arDigits(text) {
 var map = { "0": "٠", "1": "١", "2": "٢", "3": "٣", "4": "٤", "5": "٥", "6": "٦", "7": "٧", "8": "٨", "9": "٩" };
 return String(text).replace(/[0-9]/g, function (d) { return map[d]; });
 }

 function pad2(n) { return (n < 10 ? "0" : "") + n; }

 function prefersReduced() {
 return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 }

 function newStudentId() {
 var rnd = "";
 if (window.crypto && window.crypto.getRandomValues) {
 var buf = new Uint8Array(12);
 window.crypto.getRandomValues(buf);
 for (var i = 0; i < buf.length; i++) rnd += ("0" + buf[i].toString(16)).slice(-2);
 } else {
 rnd = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
 }
 return "st" + Date.now().toString(36) + rnd;
 }

 function newAttemptId() {
 return "at-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
 }

 /* لينك من غير ?attempt=: بنولّد معرّف محاولة ونحفظه للطالب والامتحان دول،
    عشان إعادة تحميل الصفحة تكمّل على نفس المحاولة (نفس المسودة والوقت). */
 function stableAttemptId() {
 var key = examId + "|" + studentId;
 var all = {};
 try { all = JSON.parse(localStorage.getItem(ATTEMPT_IDS_KEY) || "{}") || {}; } catch (e) { all = {}; }
 if (typeof all[key] === "string" && all[key].trim()) return all[key];
 var fresh = newAttemptId();
 all[key] = fresh;
 try { localStorage.setItem(ATTEMPT_IDS_KEY, JSON.stringify(all)); } catch (e) {}
 return fresh;
 }

 /* الهوية: معرّف الطالب اللي في اللينك هو صاحب المحاولة. هوية الجهاز
 بتستخدم بس لو اللينك مش جايب معرّف، عشان جهاز مشترك مايسجّلش
 نتيجة الطالب اللي قبله. */
 function resolveStudentId() {
 if (studentIdParam) return studentIdParam;
 if (identity && identity.studentId) return identity.studentId;
 return newStudentId();
 }

 /* لو اللينك جاي بمعرّف طالب غير اللي محفوظ على الجهاز، الاسم المحفوظ مش
    اسم صاحب المحاولة: بنسأل تاني بدل ما ننسب المحاولة لطالب تاني. */
 function needsName() {
 if (!identity || !identity.name) return true;
 if (studentIdParam && identity.studentId && identity.studentId !== studentIdParam) return true;
 return false;
 }

 function cleanQuestions(source, id) {
 if (!source || !Array.isArray(source.questions)) return [];
 var out = [];
 var seen = {};
 source.questions.forEach(function (q, i) {
 if (!q || typeof q.text !== "string" || !q.text.trim()) return;
 /* رقم السؤال لازم يكون مكتوب صح في البيانات: مش بنخمّنه. */
 if (typeof q.n !== "number" || q.n % 1 !== 0 || q.n <= 0) return;
 var n = q.n;
 if (seen[n]) return;
 var pass = typeof q.passage === "string" ? q.passage.trim() : "";
 /* سؤال كتابة: إجابة الطالب نص حر، مالوش اختيارات ولا درجة فورية. */
 if (q.kind === "written") {
 seen[n] = true;
 out.push({
 n: n,
 kind: "written",
 text: q.text,
 options: [],
 passage: pass,
 rows: Math.max(2, Math.min(8, Number(q.rows) || 3)),
 placeholder: typeof q.placeholder === "string" ? q.placeholder : ""
 });
 return;
 }
 /* مفيش correct في papers.js: الإجابة الصح على السيرفر بس، والتصحيح هناك. */
 if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) return;
 var options = [];
 var empty = false;
 q.options.forEach(function (o) {
 if (typeof o !== "string" && typeof o !== "number") empty = true;
 var text = String(o == null ? "" : o).trim();
 if (!text) empty = true;
 options.push(text);
 });
 if (empty) return;
 seen[n] = true;
 out.push({ n: n, text: q.text, options: options, passage: pass });
 });
 var expected = Number(source.count);
 /* عدد الأسئلة لازم يكون عدد صحيح موجب ومطابق، وإلا الورقة كلها مش صالحة. */
 if (!isFinite(expected) || expected % 1 !== 0 || expected <= 0 || out.length !== expected) {
 /* ورقة ناقصة أو زيادة: منعرضش امتحان ناقص بدل ما نصفّح غلط. */
 if (window.console && console.warn) {
 console.warn("EXAM " + id + ": expected " + expected + " questions, got " + out.length);
 }
 return [];
 }
 return out;
 }

 function readIdentity() {
 try {
 var saved = JSON.parse(localStorage.getItem(IDENTITY_KEY) || "null");
 if (!saved || typeof saved.name !== "string" || !saved.name.trim()) return null;
 return saved;
 } catch (e) {
 return null;
 }
 }

 function saveIdentity(name) {
 var saved = {
 name: name,
 studentId: studentId,
 savedAt: new Date().toISOString()
 };
 try {
 localStorage.setItem(IDENTITY_KEY, JSON.stringify(saved));
 identity = saved;
 } catch (e) {
 identity = saved;
 }
 return identity;
 }

 function readAttempts() {
 try {
 var list = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || "[]");
 return Array.isArray(list) ? list : [];
 } catch (e) {
 return [];
 }
 }

 /* بترجّع true لو الحفظ تم فعلًا. */
 function writeAttempts(list) {
 try {
 /* المحاولات اللي لسه ما وصلتش للسجل مابتتشالش أبدًا، والباقي آخر ٦٠. */
 var pending = list.filter(function (a) { return a && a.sendState && a.sendState !== "sent"; });
 var done = list.filter(function (a) { return !(a && a.sendState && a.sendState !== "sent"); }).slice(-60);
 localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(pending.concat(done)));
 return true;
 } catch (e) {
 return false;
 }
 }

 /* المحاولة لازم تكون بنفس المعرّف والامتحان والطالب.
    سجل الموقع (اللي بيتكتب أول ما الطالب يبدأ) ممكن يكون من غير معرّف طالب،
    فبنعتبره نفس المحاولة وبنكمّله بدل ما نكتب سجل تاني لنفس المعرّف. */
 function sameAttempt(row) {
 if (!row || !attemptId) return false;
 if (row.id !== attemptId) return false;
 if (row.examId !== examId) return false;
 return !row.studentId || row.studentId === studentId;
 }

 /* بيكمّل معرّف الطالب في سجل ناقص، عشان مايتكررش. */
 function adoptAttempt(row) {
 if (!row || row.studentId) return;
 row.studentId = studentId;
 if (!row.name && identity) row.name = identity.name;
 var list = readAttempts();
 for (var i = 0; i < list.length; i++) {
 if (!list[i] || list[i].id !== row.id) continue;
 if (list[i].examId !== examId) continue;
 if (!list[i].studentId) list[i].studentId = studentId;
 }
 writeAttempts(list);
 }

 function findAttempt() {
 if (!attemptId) return null;
 var list = readAttempts();
 for (var i = list.length - 1; i >= 0; i--) {
 var entry = list[i];
 if (!sameAttempt(entry)) continue;
 adoptAttempt(entry);
 return entry;
 }
 return null;
 }

 function updateAttempt(patch) {
 var list = readAttempts();
 for (var i = list.length - 1; i >= 0; i--) {
 if (!sameAttempt(list[i])) continue;
 if (!list[i].studentId) list[i].studentId = studentId;
 for (var key in patch) {
 if (Object.prototype.hasOwnProperty.call(patch, key)) list[i][key] = patch[key];
 }
 return writeAttempts(list);
 }
 return false;
 }

 /* ---------- مسودة الإجابات ---------- */

 /* المسودة والمؤقت مربوطين بالمحاولة كاملة (attemptId + examId + studentId)
    عشان مسودة ماتتنقلش لامتحان أو طالب تاني بالغلط. */
 function attemptKey() {
 return [attemptId || "", examId, studentId].join("|");
 }

 function readDrafts() {
 try {
 var all = JSON.parse(localStorage.getItem(DRAFTS_KEY) || "{}");
 return all && typeof all === "object" ? all : {};
 } catch (e) {
 return {};
 }
 }

 /* بترجّع true لو المسودة اتخزنت فعلًا. لو المتصفح رافض التخزين بترجّع false،
    واللي بينده بيتعامل مع ده كأفضل مجهود مش كضمان. */
 function saveDraft() {
 if (!attemptId) return false;
 try {
 var all = readDrafts();
 all[attemptKey()] = {
 examId: examId,
 studentId: studentId,
 answers: answers,
 encouraged: !!encouraged,
 savedAt: new Date().toISOString()
 };
 localStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
 return true;
 } catch (e) {
 return false;
 }
 }

 function loadDraft() {
 if (!attemptId) return;
 var all = readDrafts();
 var draft = all[attemptKey()];
 if (!draft || !draft.answers || typeof draft.answers !== "object") return;
 if (draft.examId !== examId || draft.studentId !== studentId) return;
 if (draft.encouraged) encouraged = true;
 questions.forEach(function (q) {
 var pick = draft.answers[q.n];
 if (q.kind === "written") {
 if (typeof pick === "string" && pick.trim()) answers[q.n] = pick;
 return;
 }
 if (typeof pick === "number" && pick >= 0 && pick < q.options.length) answers[q.n] = pick;
 });
 }

 function clearDraft() {
 if (!attemptId) return;
 try {
 var all = readDrafts();
 delete all[attemptKey()];
 localStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
 } catch (e) {}
 }

 /* ---------- المؤقت ---------- */

 /* مدة الامتحان بالدقايق: من بيانات الورقة لو فيها duration، وإلا دقيقة
    لكل سؤال (بحد أدنى ١٠ دقايق وأقصى ١٢٠). */
 function durationGiven() {
 var given = Number(paper && paper.duration);
 return isFinite(given) && given > 0 ? given : 0;
 }

 function durationMinutes() {
 var given = durationGiven();
 if (given) return given;
 return Math.min(120, Math.max(10, questions.length));
 }

 /* مفتاح المؤقت مربوط بالمحاولة عشان إعادة تحميل الصفحة ماترجّعش الوقت
    من الأول؛ ولو اللينك مش جايب معرّف محاولة بنستخدم الامتحان والطالب. */
 function timerKey() {
 return "at:" + attemptKey();
 }

 function readDeadlines() {
 try {
 var all = JSON.parse(localStorage.getItem(DEADLINES_KEY) || "{}");
 return all && typeof all === "object" ? all : {};
 } catch (e) {
 return {};
 }
 }

 function saveDeadline(key, value) {
 try {
 var all = readDeadlines();
 if (value) all[key] = value;
 else delete all[key];
 localStorage.setItem(DEADLINES_KEY, JSON.stringify(all));
 } catch (e) {}
 }

 function startTimer() {
 if (!questions.length || !timerEl) return;
 var key = timerKey();
 var saved = Number(readDeadlines()[key]);
 if (isFinite(saved) && saved > 0) {
 deadline = saved;
 } else {
 deadline = Date.now() + durationMinutes() * MINUTE;
 saveDeadline(key, deadline);
 }
 timerEl.hidden = false;
 resumeTimer();
 }

 function resumeTimer() {
 paintTimer();
 if (!timerId) timerId = window.setInterval(paintTimer, 1000);
 }

 function stopTimer() {
 if (timerId) {
 window.clearInterval(timerId);
 timerId = null;
 }
 }

 function paintTimer() {
 if (!timerEl || !deadline) return;
 var left = deadline - Date.now();
 if (left < 0) left = 0;
 var total = Math.round(left / 1000);
 var h = Math.floor(total / 3600);
 var m = Math.floor((total % 3600) / 60);
 var s = total % 60;
 var text = h > 0 ? h + ":" + pad2(m) + ":" + pad2(s) : m + ":" + pad2(s);
 if (timerNumEl) timerNumEl.textContent = arDigits(text);
 timerEl.classList.toggle("is-warn", left <= WARN_MS && left > LOW_MS);
 timerEl.classList.toggle("is-low", left <= LOW_MS);
 timerEl.setAttribute("title", "الوقت الباقي " + arDigits(text));
 /* Restrained 10-Second Glance: أول ما يفضل ١٠ ثواني، نظرة على الجنب مرة واحدة. */
 if (!glanced && left <= 10000 && left > 0) {
 glanced = true;
 if (mascotFloat) {
 mascotFloat.glance();
 mascotFloat.setFace("focus");
 }
 }
 if (left <= 0) {
 stopTimer();
 openTimeUpSheet();
 }
 }

 function clearTimer() {
 stopTimer();
 saveDeadline(timerKey(), 0);
 }

 /* ---------- رأس الصفحة ---------- */

 if (paper) {
 if (paper.subject) subjectEl.textContent = paper.subject;
 titleEl.textContent = paper.title || "امتحان";
 document.title = (paper.title || "امتحان") + " · " + SITE_NAME;
 }

 function hideChrome() {
 if (topEl) topEl.hidden = true;
 if (boardEl) boardEl.hidden = true;
 progressEl.hidden = true;
 footEl.hidden = true;
 setExamActive(false);
 }

 function showChrome() {
 if (topEl) topEl.hidden = false;
 if (boardEl) boardEl.hidden = false;
 progressEl.hidden = false;
 footEl.hidden = false;
 setExamActive(true);
 }

 /* ---------- الماسكوت ---------- */

 /* الماسكوت العايم: واحد في الصفحة، بيتسحب بالصباع ويدوس عليه الطالب فيتكلم.
    مكانه واسمه محفوظين على الجهاز جوه mascot.js. */
 function buildMascot() {
 if (mascotFloat || !window.Stickman) return;
 mascotFloat = Stickman.floating({ size: 56, face: "focus" });
 /* Quiet Entry Nod: نطة ٢ بكسل مرة واحدة أول ما الصفحة تفتح، وبعدها يثبت
    على وش «مركّز» طول ما الطالب بيحل. */
 mascotFloat.nod();
 }

 /* وش الطالب وهو شغال: مركّز. أي رسالة مؤقتة بترجّعه ليه بعد ما تخلص. */
 function mascotRestFace() {
 if (mascotFloat) mascotFloat.setFace("focus");
 }

 /* حالة «الطالب في الأسئلة» في مكان واحد: هي اللي بتسمح برسالة «رجعت؟». */
 function setExamActive(active) {
 examActive = !!active;
 if (!examActive && returnTimer) {
 window.clearTimeout(returnTimer);
 returnTimer = 0;
 }
 }

 /* سطر من الماسكوت. face فاضية = سيب الوش اللي هو عليه.
    priority: 2 = نتيجة أو تشجيع، 1 = كلام عادي زي «رجعت؟».
    الأعلى مايتكتبش فوقه بكلام أقل منه. */
 var SAY_PRIORITY = { normal: 1, encourage: 2 };

 function mascotSay(text, face, ms, priority) {
 if (!mascotFloat) return;
 priority = priority || SAY_PRIORITY.normal;
 if (priority < sayPriority) return;
 sayPriority = priority;
 var token = ++sayToken;
 mascotFloat.say(text, { face: face || null, ms: ms || 0 });
 if (ms) {
 window.setTimeout(function () {
 /* سطر أحدث بقى هو المسؤول: المؤقت القديم مايلمسش حالته ولا وشه. */
 if (token !== sayToken) return;
 sayPriority = 0;
 if (mascotFloat && mascotFloat.getFace() !== "sleepy") mascotRestFace();
 }, ms);
 }
 }

 /* كل ١٠ إجابات (١٠، ٢٠، ٣٠…) الماسكوت يقول كلمة قصيرة. مش ردة فعل على كل
    إجابة: الطالب طلب إنه يسكت غير كل عشر إجابات. */
 var lastMilestone = 0;
 function answeredMilestone() {
 if (!mascotFloat) return;
 var done = answeredCount();
 var step = Math.floor(done / 10) * 10;
 if (step < 10 || step <= lastMilestone) return;
 lastMilestone = step;
 mascotSay("خلصت " + ar(step) + " — كمّل كده", "happy", 3500);
 }

 /* الطالب غيّر إجابة اختارها: ميل راس ونظرة مستغربة، مرتين بحد أقصى للسؤال. */
 var changeTakes = {};
 function answerChanged(q) {
 if (!mascotFloat) return;
 var n = changeTakes[q.n] || 0;
 if (n >= 2) return;
 changeTakes[q.n] = n + 1;
 mascotFloat.setFace("surprised");
 mascotFloat.tilt();
 var token = ++changeToken;
 window.setTimeout(function () {
 if (token !== changeToken) return;
 if (mascotFloat && mascotFloat.getFace() === "surprised") mascotRestFace();
 }, 900);
 }

 /* تشجيع عند ٨٠٪ من الأسئلة: مرة واحدة في المحاولة، وأول ما يعدّي الحد.
    العلامة بتتحفظ في المسودة فبتفضل بعد الـrefresh — بشرط إن المتصفح يقبل
    التخزين؛ لو المتصفح رافض التخزين (وضع خاص مثلًا) الرسالة ممكن تتكرر
    بعد الـrefresh، وده مقبول: مش هنضيّع تشجيع عشان التخزين. */
 function encourageIfDue() {
 if (encouraged || !questions.length) return;
 var need = Math.ceil(questions.length * 0.8);
 if (answeredCount() < need) return;
 encouraged = true;
 saveDraft();
 mascotSay("قربت تخلص — فاضل شوية", "happy", 6000, SAY_PRIORITY.encourage);
 }

 /* رجع للصفحة بعد ما سابها: mascot.js بيصحّي الوش، وإحنا بنسيب له سطر قصير
    بس لو الامتحان لسه شغال (مش على شاشة النتيجة). */
 document.addEventListener("visibilitychange", function () {
 if (returnTimer) {
 window.clearTimeout(returnTimer);
 returnTimer = 0;
 }
 if (document.hidden || !examActive) return;
 returnTimer = window.setTimeout(function () {
 returnTimer = 0;
 if (document.hidden || !examActive) return;
 mascotSay("كمّل، إحنا مستنيينك", null, 3500);
 }, 1000);
 });

 /* بلوكات التحميل بتتشال بعد ما المحتوى يترسم فعلًا، مش قبل كده. */
 function clearSkeleton() {
 if (window.__skeletonDone) window.__skeletonDone();
 }

 function showCard(title, text) {
 hideChrome();
 screenEl.innerHTML = "";
 var card = el("div", "card-msg");
 card.appendChild(el("h2", null, title));
 if (text) card.appendChild(el("p", null, text));
 var a = el("a", "btn-link btn-ghost", "رجّع للامتحانات");
 a.href = "./";
 card.appendChild(a);
 screenEl.appendChild(card);
 clearSkeleton();
 }

 /* ---------- خريطة الأسئلة والعدّاد ---------- */

 function buildMap() {
 if (!mapGrid) return;
 mapGrid.innerHTML = "";
 questions.forEach(function (q, i) {
 var btn = el("button", "map-btn", ar(q.n));
 btn.type = "button";
 btn.setAttribute("data-n", String(q.n));
 btn.addEventListener("click", function () { jumpTo(i); });
 mapGrid.appendChild(btn);
 });
 mapReady = true;
 }

 function paintMap() {
 if (!mapReady) return;
 var buttons = mapGrid.children;
 for (var i = 0; i < buttons.length && i < questions.length; i++) {
 var q = questions[i];
 var btn = buttons[i];
 var done = isAnswered(q);
 var isCurrent = i === current;
 if (btn.classList.contains("is-done") !== done) btn.classList.toggle("is-done", done);
 if (btn.classList.contains("is-current") !== isCurrent) btn.classList.toggle("is-current", isCurrent);
 if (isCurrent) btn.setAttribute("aria-current", "true");
 else btn.removeAttribute("aria-current");
 btn.setAttribute("aria-label", "سؤال " + ar(q.n) + (done ? " — متجاوب" : " — لسه من غير إجابة"));
 }
 }

 /* الخريطة بتتحرك لوحدها للسؤال الحالي لو كان بره الجزء الظاهر منها،
    من غير ما تحرّك الصفحة نفسها. */
 function revealInMap(index) {
 if (!mapBody || mapBody.hidden || !mapReady) return;
 var btn = mapGrid.children[index];
 if (!btn) return;
 var box = mapBody.getBoundingClientRect();
 var cell = btn.getBoundingClientRect();
 if (cell.top < box.top) mapBody.scrollTop += cell.top - box.top - 4;
 else if (cell.bottom > box.bottom) mapBody.scrollTop += cell.bottom - box.bottom + 4;
 }

 function jumpTo(index) {
 var i = Math.max(0, Math.min(index, questions.length - 1));
 if (mode === "single") {
 renderQuestion(i);
 return;
 }
 var q = questions[i];
 current = i;
 paintMap();
 revealInMap(i);
 var card = document.getElementById("q-" + q.n);
 if (!card) return;
 /* قفزة مباشرة (من غير تنعيم: المسافة طويلة والطالب مستني)، وبنحسب
    مكان القفزة بنفسنا عشان الشريط المثبّت فوق مايغطّيش أول السؤال. */
 var offset = (topEl ? topEl.offsetHeight : 0) + 10;
 var y = card.getBoundingClientRect().top + window.scrollY - offset;
 window.scrollTo(0, Math.max(0, y));
 }

 /* السؤال متجاوب لو اختياره متحدد، أو لو سؤال كتابة واتكتب فيه حاجة. */
 function isAnswered(q) {
 var v = answers[q.n];
 if (q.kind === "written") return typeof v === "string" && v.trim() !== "";
 return v != null;
 }

 function answeredCount() {
 var n = 0;
 questions.forEach(function (q) { if (isAnswered(q)) n++; });
 return n;
 }

 function paintHud() {
 var total = questions.length;
 if (!total) return;
 /* الشريط بيعكس اللي الطالب جاوبه فعلًا في الوضعين، مش مكانه في الامتحان. */
 barEl.style.width = Math.round((answeredCount() / total) * 100) + "%";
 counterEl.textContent = mode === "all" ? "كل الأسئلة" : "السؤال " + ar(current + 1) + " من " + ar(total);
 if (answeredEl) answeredEl.textContent = "مُجاب " + ar(answeredCount()) + "/" + ar(total);
 }

 /* ---------- وضع العرض ---------- */

 function setMode(next) {
 if (next !== "single" && next !== "all") return;
 if (next === mode) return;
 mode = next;
 modeSingleBtn.classList.toggle("is-on", mode === "single");
 modeAllBtn.classList.toggle("is-on", mode === "all");
 modeSingleBtn.setAttribute("aria-pressed", mode === "single" ? "true" : "false");
 modeAllBtn.setAttribute("aria-pressed", mode === "all" ? "true" : "false");
 if (mode === "all") renderAll();
 else renderQuestion(current);
 }

 /* ---------- شاشة السؤال ---------- */

 /* الكلمات اللي بين [[ ]] بتطلع بلون وتسطير عشان الطالب يعربها. */
 function passageText(text) {
 var frag = document.createDocumentFragment();
 var raw = String(text == null ? "" : text);
 var re = /\[\[(.+?)\]\]/g;
 var last = 0;
 var m;
 while ((m = re.exec(raw)) !== null) {
 if (m.index > last) frag.appendChild(document.createTextNode(raw.slice(last, m.index)));
 var mark = document.createElement("mark");
 mark.className = "parse-word";
 mark.textContent = m[1];
 frag.appendChild(mark);
 last = m.index + m[0].length;
 }
 if (last < raw.length) frag.appendChild(document.createTextNode(raw.slice(last)));
 return frag;
 }

 function passageBox(key, text, open, onToggle, fixed) {
 var box = el("div", "passage" + (fixed ? " is-fixed" : ""));
 var head;
 if (fixed) {
 /* القطعة اللي بتتفضل ظاهرة فوق السؤال: عنوانها ثابت ومفيش طي. */
 head = el("div", "passage-head is-static");
 head.appendChild(el("span", "passage-label", "القطعة"));
 head.appendChild(el("span", "passage-cue", "الكلمات الملوّنة هي اللي هتعربها"));
 } else {
 head = el("button", "passage-head", "");
 head.type = "button";
 head.setAttribute("aria-expanded", open ? "true" : "false");
 head.appendChild(el("span", "passage-label", "قطعة القراءة " + key));
 head.appendChild(el("span", "passage-cue", open ? "إخفاء" : "إظهار"));
 }
 var body = el("div", "passage-body");
 body.hidden = fixed ? false : !open;
 setDir(body, text);
 var p = el("p", "passage-text", null);
 p.appendChild(passageText(text));
 body.appendChild(p);
 if (!fixed) {
 var cue = head.querySelector(".passage-cue");
 head.addEventListener("click", function () {
 var opening = body.hidden;
 body.hidden = !opening;
 head.setAttribute("aria-expanded", opening ? "true" : "false");
 cue.textContent = opening ? "إخفاء" : "إظهار";
 if (onToggle) onToggle(opening);
 });
 }
 box.appendChild(head);
 box.appendChild(body);
 return box;
 }

 /* خانة إجابة الأسئلة الكتابية: بتتحفظ في المسودة زي الاختياري بالظبط. */
 function writtenBox(q) {
 var wrap = el("div", "write-box");
 var ta = document.createElement("textarea");
 ta.className = "write-area";
 ta.rows = q.rows || 3;
 ta.value = answers[q.n] == null ? "" : String(answers[q.n]);
 ta.placeholder = q.placeholder || "اكتب إجابتك هنا";
 ta.setAttribute("dir", "rtl");
 ta.setAttribute("aria-label", "إجابة السؤال " + ar(q.n));
 ta.addEventListener("input", function () {
 answers[q.n] = ta.value;
 saveDraft();
 paintHud();
 paintMap();
 encourageIfDue();
 });
 wrap.appendChild(ta);
 return wrap;
 }

 function optionsGroup(q) {
 var group = el("div", "opts");
 group.setAttribute("role", "radiogroup");
 group.setAttribute("aria-labelledby", "q-text-" + q.n);
 q.options.forEach(function (option, i) {
 var label = el("label", "opt");
 var input = document.createElement("input");
 input.type = "radio";
 input.name = "q" + q.n;
 input.value = String(i);
 input.checked = answers[q.n] === i;
 if (input.checked) label.classList.add("sel");
 input.addEventListener("change", function () {
 /* Answer-Change Double-Take: لو الطالب بيغيّر إجابة كان مختارها، الماسكوت
    يبصله مستغرب ويميل راسه ٠.٩ ثانية — بحد أقصى مرتين في السؤال. */
 var wasAnswered = answers[q.n] != null && answers[q.n] !== i;
 answers[q.n] = i;
 motion.haptic(10);
 var labels = group.querySelectorAll(".opt");
 for (var k = 0; k < labels.length; k++) {
 if (k === i) labels[k].classList.add("sel");
 else labels[k].classList.remove("sel");
 }
 saveDraft();
 paintHud();
 paintMap();
 encourageIfDue();
 if (wasAnswered) answerChanged(q);
 else answeredMilestone(); /* كل ١٠ إجابات: كلمة تحفيزية قصيرة، غير كده ساكت */
 });
 label.appendChild(input);
 label.appendChild(el("span", "mark", MARKS[i] || String(i + 1)));
 var txt = richText(el("span", "opt-txt"), option);
 setDir(txt, option);
 label.appendChild(txt);
 group.appendChild(label);
 });
 return group;
 }

 function renderQuestion(index) {
 if (!questions.length) return;
 current = Math.max(0, Math.min(index, questions.length - 1));
 var q = questions[current];

 showChrome();
 paintHud();
 paintMap();
 revealInMap(current);

 screenEl.innerHTML = "";
 var card = el("div", "q-card");

 /* أسئلة القراءة بتيجي معاها القطعة: صندوق بيتفتح ويتقفل فوق السؤال،
    ويفضل بنفس حالته طول ما إحنا في نفس القطعة. */
 var passKey = q.passage || "";
 var passText = passKey && paper && paper.passages ? paper.passages[passKey] : "";
 var fixedPassage = !!(paper && paper.passageFixed);
 if (passText) {
 if (passKey !== shownPassage) {
 shownPassage = passKey;
 if (!Object.prototype.hasOwnProperty.call(passageState, passKey)) passageState[passKey] = true;
 }
 card.classList.add("has-passage");
 if (fixedPassage) {
 card.appendChild(passageBox(passKey, passText, true, null, true));
 } else {
 card.appendChild(passageBox(passKey, passText, passageState[passKey], function (open) {
 passageState[passKey] = open;
 }));
 }
 }

 var text = richText(el("p", "q-text"), q.text);
 text.id = "q-text-" + q.n;
 text.setAttribute("tabindex", "-1");
 setDir(text, q.text);
 card.appendChild(text);
 if (q.kind === "written") card.appendChild(writtenBox(q));
 else card.appendChild(optionsGroup(q));
 if (paper && paper.notice && current === 0) {
 var note = el("p", "exam-notice", paper.notice);
 screenEl.appendChild(note);
 }
 screenEl.appendChild(card);

 prevBtn.hidden = false;
 prevBtn.disabled = current === 0;
 nextBtn.textContent = current === questions.length - 1 ? "سلّم الامتحان" : "التالي";

 window.scrollTo(0, 0);
 try { text.focus({ preventScroll: true }); } catch (e) { text.focus(); }
 clearSkeleton();
 }

 /* ---------- وضع «عرض الكل» ---------- */

 function renderAll() {
 if (!questions.length) return;
 showChrome();
 paintHud();
 paintMap();

 screenEl.innerHTML = "";

 /* القطعة الثابتة بتتعرض مرة واحدة فوق في وضع «عرض الكل»، مش مع كل سؤال. */
 var fixedPassage = !!(paper && paper.passageFixed);
 if (fixedPassage && paper && paper.passages) {
 var topKey = "";
 for (var pi = 0; pi < questions.length; pi++) {
 var pk = questions[pi].passage || "";
 if (pk && paper.passages[pk]) { topKey = pk; break; }
 }
 if (topKey) {
 var topBox = passageBox(topKey, paper.passages[topKey], true, null, true);
 topBox.classList.add("all-passage");
 screenEl.appendChild(topBox);
 }
 }
 if (paper && paper.notice) screenEl.appendChild(el("p", "exam-notice", paper.notice));

 var list = el("div", "all-list");
 questions.forEach(function (q) {
 var card = el("section", "q-card all-q");
 card.id = "q-" + q.n;

 var passText = q.passage && paper && paper.passages ? paper.passages[q.passage] : "";
 if (passText && !fixedPassage) {
 card.classList.add("has-passage");
 card.appendChild(passageBox(q.passage, passText, false));
 }

 var head = el("div", "all-head");
 head.appendChild(el("span", "q-num", ar(q.n)));
 card.appendChild(head);

 var text = richText(el("p", "q-text"), q.text);
 text.id = "q-text-" + q.n;
 setDir(text, q.text);
 card.appendChild(text);
 if (q.kind === "written") card.appendChild(writtenBox(q));
 else card.appendChild(optionsGroup(q));
 list.appendChild(card);
 });

 screenEl.appendChild(list);

 prevBtn.hidden = true;
 prevBtn.disabled = true;
 nextBtn.textContent = "سلّم الامتحان";
 window.scrollTo(0, 0);
 }

 /* ---------- التسليم ---------- */

 /* شيت واحد بيفتح فوق الصفحة، ومحتواه بيتغيّر حسب السبب:
    تأكيد عادي، أو الوقت خلص. */
 function openSheet(opts) {
 lastFocus = document.activeElement;

 var sheet = el("div", "sheet");
 var card = el("div", "sheet-card");
 card.setAttribute("role", "dialog");
 card.setAttribute("aria-modal", "true");
 card.setAttribute("aria-labelledby", "sheet-title");

 var heading = el("h2", null, opts.title);
 heading.id = "sheet-title";
 card.appendChild(heading);
 if (opts.text) card.appendChild(el("p", null, opts.text));

 var actions = el("div", "sheet-actions");
 var go = el("button", "sheet-go", opts.goLabel);
 go.type = "button";
 actions.appendChild(go);

 var back = null;
 if (opts.backLabel) {
 back = el("button", "sheet-back", opts.backLabel);
 back.type = "button";
 actions.appendChild(back);
 }

 card.appendChild(actions);
 sheet.appendChild(card);

 function closeSheet(restore) {
 if (!sheet.parentNode || sheet.classList.contains("is-closing")) return;
 motion.closeSheet(sheet, function () {
 if (sheet.parentNode) document.body.removeChild(sheet);
 document.removeEventListener("keydown", onKey, true);
 var main = document.getElementById("exam");
 if (main) main.inert = false;
 if (restore && lastFocus && lastFocus.focus) {
 try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); }
 }
 });
 }

 function onKey(event) {
 if (event.key === "Escape") {
 if (!back) return; /* الوقت خلص: الشيت مايتقفلش بالهروب */
 event.preventDefault();
 closeSheet(true);
 return;
 }
 if (event.key !== "Tab") return;
 var items = back ? [go, back] : [go];
 var first = items[0];
 var lastItem = items[items.length - 1];
 if (event.shiftKey && document.activeElement === first) {
 event.preventDefault();
 lastItem.focus();
 } else if (!event.shiftKey && document.activeElement === lastItem) {
 event.preventDefault();
 first.focus();
 }
 }

 go.addEventListener("click", function () {
 closeSheet(false);
 opts.onGo();
 });
 if (back) back.addEventListener("click", function () {
 closeSheet(true);
 if (opts.onBack) opts.onBack();
 });

 var main = document.getElementById("exam");
 if (main) main.inert = true;
 document.body.appendChild(sheet);
 motion.openSheet(sheet);
 document.addEventListener("keydown", onKey, true);
 setTimeout(function () { go.focus(); }, 40);
 }

 function confirmSubmit() {
 var left = questions.length - answeredCount();
 if (!left) { doSubmit(); return; }

 openSheet({
 title: "لسه فيه " + ar(left) + (left === 1 ? " سؤال" : " أسئلة") + " من غير إجابة",
 text: "أجبت " + ar(answeredCount()) + " من " + ar(questions.length) + ". الأسئلة اللي من غير إجابة بتتحسب غلط.",
 goLabel: "سلّم برضه",
 backLabel: "راجع الأسئلة",
 onGo: doSubmit
 });
 }

 /* لو الورقة نفسها فيها مدة مكتوبة، خلاص الوقت معناه تسليم. لو المدة
    محسوبة بالتقريب (دقيقة لكل سؤال) بنسيب للطالب إنه يكمّل ١٠ دقايق
    زيادة بدل ما نسلّم عنه بالعافية. */
 function openTimeUpSheet() {
 if (timeUpShown) return;
 timeUpShown = true;
 var hard = durationGiven() > 0;
 openSheet({
 title: "خلص الوقت",
 text: hard
 ? "الوقت اللي محدد للامتحان خلص. اللي جاوبته محفوظ — سلّم عشان تتسجل درجتك."
 : "الوقت المقترح للامتحان خلص. اللي جاوبته محفوظ — تقدر تسلّم، أو تاخد ١٠ دقايق كمان.",
 goLabel: "سلّم الامتحان",
 backLabel: hard ? "" : "كمّل ١٠ دقايق",
 onGo: doSubmit,
 onBack: hard ? null : extendTime
 });
 }

 function extendTime() {
 deadline = Date.now() + 10 * MINUTE;
 saveDeadline(timerKey(), deadline);
 timeUpShown = false;
 resumeTimer();
 }

 /* مفتاح الجهاز: توكن عشوائي بيتسجل مع كل محاولة، والنتايج بتتقرا بيه.
    معرّف الطالب لوحده مش كفاية إن حد يعرف نتايج حد تاني. */
 function deviceKey() {
 try {
 var saved = localStorage.getItem(DEVICE_KEY);
 if (saved && saved.length >= 16) return saved;
 } catch (e) {}
 var rnd = "";
 if (window.crypto && window.crypto.getRandomValues) {
 var buf = new Uint8Array(16);
 window.crypto.getRandomValues(buf);
 for (var i = 0; i < buf.length; i++) rnd += ("0" + buf[i].toString(16)).slice(-2);
 } else {
 rnd = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + Date.now().toString(36);
 }
 var key = "dk" + rnd;
 try { localStorage.setItem(DEVICE_KEY, key); } catch (e) {}
 return key;
 }

 /* ---------- التسليم والتصحيح على السيرفر ---------- */

 /* نفس حساب البصمة اللي في السكريبت (paperSig_): لو الورقة اللي في المتصفح
    مش هي اللي على السيرفر، السيرفر بيرفض بدل ما يطلع درجة غلط. */
 function paperSig() {
 var list = paper && Array.isArray(paper.questions) ? paper.questions : [];
 var s = "";
 for (var i = 0; i < list.length; i++) {
 var q = list[i] || {};
 var options = Array.isArray(q.options)
 ? q.options.map(function (o) { return String(o == null ? "" : o).trim(); })
 : [];
 /* النوع والمقطع داخل البصمة كمان، زي السيرفر بالظبط. */
 s += q.n + "\u0001" + String(q.text == null ? "" : q.text).trim() + "\u0001" + options.join("\u0002") +
 "\u0001" + (q.kind === "written" ? "written" : "mcq") + "\u0001" + String(q.passage == null ? "" : q.passage).trim() + "\u0003";
 }
 /* إصدار مفتاح الإجابة: بيتغير لو الإجابة الصح اتعدلت في الشيت، فالورقة
    القديمة اللي في الكاش تترفض بدل ما تتصحح بمفتاح جديد. */
 s += "\u0005" + String((paper && paper.rev) || "");
 var h = 0x811c9dc5;
 for (var k = 0; k < s.length; k++) {
 h ^= s.charCodeAt(k);
 h = Math.imul(h, 0x01000193) >>> 0;
 }
 var hex = h.toString(16);
 while (hex.length < 8) hex = "0" + hex;
 return hex;
 }

 /* إجابات الطالب (رقم الاختيار لكل سؤال) + الأسئلة الكتابية، في طلب واحد. */
 function buildSubmit() {
 var picks = {};
 var written = [];
 var mcqTotal = 0;
 questions.forEach(function (q) {
 if (q.kind === "written") {
 written.push({ n: q.n, q: q.text, a: answers[q.n] == null ? "" : String(answers[q.n]).trim() });
 return;
 }
 mcqTotal++;
 var pick = answers[q.n];
 picks[q.n] = typeof pick === "number" && pick >= 0 ? pick : null;
 });
 return {
 payload: {
 action: "submit",
 exam: examId,
 sig: paperSig(),
 name: identity ? identity.name : "",
 studentId: studentId,
 attemptId: attemptId,
 deviceKey: deviceKey(),
 answers: picks,
 written: written
 },
 mcqTotal: mcqTotal,
 written: written
 };
 }

 /* علامات الاختيارات للعرض في «اعرف غلطك» (إجابتك). */
 function marksOf(picks) {
 var marks = {};
 questions.forEach(function (q) {
 if (q.kind === "written") return;
 var pick = picks ? picks[q.n] : null;
 marks[q.n] = (typeof pick === "number" && pick >= 0) ? (MARKS[pick] || String(pick + 1)) : "";
 });
 return marks;
 }

 function doSubmit() {
 if (isSubmitting) return;
 isSubmitting = true;
 motion.haptic(18);
 clearTimer();

 var built = buildSubmit();
 currentSubmit = built.payload;
 var saved = recordLocal(built.payload.name, built.payload, built.mcqTotal);

 showDone({
 saved: saved,
 sendState: "pending",
 score: null,
 total: built.mcqTotal,
 wrong: [],
 review: [],
 written: built.written,
 celebrate: true
 });

 /* الدرجة بتتحسب على السيرفر: الصفحة مبقتش فيها الإجابة الصح. */
 sendOnce(built.payload).then(function (res) {
 isSubmitting = false;
 if (res && res.ok) { applyResult(res, built); return; }
 if (res && res.error === "paper_mismatch") { paperChanged(); return; }
 if (res && res.error === "too_many") {
 if (saved) updateAttempt({ sendState: "failed" });
 paintSendState("too_many", saved);
 return;
 }
 if (res && res.error === "bad_name") {
 if (saved) updateAttempt({ sendState: "failed" });
 paintSendState("bad_name", saved);
 return;
 }
 if (res && res.error === "attempt_conflict") {
 if (saved) updateAttempt({ sendState: "failed" });
 paintSendState("conflict", saved);
 return;
 }
 if (saved) updateAttempt({ sendState: "failed" });
 paintSendState("failed", saved);
 });
 }

 function applyResult(res, built) {
 var patch = {
 score: Number(res.score) || 0,
 total: res.total == null ? (built ? built.mcqTotal : questions.length) : Number(res.total),
 wrong: Array.isArray(res.wrong) ? res.wrong : [],
 sendState: "sent",
 sentAt: new Date().toISOString()
 };
 /* المحاولة المكررة بترجع من غير review (السيرفر بيرجّع الدرجة الأصلية بس)،
    فممسحش مراجعة محفوظة قبل كده. */
 if (Array.isArray(res.review) && res.review.length) patch.review = res.review;
 updateAttempt(patch);
 showDone({
 saved: true,
 sendState: "sent",
 score: patch.score,
 total: patch.total,
 wrong: patch.wrong,
 review: patch.review,
 written: built && Array.isArray(built.written) ? built.written : []
 });
 }

 /* الورقة اللي في المتصفح مش هي اللي على السيرفر (نسخة قديمة في الكاش):
    بنجيب papers.js من غير كاش مرة واحدة ونعيد تحميل الصفحة. لو حصل تاني
    في نفس الفتحة، بنسيب الرسالة للطالب بدل ما الصفحة تلف في حلقة. */
 function paperChanged() {
 var flag = "exams.papersReloaded";
 var tried = false;
 try { tried = sessionStorage.getItem(flag) === examId; } catch (e) {}
 paintSendState("stale", true);
 if (tried) return;
 try { sessionStorage.setItem(flag, examId); } catch (e) {}
 fetch("papers.js?x=" + Date.now(), { cache: "reload" })
 .catch(function () {})
 .then(function () {
 setTimeout(function () { location.reload(); }, 300);
 });
 }

 /* المحاولة على الجهاز: الدرجة فاضية لحد ما السيرفر يرد، وبنحفظ الطلب نفسه
    عشان لو النت قطع يتعاد لوحده من غير ما الطالب يحل تاني. */
 function recordLocal(name, payload, mcqTotal) {
 if (!attemptId) attemptId = newAttemptId();
 var list = readAttempts();
 var entry = null;
 for (var i = list.length - 1; i >= 0; i--) {
 if (!sameAttempt(list[i])) continue;
 entry = list[i];
 break;
 }
 var now = new Date().toISOString();
 if (entry && !entry.studentId) entry.studentId = studentId;
 if (!entry) {
 entry = {
 id: attemptId,
 examId: examId,
 subjectId: paper.subjectId || String(examId).split("-")[0] || "science",
 title: paper.title || "",
 subject: paper.subject || "",
 count: questions.length,
 countWord: paper.countWord || "سؤال",
 startedAt: now,
 dueAt: now,
 seenAt: null,
 studentId: studentId,
 name: name
 };
 list.push(entry);
 }
 entry.score = null;
 entry.total = mcqTotal == null ? questions.length : mcqTotal;
 entry.wrong = [];
 entry.review = [];
 entry.answers = marksOf(payload && payload.answers);
 entry.submit = payload || null;
 entry.seenAt = null;
 entry.submittedAt = now;
 entry.sendState = "pending";
 entry.name = name;
 var ok = writeAttempts(list);
 if (ok) clearDraft();
 return ok;
 }

 /* نسخة من الطلب فيها مفتاح الجهاز دايمًا: الطلبات القديمة اللي في
    التخزين المحلي اتحفظت قبل ما مفتاح الجهاز يتضاف. */
 function withDeviceKey(payload) {
 var next = {};
 for (var k in payload) {
 if (Object.prototype.hasOwnProperty.call(payload, k)) next[k] = payload[k];
 }
 if (!next.deviceKey) next.deviceKey = deviceKey();
 return next;
 }

 /* طلب واحد للسيرفر بيرجّع رده زي ما هو. */
 function postJson(endpoint, body) {
 return fetch(endpoint, {
 method: "POST",
 headers: { "Content-Type": "text/plain;charset=utf-8" },
 body: JSON.stringify(body)
 })
 .then(function (res) { return res.json(); })
 .catch(function () { return { ok: false, error: "offline" }; });
 }

 /* تذكرة التسليم: السيرفر بيديها لكل صفحة قبل ما تسلّم، ومربوطة بالورقة
    وبالجهاز. من غيرها السيرفر بيرفض. الطالب مش بيعمل أي خطوة زيادة. */
 function requestTicket(payload) {
 var endpoint = String(window.RESULTS_ENDPOINT || "").trim();
 if (!endpoint) return Promise.resolve("");
 return postJson(endpoint, {
 action: "ticket",
 exam: payload.exam,
 sig: payload.sig,
 deviceKey: payload.deviceKey,
 studentId: payload.studentId,
 attemptId: payload.attemptId
 })
 .then(function (res) { return res && res.ok && res.ticket ? String(res.ticket) : ""; })
 .catch(function () { return ""; });
 }

 /* بيرجّع رد السيرفر زي ما هو (ok / error) عشان نعرف نتعامل مع كل حالة.
    التذكرة بتتطلب هنا لوحدها: لو الرد قال إنها ناقصة أو باطلة (أو الصفحة
    قديمة من غير مفتاح جهاز) بنطلب واحدة جديدة ونبعت تاني مرة واحدة. */
 function sendSubmit(payload) {
 var endpoint = String(window.RESULTS_ENDPOINT || "").trim();
 if (!endpoint) return Promise.resolve({ ok: false, error: "no_endpoint" });
 var body = withDeviceKey(payload || {});
 /* تذكرة الأول، وبعدين التسليم. لو السيرفر رفض التذكرة (أو رفض التسليم
    عشان التذكرة) بنجرب مرة واحدة كمان، ومش أكتر — عشان مفيش لوب. */
 function once(tryIndex) {
 return requestTicket(body).then(function (ticket) {
 if (ticket) {
 body = withDeviceKey(body);
 body.ticket = ticket;
 }
 return postJson(endpoint, body).then(function (res) {
 var err = res && res.error;
 if (tryIndex === 0 && (err === "no_ticket" || err === "bad_ticket" || err === "no_device")) {
 return once(1);
 }
 return res;
 });
 });
 }
 return once(0);
 }

 /* طلب واحد بس في نفس الوقت لنفس الصفحة: لو التسليم شغال، «ابعت تاني»
    بيرجّع نفس الطلب بدل ما يفتح طلب تاني بالتوازي. */
 var pendingSend = null;

 function sendOnce(payload) {
 if (pendingSend) return pendingSend;
 /* قفل مشترك بين التابات (Web Locks) لو المتصفح بيدعمه: تابين على نفس
    المحاولة ميبعتوش في نفس اللحظة. حماية السيرفر من التكرار هي الأساس. */
 var job;
 try {
 job = (navigator.locks && attemptId)
 ? navigator.locks.request("exam-send-" + attemptId, function () { return sendSubmit(payload); })
 .catch(function () { return sendSubmit(payload); })
 : sendSubmit(payload);
 } catch (e) {
 /* القفل رفض: بنبعت عادي. منع التكرار على السيرفر هو الأساس. */
 job = sendSubmit(payload);
 }
 pendingSend = Promise.resolve(job).then(
 function (res) { pendingSend = null; return res; },
 function () { pendingSend = null; return { ok: false, error: "offline" }; }
 );
 return pendingSend;
 }

 /* إعادة إرسال المحاولة المحفوظة (زرار «ابعت تاني» أو رجوع النت). */
 function retryPending() {
 var entry = findAttempt();
 var payload = currentSubmit || (entry && entry.submit) || null;
 if (!payload) return Promise.resolve(false);
 return sendOnce(payload).then(function (res) {
 if (res && res.ok) { applyResult(res, null); return true; }
 if (res && res.error === "paper_mismatch") { paperChanged(); return false; }
 if (res && res.error === "too_many") { paintSendState("too_many", true); return false; }
 if (res && res.error === "bad_name") { paintSendState("bad_name", true); return false; }
 if (res && res.error === "attempt_conflict") { paintSendState("conflict", true); return false; }
 updateAttempt({ sendState: "failed" });
 paintSendState("failed", true);
 return false;
 });
 }

 window.addEventListener("online", function () {
 var entry = findAttempt();
 if (!entry || entry.sendState === "sent") return;
 if (!currentSubmit && !entry.submit) return;
 retryPending();
 });

 /* ---------- شاشة الخلاص ---------- */

 function showDone(state) {
 hideChrome();
 screenEl.innerHTML = "";

 state = state || {};
 var score = state.score == null ? null : Number(state.score);
 var total = state.total == null ? questions.length : Number(state.total);
 var wrong = Array.isArray(state.wrong) ? state.wrong : [];
 var written = Array.isArray(state.written) ? state.written : [];
 var scoreNumEl = null;

 var box = el("div", "done");
 box.appendChild(el("span", "done-badge", "تم التسليم"));

 /* الماسكوت العايم بيقول نتيجة المحاولة (احتفال التسليم / مستنيين الدرجة /
    درجة عالية / نص نص / واطية بتشجيع). الفقاعة بتفضل لحد ما الطالب يقفلها. */
 if (window.Stickman && mascotFloat) {
 var msg = Stickman.resultMessage({
 celebrate: !!state.celebrate,
 waiting: score == null,
 score: score,
 total: total
 });
 mascotSay(msg.text, msg.face, 0, SAY_PRIORITY.encourage);
 if (state.celebrate) mascotFloat.celebrate();
 }

 if (total > 0) {
 var scoreEl = el("p", "score");
 var numEl = el("span", "score-num");
 /* الدرجة بتيجي من السيرفر؛ لحد ما تيجي بنعرض نقاط بدل رقم غلط. */
 numEl.textContent = score == null ? "…" : ar(0);
 scoreEl.appendChild(numEl);
 scoreEl.appendChild(el("small", null, "من " + ar(total) + (written.length ? " (اختياري)" : "")));
 box.appendChild(scoreEl);
 scoreNumEl = numEl;
 }

 /* السطر ده بيضيف معلومة بس (عدد الغلط / إن الإجابة محفوظة). لما كل حاجة صح
    الماسكوت بيقولها، فمفيش داعي لتكرارها. */
 var note = el("p", "done-note");
 if (score == null) {
 note.textContent = "إجاباتك محفوظة، ودرجتك بتتحسب على السيرفر.";
 box.appendChild(note);
 } else if (wrong.length) {
 note.textContent = "غلطت في " + ar(wrong.length) + (wrong.length === 1 ? " سؤال" : " أسئلة") + ". هتشوف غلطك والإجابة الصح في صندوقك.";
 box.appendChild(note);
 }

 var sendNote = el("p", "done-note send-note");
 sendNote.id = "done-send";
 box.appendChild(sendNote);

 var actions = el("div", "done-actions");
 var toBox = el("a", "btn-link btn-primary", "شوف غلطك في الصندوق");
 toBox.href = "./#/box";
 var retry = el("button", "btn-link btn-ghost", "ابعت تاني");
 retry.type = "button";
 retry.id = "done-retry";
 retry.hidden = true;
 retry.addEventListener("click", function () {
 if (retry.disabled) return;
 retry.disabled = true;
 retry.textContent = "بيتبعت…";
 retryPending().then(function () {
 retry.disabled = false;
 retry.textContent = "ابعت تاني";
 });
 });
 var home = el("a", "btn-link btn-ghost", "رجّع للامتحانات");
 home.href = "./";
 actions.appendChild(toBox);
 actions.appendChild(retry);
 actions.appendChild(home);
 box.appendChild(actions);

 screenEl.appendChild(box);
 window.scrollTo(0, 0);
 if (scoreNumEl && score != null) countUpScore(scoreNumEl, score);
 paintSendState(state.sendState || "pending", !(state.saved === false));
 }

 /* الدرجة بتطلع من صفر لحد الرقم الحقيقي، والكارت بيعمل pop خفيف.
 لو الجهاز طالب تقليل الحركة، الرقم بيظهر على طول. */
 function countUpScore(node, target) {
 if (!node) return;
 var total = Number(target) || 0;
 if (motion.reduced() || total === 0 || !window.requestAnimationFrame) {
 node.textContent = ar(total);
 return;
 }

 var box = node.parentNode;
 if (box && box.classList) box.classList.add("is-pop");

 var started = 0;
 var raf = 0;
 var stopped = false;
 var dur = motion.duration("--dur-score", 620);

 /* لو إعداد تقليل الحركة اتفعّل والعدّاد شغال: بنوقفه وبنحط الرقم النهائي. */
 function stop() {
 stopped = true;
 if (raf) window.cancelAnimationFrame(raf);
 raf = 0;
 node.textContent = ar(total);
 motion.offReducedChange(stop);
 }

 function frame(now) {
 if (stopped) return;
 /* الشاشة اتغيّرت أو العنصر اتشال: مفيش فايدة نكمل. */
 if (node.isConnected === false) {
 stopped = true;
 motion.offReducedChange(stop);
 return;
 }
 if (!started) started = now;
 var p = Math.min(1, (now - started) / dur);
 var eased = 1 - Math.pow(1 - p, 3); /* سرعة في الأول وهدوء في الآخر */
 node.textContent = ar(Math.round(total * eased));
 if (p < 1) raf = window.requestAnimationFrame(frame);
 else {
 raf = 0;
 node.textContent = ar(total);
 motion.offReducedChange(stop);
 }
 }

 motion.onReducedChange(stop);
 node.textContent = ar(0);
 raf = window.requestAnimationFrame(frame);
 }

 function paintSendState(state, saved) {
 var note = document.getElementById("done-send");
 var retry = document.getElementById("done-retry");
 if (!note) return;
 if (saved === false) {
 note.hidden = false;
 note.textContent = "النتيجة مش متحفظة على الجهاز (المتصفح رافض التخزين). صوّر الشاشة دي قبل ما تقفل.";
 if (retry) retry.hidden = true;
 return;
 }
 if (state === "sent") {
 note.hidden = true;
 note.textContent = "";
 if (retry) retry.hidden = true;
 return;
 }
 if (retry) retry.hidden = false;
 note.hidden = false;
 if (state === "stale") {
 note.textContent = "النسخة اللي عندك من الامتحان قديمة. بنحدّث الصفحة ونعيد التسليم…";
 } else if (navigator.onLine === false) {
 note.textContent = "النت مقطوع. إجاباتك محفوظة على الجهاز، وهتتبعت لوحدها أول ما النت يرجع.";
 } else if (state === "too_many") {
 note.textContent = "بعّتت كتير في وقت قصير. استنى شوية وجرّب تاني — إجاباتك محفوظة على الجهاز.";
 } else if (state === "bad_name") {
 note.textContent = "الاسم مش مقبول. ارجع واكتب اسمك الحقيقي (حروف بس، من غير أرقام أو رموز) وبعدين ابعت تاني — إجاباتك محفوظة على الجهاز.";
 } else if (state === "conflict") {
 note.textContent = "المحاولة دي اتسجلت قبل كده بإجابات مختلفة. درجتك الأصلية محفوظة في صندوقك، ولو عايز تعيد الامتحان ابدأ محاولة جديدة من صفحة الامتحانات.";
 } else if (state === "pending") {
 note.textContent = "إجاباتك اتبعتت، ولسه بنستنى الدرجة من السيرفر…";
 } else {
 note.textContent = "الدرجة ما وصلتش للسيرفر. إجاباتك محفوظة على الجهاز — دوس «ابعت تاني»، أو سيب الصفحة مفتوحة وهتتبعت لوحدها.";
 }
 }

 /* ---------- البوابة ---------- */

 function openGate() {
 gateEl.hidden = false;
 if (identity && identity.name && !gateName.value) gateName.value = identity.name;
 var main = document.getElementById("exam");
 if (main) main.inert = true;
 clearSkeleton();
 setTimeout(function () { gateName.focus(); }, 60);
 }

 gateForm.addEventListener("submit", function (event) {
 event.preventDefault();
 var name = gateName.value.trim().slice(0, 40);
 if (!name) {
 gateNote.hidden = false;
 gateNote.textContent = "اكتب اسمك الأول.";
 gateName.focus();
 return;
 }
 gateNote.hidden = true;
 saveIdentity(name);
 gateEl.hidden = true;
 var shell = document.getElementById("exam");
 if (shell) shell.inert = false;
 boot();
 });

 /* ---------- التشغيل ---------- */

 prevBtn.addEventListener("click", function () {
 if (mode !== "single") return;
 if (current > 0) renderQuestion(current - 1);
 });

 nextBtn.addEventListener("click", function () {
 if (mode === "all") { confirmSubmit(); return; }
 if (current < questions.length - 1) renderQuestion(current + 1);
 else confirmSubmit();
 });

 modeSingleBtn.addEventListener("click", function () { setMode("single"); });
 modeAllBtn.addEventListener("click", function () { setMode("all"); });

 mapToggle.addEventListener("click", function () {
 var open = mapBody.hidden;
 mapBody.hidden = !open;
 mapToggle.setAttribute("aria-expanded", open ? "true" : "false");
 if (open) revealInMap(current);
 });

 function resumeIfScored(entry) {
 if (entry && entry.submit && typeof entry.submit === "object") currentSubmit = entry.submit;
 showDone({
 saved: true,
 sendState: (entry && entry.sendState) || "pending",
 score: entry && entry.score != null ? entry.score : null,
 total: entry && entry.total != null ? entry.total : questions.length,
 wrong: entry && Array.isArray(entry.wrong) ? entry.wrong : [],
 review: entry && Array.isArray(entry.review) ? entry.review : [],
 written: entry && entry.submit && Array.isArray(entry.submit.written) ? entry.submit.written : []
 });
 if (entry && entry.sendState !== "sent") retryPending();
 }

 function boot() {
 /* معرّف المحاولة لازم يكون موجود من أول الصفحة، لأن المسودة والمؤقت
    مربوطين بيه؛ من غيره (لينك ناقص) مكناش بنحفظ ولا نعد الوقت. */
 if (!attemptId) {
 attemptId = stableAttemptId();
 /* ونحطه في اللينك كمان، عشان لو حد عمل refresh أو حفظ اللينك يفضل نفس المحاولة. */
 try {
 var url = new URL(location.href);
 if (!url.searchParams.get("attempt")) {
 url.searchParams.set("attempt", attemptId);
 history.replaceState(null, "", url.toString());
 }
 } catch (e) {}
 }
 if (!paper) {
 showCard("الامتحان مش موجود", "اللينك اللي فتحته مش مضبوط، أو الامتحان اتشال.");
 return;
 }
 if (!questions.length) {
 showCard("الامتحان لسه مش جاهز", "الأسئلة مش متسجلة على الموقع كاملة. جرّب تاني بعد شوية.");
 return;
 }

 /* الماسكوت بيتعمل قبل أي شاشة: الأسئلة والنتيجة الاتنين بيعرضوه. */
 buildMascot();

 var done = findAttempt();
 /* اتسلّمت خلاص (حتى لو الدرجة لسه مجتش من السيرفر): منرجعوش لحل تاني. */
 if (done && (done.score != null || done.submittedAt)) { resumeIfScored(done); return; }

 if (needsName()) { openGate(); return; }

 loadDraft();
 buildMap();
 /* أول ما يفتح الامتحان: ترحيب باسم المادة، مرة واحدة، وبعدها يختفي لوحده. */
 var greetSubject = paper && paper.subject ? String(paper.subject) : "";
 if (greetSubject) mascotSay("هتمتحن " + greetSubject + "؟ يلا بينا", "focus", 4000);
 /* لو رجع للامتحان وهو خلاص عدّى ٨٠٪، مانكررش رسالة التشجيع.
    ونفس الحكاية لكلمة كل ١٠ إجابات: بنبدأ من آخر مرحلة عدّها، مش من الصفر. */
 if (!encouraged) encouraged = answeredCount() >= Math.ceil(questions.length * 0.8);
 lastMilestone = Math.floor(answeredCount() / 10) * 10;
 renderQuestion(0);
 startTimer();
 }

 if (document.readyState === "loading") {
 document.addEventListener("DOMContentLoaded", boot);
 } else {
 boot();
 }
})();
