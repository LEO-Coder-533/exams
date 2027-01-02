(function () {
  "use strict";

  var IDENTITY_KEY = "exams.identity";
  var ATTEMPTS_KEY = "exams.attempts";
  var MAX_NAME = 40;
  var SITE_NAME = "امتحاناتي";

  var pageEl = document.getElementById("page");
  var screenEl = document.getElementById("screen");
  var countEl = document.getElementById("count");
  var footEl = document.getElementById("foot-total");
  var ledeEl = document.getElementById("lede");
  var whoEl = document.getElementById("who");
  var gateEl = document.getElementById("gate");
  var gateForm = document.getElementById("gate-form");
  var gateName = document.getElementById("gate-name");
  var gateNote = document.getElementById("gate-note");
  var noticeEl = document.getElementById("notice");
  var sheetEl = document.getElementById("sheet");
  var sheetBody = document.getElementById("sheet-body");
  var sheetMascot = null;   /* وش الماسكوت في كارت المراجعة — واحد بس في المرة */
  var floatMascot = null;   /* الماسكوت العايم اللي بيلف في الصفحة */
  var reviewScrollTimer = 0;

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

  var CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var BOX_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9Z"/><path d="M3 5h18v4H3z"/><path d="M10 13h4"/></svg>';
  var EXAM_FORMS = { one: "امتحان واحد", two: "امتحانين", few: "امتحانات", many: "امتحان" };

  /* ---------- helpers ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function ar(n) {
    var v = Number(n);
    if (!isFinite(v)) {
      var raw = n == null ? "" : String(n);
      return raw === "NaN" ? "—" : raw;
    }
    return v.toLocaleString("ar-EG");
  }

  function plural(n, forms) {
    if (n === 1) return forms.one;
    if (n === 2) return forms.two;
    if (n >= 3 && n <= 10) return ar(n) + " " + forms.few;
    return ar(n) + " " + forms.many;
  }

  function dayLabel(iso) {
    var d = new Date(iso);
    var today = new Date();
    var same = d.toDateString() === today.toDateString();
    var yesterday = new Date(today.getTime() - 864e5).toDateString() === d.toDateString();
    var time = d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
    if (same) return "النهارده " + time;
    if (yesterday) return "امبارح " + time;
    return d.toLocaleDateString("ar-EG", { day: "numeric", month: "long" }) + "، " + time;
  }

  /* ---------- data ---------- */

  function buildData(raw) {
    var source = raw && typeof raw === "object" ? raw : {};
    var subjects = Array.isArray(source.subjects) ? source.subjects : [];
    var exams = Array.isArray(source.exams) ? source.exams : [];

    var subjectIds = [];
    var cleanSubjects = [];

    subjects.forEach(function (subject) {
      if (!subject || typeof subject !== "object") return;
      var id = String(subject.id || "").trim();
      var name = String(subject.name || "").trim();
      if (!id || !name || subjectIds.indexOf(id) !== -1) return;
      subjectIds.push(id);
      cleanSubjects.push({
        id: id,
        name: name,
        color: /^#[0-9a-f]{3,8}$/i.test(String(subject.color || "")) ? subject.color : "#334155"
      });
    });

    var cleanExams = [];
    var seenIds = [];
    exams.forEach(function (exam) {
      if (!exam || typeof exam !== "object") return;
      var subject = String(exam.subject || "").trim();
      var title = String(exam.title || "").trim();
      var type = String(exam.type || "").trim();
      var url = String(exam.url || "").trim();
      var count = Number(exam.count);

      if (subjectIds.indexOf(subject) === -1) return;
      if (!title || !type) return;
      if (!/^https:\/\//i.test(url)) return;
      if (!isFinite(count) || count < 0) return;

      var examId = String(exam.id || subject + "-" + cleanExams.length).trim();
      if (seenIds.indexOf(examId) !== -1) return;
      seenIds.push(examId);

      cleanExams.push({
        id: examId,
        subject: subject,
        title: title,
        type: type,
        count: Math.round(count),
        countWord: String(exam.countWord || "سؤال").trim(),
        url: url,
        /* القسم في صفحة المادة: "full" للشامل على المنهج كله، وأي حاجة تانية "وحدات". */
        section: String(exam.section || "") === "full" ? "full" : "unit",
        /* امتحان فيه أسئلة مقالية بيتصحح بعدين؛ اللي كله اختياري نتيجته فورية. */
        written: exam.written === true || exam.written === "true"
      });
    });

    return { subjects: cleanSubjects, exams: cleanExams };
  }

  var data = buildData(window.EXAM_DATA);
  var subjectsById = {};
  data.subjects.forEach(function (s) { subjectsById[s.id] = s; });
  var examsById = {};
  data.exams.forEach(function (e) { examsById[e.id] = e; });

  function examsOf(subjectId) {
    return data.exams.filter(function (exam) { return exam.subject === subjectId; });
  }

  /* ترتيب امتحانات الوحدات: الوحدة الأولى قبل الثانية... مهما كان ترتيب الإضافة
     في exams.js. العنوان اللي مالوش رقم وحدة بيفضل في مكانه في الآخر. */
  var UNIT_WORDS = {
    "الاولى": 1, "الأولى": 1, "اولى": 1, "أولى": 1,
    "الثانية": 2, "ثانية": 2, "الثالثة": 3, "ثالثة": 3,
    "الرابعة": 4, "رابعة": 4, "الخامسة": 5, "خامسة": 5, "السادسة": 6, "سادسة": 6
  };

  function unitRank(title) {
    var text = String(title || "");
    var match = text.match(/unit\s*([0-9]{1,2})/i);
    if (match) return Number(match[1]);
    match = text.match(/(?:الوحدة|وحدة)\s*([0-9\u0660-\u0669]{1,2})/);
    if (match) {
      return Number(match[1].replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }));
    }
    for (var word in UNIT_WORDS) {
      if (text.indexOf(word) !== -1) return UNIT_WORDS[word];
    }
    return 0;
  }

  function sortByUnit(list) {
    return list
      .map(function (exam, index) { return { exam: exam, index: index, rank: unitRank(exam.title) }; })
      .sort(function (a, b) {
        var ra = a.rank || 99;
        var rb = b.rank || 99;
        if (ra !== rb) return ra - rb;
        return a.index - b.index;
      })
      .map(function (item) { return item.exam; });
  }

  if (data.exams.length) countEl.textContent = plural(data.exams.length, EXAM_FORMS) + " جاهز";
  else countEl.textContent = "مفيش امتحانات جديدة حاليًا";
  footEl.textContent = "أي امتحان جديد بيتضاف هنا أوتوماتيك";

  /* ---------- identity ---------- */

  var memoryIdentity = null;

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

  function readIdentity() {
    if (memoryIdentity) return memoryIdentity;
    try {
      var saved = JSON.parse(localStorage.getItem(IDENTITY_KEY) || "null");
      if (!saved || typeof saved.name !== "string" || !saved.name.trim()) return null;
      if (typeof saved.studentId !== "string" || !saved.studentId.trim()) {
        saved.studentId = newStudentId();
        try { localStorage.setItem(IDENTITY_KEY, JSON.stringify(saved)); } catch (e) {}
      }
      memoryIdentity = saved;
      return saved;
    } catch (e) {
      return null;
    }
  }

  function saveIdentity(identity) {
    memoryIdentity = identity;
    try {
      localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
      return localStorage.getItem(IDENTITY_KEY) === JSON.stringify(identity);
    } catch (e) {
      return false;
    }
  }

  function submitIdentity(name) {
    var existing = readIdentity();
    var identity = {
      name: name,
      studentId: existing ? existing.studentId : newStudentId(),
      savedAt: new Date().toISOString()
    };
    var stored = saveIdentity(identity);
    paintWho(identity);
    if (!stored) {
      gateNote.hidden = false;
      gateNote.textContent = "المتصفح منع الحفظ، اسمك هيفضل في الصفحة دي بس. لو قفلت الموقع هيتسأل تاني.";
      noticeEl.hidden = false;
      noticeEl.textContent = "اسمك متحفظش على الجهاز ده، فهيتسأل تاني لما تفتح الموقع. نتيجة أي امتحان بتحله بتتبعت باسمك برضه.";
    } else {
      noticeEl.hidden = true;
    }
    return stored;
  }

  function paintWho(identity) {
    whoEl.hidden = !identity;
    if (identity) {
      whoEl.textContent = "أهلاً " + identity.name + "، تغيير";
      whoEl.setAttribute("aria-label", "الاسم المحفوظ: " + identity.name + ". اضغط لتغيير الاسم");
    }
  }

  /* ---------- attempts (صندوق النتايج) ---------- */

  /* محاولة واحدة ممكن يكون ليها سجلين: سجل الموقع اللي بيتكتب أول ما الطالب
     يبدأ (من غير إجابات)، وسجل صفحة الامتحان اللي فيه الإجابات والمراجعة.
     الاتنين بنفس معرّف المحاولة، فبنجمعهم في سجل واحد بدل ما يطلعوا كرتين في
     الصندوق، وواحدة منهم تقول «ماسبتش إجابة» على كل سؤال.
     بترجّع قائمة جديدة لو حصل دمج، أو null لو مفيش حاجة اتغيرت. */
  function mergeDuplicateAttempts(list) {
    var out = [];
    var byId = {};
    var merged = false;
    for (var i = 0; i < list.length; i++) {
      var row = list[i];
      if (!row || typeof row !== "object") { merged = true; continue; }
      var id = row.id ? String(row.id) : "";
      var first = id ? byId[id] : null;
      if (!first) {
        if (id) byId[id] = row;
        out.push(row);
        continue;
      }
      merged = true;
      /* الإجابات والمراجعة والدرجة بتاخد من السجل اللي فيهم. */
      if (!first.answers && row.answers) first.answers = row.answers;
      if (!first.submit && row.submit) first.submit = row.submit;
      if (!first.review && row.review) first.review = row.review;
      if (!first.writtenReview && row.writtenReview) first.writtenReview = row.writtenReview;
      if (first.score == null && row.score != null) first.score = row.score;
      if (first.total == null && row.total != null) first.total = row.total;
      if (!first.wrong && row.wrong) first.wrong = row.wrong;
      if (!first.studentId && row.studentId) first.studentId = row.studentId;
      if (!first.name && row.name) first.name = row.name;
      if (!first.title && row.title) first.title = row.title;
      if (!first.seenAt && row.seenAt) first.seenAt = row.seenAt;
      if (!first.sentAt && row.sentAt) first.sentAt = row.sentAt;
      if (!first.submittedAt && row.submittedAt) first.submittedAt = row.submittedAt;
      if (first.sendState !== "sent" && row.sendState === "sent") first.sendState = "sent";
      /* أقدم بداية وأحدث تسليم، عشان وقت الكارت يبقى صح. */
      if (row.startedAt && (!first.startedAt || String(row.startedAt) < String(first.startedAt))) {
        first.startedAt = row.startedAt;
      }
    }
    return merged ? out : null;
  }

  function readAttempts() {
    try {
      var list = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || "[]");
      if (!Array.isArray(list)) return [];
      var merged = mergeDuplicateAttempts(list);
      if (merged) {
        writeAttempts(merged);
        return merged;
      }
      return list;
    } catch (e) {
      return [];
    }
  }

  function writeAttempts(list) {
    try {
      /* المحاولات اللي لسه ما وصلتش للسجل مابتتشالش أبدًا، والباقي آخر ٦٠. */
      var pending = list.filter(function (a) { return a && a.sendState && a.sendState !== "sent"; });
      var done = list.filter(function (a) { return !(a && a.sendState && a.sendState !== "sent"); }).slice(-60);
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(pending.concat(done)));
    } catch (e) {}
  }

  function isReady(attempt) {
    return attempt.score != null;
  }

  function readyUnseen() {
    return readAttempts().filter(function (a) { return isReady(a) && !a.seenAt; });
  }

  function recordAttempt(exam) {
    var identity = readIdentity();
    var list = readAttempts();
    var open = null;
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].examId === exam.id && !list[i].score) { open = list[i]; break; }
    }
    var now = new Date().toISOString();
    if (open) {
      if (!open.id) open.id = newAttemptId();
      open.startedAt = now;
      open.seenAt = null;
      open.name = identity ? identity.name : open.name;
    } else {
      list.push({
        id: newAttemptId(),
        examId: exam.id,
        subjectId: exam.subject,
        title: exam.title,
        subject: (subjectsById[exam.subject] || {}).name || exam.subject,
        count: exam.count,
        countWord: exam.countWord,
        startedAt: now,
        score: null,
        total: null,
        seenAt: null,
        /* معرّف الطالب لازم يتسجل هنا: صفحة الامتحان بتطابق المحاولة بيه،
           ومن غيره كانت بتفتكر إن السجل ده مش للطالب وتكتب سجل تاني. */
        studentId: identity ? identity.studentId : "",
        name: identity ? identity.name : ""
      });
    }
    writeAttempts(list);
    var saved = open;
    for (var j = list.length - 1; j >= 0; j--) {
      if (list[j].examId === exam.id) { saved = list[j]; break; }
    }
    return saved;
  }

  /* الشيت بيحفظ نص زي «'2، 3، 5»: الأبستروف عشان الإكسل ميحوّلهم تاريخ،
     والفاصلة عربية. هنا بنطلّع أرقام الأسئلة بس — بنحوّل الأرقام العربية
     لإنجليزي وبنشيل أي حاجة مش رقم، عشان «السؤال ٢» تطلع رقم مش «ليس رقمًا». */
  function questionNumber(value) {
    var s = String(value == null ? "" : value);
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    s = s.replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
    s = s.replace(/[^0-9]/g, "");
    if (!s || s.length > 3) return "";
    var num = parseInt(s, 10);
    return isFinite(num) && num > 0 ? String(num) : "";
  }

  function normalizeWrong(value) {
    if (!value) return null;
    if (value && typeof value === "object" && Object.prototype.toString.call(value) !== "[object Array]" && value.wrong) value = value.wrong;
    if (!value) return null;
    var parts = [];
    if (typeof value === "string") parts = value.split(/[,\u060C\s]+/);
    else if (Object.prototype.toString.call(value) === "[object Array]") parts = value;
    else return null;
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var n = questionNumber(parts[i]);
      if (n && out.indexOf(n) < 0) out.push(n);
    }
    return out.length ? out : null;
  }

  function normalizeAnswers(value) {
    if (!value || typeof value !== "object" || Object.prototype.toString.call(value) === "[object Array]") return null;
    var source = value.answers || value;
    var out = {};
    var any = false;
    for (var key in source) {
      if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
      if (key === "wrong") continue;
      var v = source[key];
      if (v == null) continue;
      out[key] = String(v);
      any = true;
    }
    return any ? out : null;
  }

  /* مفتاح الجهاز — نفس المفتاح اللي exam.js بيبعته، عشان النتايج تتقرا بيه. */
  function deviceKey() {
    try {
      var saved = localStorage.getItem("exams.device");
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
    try { localStorage.setItem("exams.device", key); } catch (e) {}
    return key;
  }

  function newAttemptId() {
    return "at-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function markSeen(key) {
    var list = readAttempts();
    var changed = false;
    list.forEach(function (a) {
      if ((a.id === key || (!a.id && a.startedAt === key)) && !a.seenAt) {
        a.seenAt = new Date().toISOString();
        changed = true;
      }
    });
    if (changed) writeAttempts(list);
  }

  function markSeenOnView(list) {
    var cards = list.querySelectorAll("[data-attempt]");
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.6) return;
        markSeen(entry.target.getAttribute("data-attempt"));
        io.unobserve(entry.target);
      });
    }, { threshold: 0.6 });
    Array.prototype.forEach.call(cards, function (card) { io.observe(card); });
  }


  /* ---------- الشيت ---------- */

  /* لينك النشر بيتحط في exams.js في سطر window.RESULTS_ENDPOINT. */
  var RESULTS_ENDPOINT = String(window.RESULTS_ENDPOINT || "").trim();

  function postToSheet(payload) {
    return fetch(RESULTS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    }).then(function (res) { return res.json(); });
  }

  /* إعادة إرسال محاولة اتسلّمت بس الإرسال فشل (النت كانت مقطوعة وقت التسليم).
     السكريبت بيمنع التكرار بمعرّف المحاولة، فلو كانت وصلت خلاص مش هيتكتب صف تاني. */
  function setSendState(attempt, state) {
    var key = attempt.id || attempt.startedAt;
    var list = readAttempts();
    var changed = false;
    list.forEach(function (a) {
      if (!a || a.sendState === state) return;
      if (!(a.id === key || (!a.id && a.startedAt === key))) return;
      a.sendState = state;
      if (state === "sent") a.sentAt = new Date().toISOString();
      changed = true;
    });
    if (changed) writeAttempts(list);
  }

  /* بصمة الورقة زي السكريبت وزي exam.js بالظبط (بس من papers.js). */
  function paperSigOf(paper) {
    var list = paper && Array.isArray(paper.questions) ? paper.questions : [];
    var s = "";
    for (var i = 0; i < list.length; i++) {
      var q = list[i] || {};
      var options = Array.isArray(q.options)
        ? q.options.map(function (o) { return String(o == null ? "" : o).trim(); })
        : [];
      s += q.n + "\u0001" + String(q.text == null ? "" : q.text).trim() + "\u0001" + options.join("\u0002") +
        "\u0001" + (q.kind === "written" ? "written" : "mcq") + "\u0001" + String(q.passage == null ? "" : q.passage).trim() + "\u0003";
    }
    /* نفس إصدار مفتاح الإجابة اللي في exam.js. */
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

  function patchAttempt(attempt, patch) {
    var key = attempt.id || attempt.startedAt;
    var list = readAttempts();
    list.forEach(function (a) {
      if (!a || a.id !== key) return;
      for (var k in patch) {
        if (Object.prototype.hasOwnProperty.call(patch, k)) a[k] = patch[k];
      }
    });
    writeAttempts(list);
  }

  /* طلب التسليم لمحاولة: المحفوظ معاها لو موجود، وإلا بنبنيه من إجاباتها
     القديمة والورقة اللي في papers.js. */
  function attemptPayload(attempt) {
    if (!attempt) return null;
    if (attempt.submit && typeof attempt.submit === "object") return attempt.submit;
    var paper = (window.EXAM_PAPERS || {})[attempt.examId];
    if (!paper || !Array.isArray(paper.questions)) return null;
    var identity = readIdentity();
    var picks = {};
    paper.questions.forEach(function (q) {
      if (!q || !Array.isArray(q.options) || !q.options.length) return;
      var mine = attempt.answers && attempt.answers[q.n];
      var idx = MARKS.indexOf(String(mine));
      picks[q.n] = idx >= 0 ? idx : null;
    });
    return {
      action: "submit",
      exam: attempt.examId,
      sig: paperSigOf(paper),
      name: attempt.name || (identity ? identity.name : ""),
      studentId: attempt.studentId || (identity && identity.studentId) || "",
      attemptId: attempt.id || attempt.startedAt,
      deviceKey: deviceKey(),
      answers: picks,
      written: []
    };
  }

  /* قفل إرسال لكل محاولة: مفيش طلبين لنفس المحاولة في نفس الوقت. */
  var sending = {};

  function claimSend(attempt) {
    var key = attempt.id || attempt.startedAt;
    if (!key || sending[key]) return false;
    sending[key] = true;
    return true;
  }

  function releaseSend(attempt) {
    var key = attempt.id || attempt.startedAt;
    if (key) delete sending[key];
  }

  function resendAttempt(attempt, button) {
    var payload = attemptPayload(attempt);
    if (!RESULTS_ENDPOINT || !payload) return;
    if (!claimSend(attempt)) return;
    if (button) {
      button.disabled = true;
      button.textContent = "بيتبعت…";
    }
    postToSheet(payload)
      .then(function (res) {
        if (res && res.ok) {
          patchAttempt(attempt, {
            score: Number(res.score) || 0,
            total: res.total == null ? attempt.total : Number(res.total),
            wrong: Array.isArray(res.wrong) ? res.wrong : [],
            review: Array.isArray(res.review) ? res.review : [],
            sendState: "sent",
            sentAt: new Date().toISOString()
          });
          if (location.hash.replace(/^#\/?/, "") === "box") renderBox();
          return;
        }
        if (button) {
          button.disabled = false;
          button.textContent = "ابعت النتيجة تاني";
        }
      })
      .catch(function () {
        if (button) {
          button.disabled = false;
          button.textContent = "ابعت النتيجة تاني";
        }
      })
      .then(function () { releaseSend(attempt); });
  }

  /* المحاولات اللي اتسلمت والنت كان مقطوع وقتها: بتتبعت لوحدها أول ما
     الصفحة تفتح أو النت يرجع، من غير ما الطالب يعمل حاجة. */
  function flushQueue() {
    if (!RESULTS_ENDPOINT) return;
    var pending = readAttempts().filter(function (a) {
      /* المحاولة اللي السيرفر رفضها بسبب اختلاف الورقة مابتتبعتش لوحدها تاني. */
      if (!a || a.sendState === "sent" || a.stuck === "paper_mismatch") return false;
      return !!(a.submit || a.answers);
    });
    if (!pending.length) return;
    var i = 0;
    (function next() {
      if (i >= pending.length) {
        if (location.hash.replace(/^#\/?/, "") === "box") renderBox();
        return;
      }
      var attempt = pending[i++];
      var payload = attemptPayload(attempt);
      if (!payload || !claimSend(attempt)) { next(); return; }
      postToSheet(payload)
        .then(function (res) {
          if (res && res.error === "paper_mismatch") {
            patchAttempt(attempt, { stuck: "paper_mismatch", sendState: "failed" });
          }
          if (res && res.ok) {
            patchAttempt(attempt, {
              score: Number(res.score) || 0,
              total: res.total == null ? attempt.total : Number(res.total),
              wrong: Array.isArray(res.wrong) ? res.wrong : [],
              review: Array.isArray(res.review) ? res.review : [],
              sendState: "sent",
              sentAt: new Date().toISOString()
            });
          }
          next();
        })
        .catch(function () { next(); })
        .then(function () { releaseSend(attempt); });
    })();
  }

  /* بيسأل الشيت عن محاولات صاحب الجهاز ده بس، ويحدّث كل حقل بيظهر في البطاقة.
     لو النت وقعت أو السكريبت لسه مش منشور، بيسيب المحفوظ على الجهاز زي ما هو. */
  function syncScores() {
    var identity = readIdentity();
    if (!RESULTS_ENDPOINT || !identity) return Promise.resolve(false);
    return postToSheet({ action: "mine", studentId: identity.studentId, deviceKey: deviceKey() })
      .then(function (res) {
        if (!res || !res.ok || !Array.isArray(res.results)) return false;
        var list = readAttempts();
        var changed = false;
        res.results.forEach(function (row) {
          if (!row || !row.attemptId) return;
          for (var i = list.length - 1; i >= 0; i--) {
            if (!list[i].id || list[i].id !== row.attemptId) continue;
            var score = row.score == null ? null : Number(row.score);
            var total = row.total == null ? null : Number(row.total);
            var wrong = normalizeWrong(row.wrong);
            /* لو عدد الأرقام اللي راجعة من الشيت مش مطابق للدرجة (حصل إن رقمين
               اتلزقوا)، بنسيب المحفوظ على الجهاز بدل ما نكتب رقم غلط. */
            var expected = (score != null && total != null && Number(total) > Number(score))
              ? Number(total) - Number(score) : 0;
            if (wrong && wrong.length !== expected) wrong = list[i].wrong || null;
            var wrev = Array.isArray(row.written) ? row.written : [];
            if (
              list[i].score !== score ||
              list[i].total !== total ||
              String(list[i].wrong || "") !== String(wrong || "") ||
              JSON.stringify(list[i].writtenReview || []) !== JSON.stringify(wrev)
            ) {
              list[i].score = score;
              list[i].total = total;
              list[i].wrong = wrong;
              list[i].writtenReview = wrev;
              changed = true;
            }
            break;
          }
        });
        if (changed) writeAttempts(list);
        return changed;
      })
      .catch(function () { return false; });
  }

  /* ---------- gate ---------- */

  var gateOpener = null;

  function focusables() {
    return Array.prototype.slice
      .call(gateEl.querySelectorAll("input, button, [href], select, textarea"))
      .filter(function (node) { return !node.disabled && node.offsetParent !== null; });
  }

  function openGate() {
    var current = readIdentity();
    gateOpener = document.activeElement;
    gateName.value = current ? current.name : "";
    gateNote.hidden = true;
    gateEl.hidden = false;
    document.body.classList.add("locked");
    if (pageEl.inert !== undefined) pageEl.inert = true;
    setTimeout(function () { gateName.focus(); gateName.select(); }, 60);
  }

  function closeGate() {
    gateEl.hidden = true;
    document.body.classList.remove("locked");
    if (pageEl.inert !== undefined) pageEl.inert = false;
    if (gateOpener && gateOpener.focus) gateOpener.focus();
    gateOpener = null;
  }

  gateForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var name = gateName.value.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
    if (!name) {
      gateNote.hidden = false;
      gateNote.textContent = "اكتب اسمك الأول.";
      gateName.focus();
      return;
    }
    submitIdentity(name);
    closeGate();
  });

  gateEl.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      if (readIdentity()) closeGate();
      return;
    }
    if (event.key !== "Tab") return;
    var items = focusables();
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  whoEl.addEventListener("click", openGate);

  if (readIdentity()) paintWho(readIdentity());
  else openGate();

  /* ---------- exam start sheet ---------- */

  var pendingExam = null;
  var sheetOpener = null;

  function openSheet(exam, opener) {
    pendingExam = exam;
    var subject = subjectsById[exam.subject] || { name: exam.subject, color: "#334155" };

    sheetBody.innerHTML = "";
    sheetBody.classList.remove("has-scroll");

    var head = el("div", "sheet-head");
    head.style.setProperty("--c", subject.color);
    head.appendChild(el("p", "sheet-subject", subject.name));
    var title = el("h2", "sheet-title", exam.title);
    title.id = "sheet-title";
    title.setAttribute("dir", "auto");
    head.appendChild(title);
    head.appendChild(el("p", "sheet-meta", exam.type + "، " + ar(exam.count) + " " + exam.countWord));
    sheetBody.appendChild(head);

    var note = el("div", "sheet-note");
    /* كله اختياري: مفيش أي كلام عن موعد تصحيح، الدرجة بتظهر على طول. */
    note.appendChild(el("p", "sheet-line", "درجتك هتظهر على طول بعد ما تسلّم."));
    sheetBody.appendChild(note);

    var start = el("button", "sheet-start", "ابدأ الامتحان");
    start.type = "button";
    start.addEventListener("click", function () {
      var attempt = recordAttempt(exam);
      closeSheet();
      window.location.href = examLink(exam, attempt && attempt.id ? attempt.id : "");
    });

    var cancel = el("button", "sheet-cancel", "بعدين");
    cancel.type = "button";
    cancel.addEventListener("click", closeSheet);

    sheetBody.appendChild(start);
    sheetBody.appendChild(cancel);

    sheetOpener = opener || document.activeElement;
    motion.openSheet(sheetEl);
    document.body.classList.add("locked");
    if (pageEl.inert !== undefined) pageEl.inert = true;
    setTimeout(function () { start.focus(); }, 60);
  }

  /* القفل بيستنى حركة الخروج تخلص، وبعدها بس بيتشال العنصر
     ويرجع التركيز لمكانه. أي نداء تاني وهو بيتقفل بيتجاهل. */
  function closeSheet() {
    if (sheetEl.hidden) return;
    /* أي حاجة شغالة جوه الشيت بتتقفل معاه: مؤقت السكرول ورمشة الماسكوت. */
    if (reviewScrollTimer) {
      window.clearTimeout(reviewScrollTimer);
      reviewScrollTimer = 0;
    }
    if (sheetMascot) sheetMascot.stopBlink();
    if (floatMascot) floatMascot.show();
    motion.closeSheet(sheetEl, function () {
      document.body.classList.remove("locked");
      if (pageEl.inert !== undefined) pageEl.inert = false;
      pendingExam = null;
      if (sheetOpener && typeof sheetOpener.focus === "function") {
        try { sheetOpener.focus({ preventScroll: true }); } catch (e) { sheetOpener.focus(); }
      }
      sheetOpener = null;
    });
  }

  sheetEl.addEventListener("keydown", function (event) {
    if (event.key !== "Tab" || sheetEl.hidden) return;
    var items = sheetBody.querySelectorAll("button, [href]");
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  sheetEl.addEventListener("focusout", function () {
    requestAnimationFrame(function () {
      if (sheetEl.hidden) return;
      if (!sheetBody.contains(document.activeElement)) {
        var start = sheetBody.querySelector(".sheet-start");
        if (start) start.focus();
      }
    });
  });

  sheetEl.addEventListener("click", function (event) {
    if (event.target === sheetEl) closeSheet();
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !sheetEl.hidden) closeSheet();
  });

  /* ---------- screens ---------- */

  function examLink(exam, attemptId) {
    var identity = readIdentity();
    if (!identity) return exam.url;
    try {
      var target = new URL(exam.url, location.href);
      if (target.origin !== location.origin) return exam.url;
      target.searchParams.set("student", identity.studentId);
      target.searchParams.set("exam", exam.id);
      if (attemptId) target.searchParams.set("attempt", attemptId);
      return target.href;
    } catch (e) {
      return exam.url;
    }
  }

  function readyForExam(examId) {
    return readAttempts().some(function (a) {
      return a.examId === examId && isReady(a) && !a.seenAt;
    });
  }

  function makeCard(exam, subject, index) {
    var item = el("li", "card-item");
    var a = document.createElement("a");
    a.className = "card";
    a.href = examLink(exam);
    a.style.setProperty("--c", subject.color);
    a.style.setProperty("--i", index);
    a.setAttribute("data-exam-id", exam.id);
    a.setAttribute(
      "aria-label",
      exam.title + "، " + exam.type + "، " + ar(exam.count) + " " + exam.countWord
    );
    a.addEventListener("click", function (event) {
      event.preventDefault();
      openSheet(exam, a);
    });

    var body = el("span", "card-body");
    var title = el("span", "card-title", exam.title);
    title.setAttribute("dir", "auto");
    body.appendChild(title);

    var meta = el("span", "card-meta");
    meta.appendChild(el("span", "pill", exam.type));
    meta.appendChild(el("span", "sep"));
    meta.appendChild(el("span", null, ar(exam.count) + " " + exam.countWord));
    body.appendChild(meta);

    if (readyForExam(exam.id)) {
      body.appendChild(el("span", "badge", "تصحيحك جاهز"));
    }

    var go = el("span", "go");
    go.innerHTML = CHEVRON;

    a.appendChild(body);
    a.appendChild(go);
    item.appendChild(a);
    return item;
  }

  function boxCard() {
    var unseen = readyUnseen().length;
    var attempts = readAttempts();
    var a = document.createElement("a");
    a.className = "box-link";
    a.href = "#/box";
    a.setAttribute("aria-label", "صندوق نتايجك");

    var icon = el("span", "box-icon");
    icon.innerHTML = BOX_ICON;
    a.appendChild(icon);

    var body = el("span", "box-body");
    body.appendChild(el("span", "box-title", "صندوق نتايجك"));
    body.appendChild(
      el(
        "span",
        "box-sub",
        attempts.length
          ? plural(attempts.length, { one: "محاولة واحدة", two: "محاولتين", few: "محاولات", many: "محاولة" })
          : "لسه محلتش امتحان"
      )
    );
    a.appendChild(body);

    if (unseen) a.appendChild(el("span", "badge", "تصحيحك جاهز"));

    var go = el("span", "go");
    go.innerHTML = CHEVRON;
    a.appendChild(go);
    return a;
  }

  function renderHome() {
    document.body.dataset.screen = "home";
    ledeEl.hidden = false;
    screenEl.innerHTML = "";

    if (!data.subjects.length) {
      screenEl.appendChild(el("p", "empty", "مفيش امتحانات متسجلة لحد دلوقتي."));
      document.title = SITE_NAME + " — تالتة إعدادي";
      return;
    }

    var list = el("nav", "tiles");
    list.setAttribute("aria-label", "المواد");

    data.subjects.forEach(function (subject, index) {
      var exams = examsOf(subject.id);
      var tile = document.createElement("a");
      tile.className = "tile";
      tile.style.setProperty("--c", subject.color);
      tile.style.setProperty("--d", index);
      tile.href = "#/s/" + subject.id;
      tile.setAttribute(
        "aria-label",
        subject.name + "، " + (exams.length ? plural(exams.length, EXAM_FORMS) : "مفيش امتحانات")
      );

      var name = el("span", "tile-name", subject.name);
      name.setAttribute("dir", "auto");
      tile.appendChild(name);
      tile.appendChild(el("span", "tile-meta", exams.length ? plural(exams.length, EXAM_FORMS) : "مفيش امتحانات"));

      var go = el("span", "tile-go");
      go.innerHTML = CHEVRON;
      tile.appendChild(go);

      list.appendChild(tile);
    });

    screenEl.appendChild(list);
    screenEl.appendChild(boxCard());

    if (!data.exams.length) {
      screenEl.appendChild(
        el("p", "empty", "الامتحانات لسه بتتجهز. أول ما نعمل امتحان هيظهر هنا في مادته على طول.")
      );
    }

    document.title = SITE_NAME + " — تالتة إعدادي";
  }

  function renderSubject(subjectId) {
    var subject = subjectsById[subjectId];
    if (!subject) {
      renderHome();
      return;
    }

    var exams = examsOf(subjectId);
    document.body.dataset.screen = "subject";
    ledeEl.hidden = true;
    screenEl.innerHTML = "";

    var back = el("a", "back");
    back.href = "#/";
    back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg><span>كل المواد</span>';

    var head = el("div", "subject-head");
    head.style.setProperty("--c", subject.color);
    var title = el("h1", "subject-title", subject.name);
    title.setAttribute("dir", "auto");
    head.appendChild(title);
    head.appendChild(
      el("p", "subject-count", exams.length ? plural(exams.length, EXAM_FORMS) : "مفيش امتحانات")
    );

    screenEl.appendChild(back);
    screenEl.appendChild(head);

    if (!exams.length) {
      screenEl.appendChild(
        el("p", "empty", "لم يتم تنزيل أي امتحانات في هذه المادة حاليًا.")
      );
    } else {
      /* قسمين لكل مادة: «الوحدات» (امتحان لكل وحدة) و«شامل» (ورقة على المنهج كله).
         القسم الفاضي مش بيتعرض، عشان مايبقاش فيه عنوان وتحته فراغ. */
      var sections = [
        { key: "unit", label: "الوحدات" },
        { key: "full", label: "شامل" }
      ];
      var cardIndex = 0;
      sections.forEach(function (section) {
        var list = exams.filter(function (exam) { return exam.section === section.key; });
        if (!list.length) return;
        if (section.key === "unit") list = sortByUnit(list);

        var groupHead = el("div", "group-head");
        groupHead.appendChild(el("h2", "group-title", section.label));
        groupHead.appendChild(el("span", "group-count", plural(list.length, EXAM_FORMS)));
        screenEl.appendChild(groupHead);

        var cards = el("ul", "cards");
        list.forEach(function (exam) {
          cards.appendChild(makeCard(exam, subject, cardIndex));
          cardIndex += 1;
        });
        screenEl.appendChild(cards);
      });
    }

    document.title = SITE_NAME + " — " + subject.name;
  }

  function renderBox() {
    document.body.dataset.screen = "box";
    ledeEl.hidden = true;
    screenEl.innerHTML = "";

    var back = el("a", "back");
    back.href = "#/";
    back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg><span>كل المواد</span>';

    var head = el("div", "subject-head");
    head.style.setProperty("--c", "#047857");
    var title = el("h1", "subject-title", "صندوق نتايجك");
    head.appendChild(title);

    screenEl.appendChild(back);
    screenEl.appendChild(head);

    var attempts = readAttempts().slice().reverse();

    if (!attempts.length) {
      screenEl.appendChild(
        el("p", "empty", "لسه محلتش أي امتحان. أول ما تحل امتحان، نتيجتك هتظهر هنا على طول.")
      );
      document.title = SITE_NAME + " — صندوق نتايجك";
      return;
    }

    var list = el("ul", "cards");
    attempts.forEach(function (attempt) {
      var ready = isReady(attempt);
      /* اتسلّمت بس الدرجة لسه ما وصلتش من السيرفر (نت مقطوع مثلًا). */
      var waiting = !ready && !!attempt.submittedAt;
      /* اتسلّمت بس ما وصلتش للسجل: مش بنعرضها كأنها نتيجة متسجلة. */
      var unsent = (ready || waiting) && attempt.sendState && attempt.sendState !== "sent";
      var tappable = ready && !unsent;
      var item = el("li", "card-item");
      var card = el(tappable ? "button" : "div", "card result-card" + (ready && !attempt.seenAt ? " is-new" : "") + (tappable ? " is-tappable" : ""));
      if (tappable) {
        card.type = "button";
        card.setAttribute("aria-label", (attempt.title || "") + "، اعرف غلطك");
      }
      var examRef = examsById[attempt.examId];
      var subj = subjectsById[attempt.subjectId || (examRef && examRef.subject)];
      if (subj && subj.color) card.style.setProperty("--c", subj.color);

      var body = el("span", "card-body");
      var name = el("span", "card-title", attempt.title);
      name.setAttribute("dir", "auto");
      body.appendChild(name);

      var meta = el("span", "card-meta");
      meta.appendChild(el("span", "pill", attempt.subject));
      meta.appendChild(el("span", "sep"));
      /* اللي لسه مسلّمتش بتاخد وقت البدء، واللي اتسلّمت بتاخد وقت التسليم. */
      var stamp = (ready || waiting) ? attempt.submittedAt || attempt.startedAt : attempt.startedAt;
      meta.appendChild(el("span", null, ((ready || waiting) ? "تم التسليم، " : "بدأت، ") + dayLabel(stamp)));
      body.appendChild(meta);

      var status = el("span", "result-status");
      if (ready) {
        status.className = "result-status ready";
        status.textContent = attempt.score != null
          ? "درجتك " + ar(attempt.score) + " من " + ar(attempt.total || attempt.count)
          : "النتيجة جاهزة";
      } else if (waiting) {
        /* اتسلّمت بس الدرجة لسه ما رجعتش من السيرفر. */
        status.textContent = "مستنية الإرسال";
        status.style.cssText = "color:#b45309;";
      } else {
        /* كله اختياري: من غير درجة يعني ماسلّمش، مش «قيد التصحيح». */
        status.textContent = "لسه مسلّمتش";
      }
      body.appendChild(status);

      if (unsent) {
        /* ستايل داخلي مقصود: الباجات دي بتوصل مع app.js نفسه، من غير ما نلمس CSS الكاش. */
        var unsentNote = el("span", "result-unsent", waiting
          ? "الدرجة لسه ما وصلتش للسجل — إجاباتك محفوظة على الجهاز"
          : "النتيجة دي لسه ما وصلتش للسجل");
        unsentNote.style.cssText = "margin-top:4px;font-size:12.5px;font-weight:700;color:#b45309;";
        body.appendChild(unsentNote);

        var actions = el("span", "result-actions");
        actions.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;margin-top:10px;";

        var review = el("button", "mini-btn", "اعرف غلطك");
        review.type = "button";
        review.style.cssText = "font:inherit;font-size:13px;font-weight:700;padding:9px 14px;border-radius:999px;border:1px solid #d8dde3;background:#fff;color:#047857;cursor:pointer;";
        review.addEventListener("click", function () { openWrongSheet(attempt); });

        var resend = el("button", "mini-btn primary", "ابعت النتيجة تاني");
        resend.type = "button";
        resend.style.cssText = "font:inherit;font-size:13px;font-weight:700;padding:9px 14px;border-radius:999px;border:1px solid #047857;background:#047857;color:#fff;cursor:pointer;";
        resend.addEventListener("click", function () { resendAttempt(attempt, resend); });

        if (ready) actions.appendChild(review);
        actions.appendChild(resend);
        body.appendChild(actions);
      } else if (ready) {
        body.appendChild(el("span", "result-open", "اعرف غلطك"));
      }

      card.appendChild(body);
      if (tappable) {
        card.addEventListener("click", function () { openWrongSheet(attempt); });
      }
      if (ready && !attempt.seenAt) {
        card.setAttribute("data-attempt", attempt.id || attempt.startedAt);
      }
      item.appendChild(card);
      list.appendChild(item);
    });

    screenEl.appendChild(list);
    screenEl.appendChild(makeResetControl());
    document.title = SITE_NAME + " — صندوق نتايجك";
    markSeenOnView(list);

    /* بيرسم من المحفوظ على طول، وبعدين يسأل الشيت ويحدّث لو الدرجة اتغيرت. */
    syncScores().then(function (changed) { if (changed) renderBox(); });
  }


  /* زر هادي في آخر الصندوق: بيمسح النتايج المحفوظة على الجهاز ده بس. الشيت مش بيتأثر. */
  function makeResetControl() {
    var wrap = el("div", "reset-wrap");

    function showLink() {
      wrap.innerHTML = "";
      var link = el("button", "reset-link", "امسح نتايجي");
      link.type = "button";
      link.addEventListener("click", showConfirm);
      wrap.appendChild(link);
    }

    function showConfirm() {
      wrap.innerHTML = "";
      wrap.appendChild(el("p", "reset-note", "هتمسح النتايج المحفوظة على الجهاز ده. اللي في الشيت مش هيتأثر."));
      var row = el("div", "reset-actions");
      var yes = el("button", "reset-yes", "امسح");
      yes.type = "button";
      yes.addEventListener("click", function () {
        try {
          localStorage.removeItem(ATTEMPTS_KEY);
          localStorage.removeItem("exams.drafts");
        } catch (e) {}
        renderBox();
      });
      var no = el("button", "reset-no", "إلغاء");
      no.type = "button";
      no.addEventListener("click", showLink);
      row.appendChild(yes);
      row.appendChild(no);
      wrap.appendChild(row);
    }

    showLink();
    return wrap;
  }

  var WRONG_FORMS = { one: "سؤال واحد", two: "سؤالين", few: "أسئلة", many: "سؤال" };

  /* بيلف كل جزء لاتيني أو رياضي (معادلة أو كود أو أرقام ورموز) في bdi عشان
     يترسم شمال-يمين جوه سطر عربي.
     «عربي» للتقسيم = حروف وحركات + علامات الترقيم العربي (؟ ، ؛ ٪)، عشان علامة
     الاستفهام تفضل في آخر الجملة العربي مش جوه جزء شمال-يمين. */
  var ARABIC_LETTER = /[\u0621-\u065F\u0670-\u06D3\u06D5\u06E5\u06E6\u06EE\u06EF\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  var ARABIC_RUN = /[\u0621-\u065F\u0670-\u06D3\u06D5\u06E5\u06E6\u06EE\u06EF\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u060C\u061B\u061F\u066A-\u066D]+/;

  /* اتجاه نص من النص نفسه: عربي rtl وإنجليزي/رياضي ltr. */
  function dirOf(text) {
    return ARABIC_LETTER.test(String(text == null ? "" : text)) ? "rtl" : "ltr";
  }

  /* الفاصلة العربية (،) والفاصلة المنقوطة (؛) اللي بين رقمين أو رموز جزء من
     التعبير الرياضي نفسه، مش فصل جملة: بنحطها علامة مؤقتة قبل التقسيم عشان
     المجموعة {−3، 3} تفضل جزء واحد، ونرجّعها فاصلة وقت العرض. */
  var MATH_COMMA = "\uE000";
  var MATH_TOKEN = "0-9A-Za-z\u00b2\u00b3\u00b9\u2070-\u2079\u207a-\u207f\u2080-\u2089\u0370-\u03ff\u2200-\u22ff\u2190-\u2193\u2212\u00d7\u00f7\u221a\u00b0\u2032\u2033\u066b\u066c\u00b7{}\\[\\]()";
  var MATH_COMMA_IN = new RegExp("([" + MATH_TOKEN + "])(\\s*)[\u060C\u061B](\\s*)(?=[" + MATH_TOKEN + "{[(])", "g");

  function protectMathCommas(text) {
    return String(text).replace(MATH_COMMA_IN, function (all, before, sp1, sp2) {
      return before + sp1 + MATH_COMMA + sp2;
    });
  }

  function restoreCommas(text) {
    return String(text).split(MATH_COMMA).join("\u060C");
  }

/* علامات الترقيم (’ ' " , . ; : ? !) مش بتفصل كلمة عن اللي جنبها:
     بنحط Word Joiner (U+2060) عشان المتصفح ميعملش كسر سطر عندها. */
  function noBreak(text) {
    return String(text == null ? "" : text)
      .replace(/([^\s])([\u2019'",.;:!?)\]])(?=\s|$)/g, "$1\u2060$2")
      .replace(/([\u2019'",.;:!?(\[])(?=[^\s])/g, "$1\u2060");
  }

  function bidiText(text) {
    var frag = document.createDocumentFragment();
    var rest = protectMathCommas(noBreak(text));
    if (!ARABIC_LETTER.test(rest)) {
      var only = document.createElement("bdi");
      only.setAttribute("dir", "ltr");
      only.textContent = restoreCommas(rest);
      frag.appendChild(only);
      return frag;
    }
    while (rest.length) {
      var match = ARABIC_RUN.exec(rest);
      if (!match) {
        frag.appendChild(latinRun(rest));
        break;
      }
      if (match.index > 0) frag.appendChild(latinRun(rest.slice(0, match.index)));
      frag.appendChild(document.createTextNode(match[0]));
      rest = rest.slice(match.index + match[0].length);
    }
    return frag;
  }

  /* الأرقام والرموز الرياضية كمان بتتعزل LTR، مش الحروف اللاتينية بس. */
  var MATH_CHAR = /[0-9A-Za-z\u00b2\u00b3\u00b9\u2070-\u2079\u207a-\u207f\u2080-\u2089\u0370-\u03ff\u0300-\u036f\u2200-\u22ff\u2190-\u2193\u2212\u00d7\u00f7\u221a]/;

  function latinRun(text) {
    if (!MATH_CHAR.test(text)) return document.createTextNode(restoreCommas(text));
    var frag = document.createDocumentFragment();
    var lead = text.match(/^\s+/);
    var trail = text.match(/\s+$/);
    var core = text;
    if (lead) { frag.appendChild(document.createTextNode(lead[0])); core = core.slice(lead[0].length); }
    if (trail && core.length > trail[0].length) { core = core.slice(0, core.length - trail[0].length); }
    var bdi = document.createElement("bdi");
    bdi.setAttribute("dir", "ltr");
    bdi.textContent = restoreCommas(core);
    frag.appendChild(bdi);
    if (trail && core.length) frag.appendChild(document.createTextNode(trail[0]));
    return frag;
  }

  function lineWith(className, label, value) {
    var p = el("p", className);
    if (label) p.appendChild(document.createTextNode(label));
    p.appendChild(bidiText(value));
    return p;
  }

  var MARKS = ["أ", "ب", "ج", "د"];

  /* الإجابة بتتسجل في المحاولة بالحرف (أ/ب/ج/د)، فبنحوّلها لنص الاختيار نفسه
     عشان الطالب يشوف «ب) الفولت» مش «ب» لوحدها. */
  function optionText(question, value) {
    var options = question && question.options;
    var text = value == null ? "" : String(value);
    if (!options || !options.length) return text;
    var idx = -1;
    for (var i = 0; i < options.length; i++) {
      if (String(options[i]) === text) { idx = i; break; }
    }
    if (idx < 0) {
      var m = MARKS.indexOf(text);
      if (m >= 0) idx = m;
      else if (/^\d+$/.test(text)) idx = Number(text);
    }
    if (idx < 0 || idx >= options.length) return text;
    return MARKS[idx] + ") " + options[idx];
  }

  function openWrongSheet(attempt) {
    if (floatMascot) floatMascot.hide();
    if (sheetMascot) { sheetMascot.destroy(); sheetMascot = null; }
    sheetBody.innerHTML = "";
    sheetBody.classList.remove("has-scroll");

    /* أرقام الأسئلة الغلط بتيجي من الشيت نص («'2، 3، 5»)، فبنفكها أرقام هنا
       قبل ما نعرضها، عشان ما تتقريش حرف حرف وتطلع «السؤال ليس رقمًا». */
    var wrongNums = normalizeWrong(attempt.wrong);

    /* أسئلة الورقة من papers.js (من غير أي إجابة). الإجابة الصح بتيجي من
       السيرفر مع التصحيح (attempt.review)، مفيش مفتاح إجابات في المتصفح. */
    var paperBank = (window.EXAM_PAPERS || {})[attempt.examId];
    var bank = null;
    if (paperBank && Array.isArray(paperBank.questions)) {
      bank = {
        questions: paperBank.questions.map(function (q) {
          return { n: q.n, text: q.text, options: q.options || [], passage: q.passage || "" };
        }),
        passages: paperBank.passages || {}
      };
    }
    /* المراجعة بتيجي من السيرفر مع التصحيح (attempt.review): نص السؤال والإجابة الصح.
       دي الأولوية؛ البنك المحلي بقى احتياطي للمحاولات القديمة بس. */
    var review = Array.isArray(attempt.review) ? attempt.review : [];
    function reviewItem(num) {
      for (var r = 0; r < review.length; r++) {
        if (String(review[r] && review[r].n) === String(num)) return review[r];
      }
      return null;
    }

    /* أرقام الغلط بقت بتيجي من السيرفر مع التصحيح، فمفيش تخمين هنا. */


    var subject = subjectsById[attempt.subjectId] || { name: attempt.subject, color: "#334155" };
    var head = el("div", "sheet-head");
    head.style.setProperty("--c", subject.color);

    /* الاستيك مان جنب عنوان المراجعة، وشه من نفس نتيجة المحاولة:
       كلها صح = فرحان، ولا حاجة صح = مستغرب، مستنيين الدرجة = نعسان، غير كده عادي. */
    var headText = el("div", "stk-row-text");
    headText.appendChild(el("p", "sheet-subject", "امتحان " + (attempt.subject || "")));
    var title = el("h2", "sheet-title", "امتحان " + (attempt.subject || "") + " تم تصحيحه");
    title.id = "sheet-title";
    title.setAttribute("dir", "auto");
    headText.appendChild(title);
    headText.appendChild(
      el("p", "sheet-meta", "درجتك " + ar(attempt.score) + " من " + ar(attempt.total || attempt.count))
    );

    /* الوش + كلمته من نفس نتيجة المحاولة (نفس دالة كارت النتيجة). */
    var msg = window.Stickman
      ? Stickman.resultMessage({
        waiting: attempt.score == null,
        score: attempt.score,
        total: attempt.total || attempt.count
      })
      : null;
    if (msg && msg.text) {
      /* منطقة حيّة بتتحط فاضية الأول وبعدين يتكتب فيها، عشان قارئ الشاشة
         يعلن التغيير بدل ما يفوت سطر اتولد مليان. */
      var sayLine = el("p", "stk-say");
      sayLine.setAttribute("role", "status");
      sayLine.setAttribute("aria-live", "polite");
      headText.appendChild(sayLine);
      window.setTimeout(function () { sayLine.textContent = msg.text; }, 0);
    }

    if (wrongNums && wrongNums.length) {
      headText.appendChild(
        el("p", "sheet-meta2", "أخطأت في " + plural(wrongNums.length, WRONG_FORMS) + " من " + ar(attempt.total || attempt.count))
      );
    }

    if (msg) {
      var headRow = el("div", "stk-row");
      sheetMascot = Stickman.create({ face: msg.face, size: 52 });
      headRow.appendChild(sheetMascot.el);
      headRow.appendChild(headText);
      head.appendChild(headRow);
    } else {
      head.appendChild(headText);
    }
    sheetBody.appendChild(head);

    var hasWrittenGraded = Array.isArray(attempt.writtenReview) && attempt.writtenReview.some(function (w) {
      if (!w || w.grade == null || w.grade === "") return false;
      var g = Number(w.grade);
      return isFinite(g) && g >= 0 && g < 1;
    });
    if ((!wrongNums || !wrongNums.length) && !hasWrittenGraded) {
      sheetBody.appendChild(el("p", "empty", "محلتش ولا سؤال غلط. تمام كده."));
    } else {
      var wrap = el("div", "wrong-box");
      wrongNums.forEach(function (num) {
        var question = null;
        var fromServer = reviewItem(num);
        if (fromServer) {
          question = { text: fromServer.text || "", answer: fromServer.correct };
        } else if (bank && bank.questions) {
          for (var i = 0; i < bank.questions.length; i++) {
            if (String(bank.questions[i].n) === String(num)) { question = bank.questions[i]; break; }
          }
        }
        var item = el("div", "wrong-item");
        item.appendChild(el("p", "wrong-n", "السؤال " + ar(num)));
        if (question && question.passage && bank && bank.passages && bank.passages[question.passage]) {
          var pd = el("details", "wrong-passage");
          pd.appendChild(el("summary", null, "قطعة القراءة " + question.passage));
          var passText = String(bank.passages[question.passage]);
          var ptxt = el("p", "wrong-passage-text", passText);
          ptxt.setAttribute("dir", dirOf(passText));
          pd.appendChild(ptxt);
          item.appendChild(pd);
        }
        var qText = question && question.text ? question.text : "سؤال " + ar(num);
        var qLine = lineWith("wrong-q", "", qText);
        qLine.setAttribute("dir", dirOf(qText));
        item.appendChild(qLine);
        var mine = attempt.answers && attempt.answers[num] != null ? String(attempt.answers[num]) : "";
        /* السيرفر بيرجّع نص الاختيار اللي الطالب اختاره، وده أدق من العلامة لوحدها. */
        if (fromServer && fromServer.picked) mine = String(fromServer.picked);
        /* «ماسبتش إجابة» بنقولها بس لما نبقى عارفين إنه ماجاوبش فعلًا (السيرفر
           قال كده). لو إجابته مش محفوظة عندنا أصلًا، مانخترعش كلام عنه. */
        if (mine || (fromServer && fromServer.unanswered)) {
          item.appendChild(lineWith("wrong-mine", "إجابتك: ", mine ? optionText(question, mine) : "ماسبتش إجابة"));
        }
        /* سؤال الطالب ماسابش عليه إجابة: السيرفر مش بيرجّع الإجابة الصح (حماية
           من استخراج المفتاح)، فبنقول كده بدل سطر فاضي. */
        if (question && question.answer) {
          item.appendChild(lineWith("wrong-right", "الصح: ", optionText(question, question.answer)));
        } else if (question && fromServer && fromServer.unanswered) {
          item.appendChild(lineWith("wrong-right", "الصح: ", "الإجابة الصح مش بتظهر لسؤال ماسبتش عليه إجابة"));
        }
        wrap.appendChild(item);
      });
      var scroller = el("div", "sheet-scroll");
      /* Review Companion: وهو بيسكرول في غلطه الوش يبقى مستغرب، وبعد ٢٥٠ مللي
         من الوقوف يرجع عادي. */
      if (sheetMascot) {
        sheetMascot.startBlink(5000);
        scroller.addEventListener("scroll", function () {
          sheetMascot.set("surprised");
          if (reviewScrollTimer) window.clearTimeout(reviewScrollTimer);
          reviewScrollTimer = window.setTimeout(function () {
            reviewScrollTimer = 0;
            if (sheetMascot) sheetMascot.set("normal");
          }, 250);
        }, { passive: true });
      }
      scroller.appendChild(wrap);
      sheetBody.appendChild(scroller);
      sheetBody.classList.add("has-scroll");
    }

    var close = el("button", "sheet-start", "تمام");
    close.type = "button";
    close.addEventListener("click", closeSheet);
    sheetBody.appendChild(close);

    if (!sheetEl.dataset.wired) {
      sheetEl.dataset.wired = "1";
      sheetEl.addEventListener("click", function (e) { if (e.target === sheetEl) closeSheet(); });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !sheetEl.hidden) closeSheet();
      });
    }

    sheetOpener = document.activeElement;
    motion.openSheet(sheetEl);
    document.body.classList.add("locked");
    if (pageEl.inert !== undefined) pageEl.inert = true;
    setTimeout(function () { close.focus(); }, 60);
  }


  function focusHeading() {
    var heading = screenEl.querySelector("a.tile, h1");
    if (!heading) return;
    heading.setAttribute("tabindex", "-1");
    try { heading.focus({ preventScroll: true }); } catch (e) { heading.focus(); }
  }

  function route() {
    var hash = (location.hash || "").replace(/^#\/?/, "");
    var parts = hash.split("/");
    if (parts[0] === "box") renderBox();
    else if (parts[0] === "s" && parts[1] && subjectsById[parts[1]]) renderSubject(parts[1]);
    else renderHome();
    window.scrollTo(0, 0);
  }

  var firstRoute = true;

  function handleRoute() {
    route();
    if (firstRoute) { firstRoute = false; return; }
    focusHeading();
  }

  window.addEventListener("hashchange", handleRoute);
  route();

  /* أي محاولة اتسلمت والنت كان مقطوع بتتبعت لوحدها. */
  flushQueue();
  window.addEventListener("online", flushQueue);

  /* الماسكوت العايم: بيظهر مع الصفحة، ومكانه واسمه محفوظين على الجهاز. */
  if (window.Stickman) {
    floatMascot = Stickman.floating({ size: 56 });
    /* Quiet Entry Nod + Idle Blink (في صندوق النتايج بس، مش في الامتحان). */
    floatMascot.nod();
    floatMascot.startBlink(5000);
  }

  /* الرسم خلص — نشيل بلوكات التحميل (لو كانت ظهرت). */
  if (window.__skeletonDone) window.__skeletonDone();

  /* ---------- for exam pages on the same origin ---------- */

  window.ExamsHub = {
    identity: readIdentity,
    recordAttempt: recordAttempt,
    recordScore: function (examId, score, total, wrong) {
      var list = readAttempts();
      for (var i = list.length - 1; i >= 0; i--) {
        if (list[i].examId === examId) {
          list[i].score = Number(score);
          list[i].total = Number(total);
          list[i].wrong = normalizeWrong(wrong);
          list[i].answers = normalizeAnswers(wrong);
          list[i].seenAt = null;
          writeAttempts(list);
          return true;
        }
      }
      return false;
    }
  };
})();
