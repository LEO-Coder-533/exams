(function () {
  "use strict";

  var IDENTITY_KEY = "exams.identity";
  var ATTEMPTS_KEY = "exams.attempts";
  var MAX_NAME = 40;
  var GRADING_HOUR = 21;
  var GRADING_TEXT = "سيتم التصحيح على الساعة التاسعة مساءً";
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

  /* موعد ظهور النتيجة: النهارده / بكرة / يوم وتاريخه لو أبعد من كده. */
  function dueLabel(ts) {
    var d = new Date(ts);
    var now = new Date();
    var time = d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return "النهارده الساعة " + time;
    if (d.toDateString() === new Date(now.getTime() + 864e5).toDateString()) return "بكرة الساعة " + time;
    return "يوم " + d.toLocaleDateString("ar-EG", { day: "numeric", month: "long" }) + " الساعة " + time;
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

  function readAttempts() {
    try {
      var list = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function writeAttempts(list) {
    try { localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(list.slice(-60))); } catch (e) {}
  }

  function gradingDue(startedAt) {
    var d = new Date(startedAt);
    d.setHours(GRADING_HOUR, 0, 0, 0);
    if (d.getTime() <= new Date(startedAt).getTime()) d.setDate(d.getDate() + 1);
    return d.getTime();
  }

  function isReady(attempt) {
    return attempt.score != null;
  }

  function isOverdue(attempt) {
    return attempt.score == null && Date.now() >= (attempt.dueAt || gradingDue(attempt.startedAt));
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
      open.dueAt = gradingDue(now);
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
        dueAt: gradingDue(now),
        score: null,
        total: null,
        seenAt: null,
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

  /* بيسأل الشيت عن محاولات صاحب الجهاز ده بس، ويحدّث كل حقل بيظهر في البطاقة.
     لو النت وقعت أو السكريبت لسه مش منشور، بيسيب المحفوظ على الجهاز زي ما هو. */
  function syncScores() {
    var identity = readIdentity();
    if (!RESULTS_ENDPOINT || !identity) return Promise.resolve(false);
    return postToSheet({ action: "mine", studentId: identity.studentId })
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
    if (exam.written) {
      note.appendChild(el("p", "sheet-line", GRADING_TEXT));
      note.appendChild(el("p", "sheet-hint", "نتيجتك هتظهر هنا في صندوقك بعد التصحيح."));
    } else {
      /* كله اختياري: مفيش أي كلام عن موعد تصحيح، الدرجة بتظهر على طول. */
      note.appendChild(el("p", "sheet-line", "درجتك هتظهر على طول بعد ما تسلّم."));
    }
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
    sheetEl.hidden = false;
    document.body.classList.add("locked");
    if (pageEl.inert !== undefined) pageEl.inert = true;
    setTimeout(function () { start.focus(); }, 60);
  }

  function closeSheet() {
    if (sheetEl.hidden) return;
    sheetEl.hidden = true;
    document.body.classList.remove("locked");
    if (pageEl.inert !== undefined) pageEl.inert = false;
    pendingExam = null;
    if (sheetOpener && typeof sheetOpener.focus === "function") {
      try { sheetOpener.focus({ preventScroll: true }); } catch (e) { sheetOpener.focus(); }
    }
    sheetOpener = null;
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
      var cards = el("ul", "cards");
      exams.forEach(function (exam, index) {
        cards.appendChild(makeCard(exam, subject, index));
      });
      screenEl.appendChild(cards);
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
        el("p", "empty", "لسه محلتش أي امتحان. أول ما تحل امتحان، نتيجتك هتظهر هنا بعد التصحيح الساعة ٩ بالليل.")
      );
      document.title = SITE_NAME + " — صندوق نتايجك";
      return;
    }

    var list = el("ul", "cards");
    attempts.forEach(function (attempt) {
      var ready = isReady(attempt);
      var item = el("li", "card-item");
      var card = el(ready ? "button" : "div", "card result-card" + (ready && !attempt.seenAt ? " is-new" : "") + (ready ? " is-tappable" : ""));
      if (ready) {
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
      meta.appendChild(el("span", null, "تم التسليم، " + dayLabel(attempt.startedAt)));
      body.appendChild(meta);

      var status = el("span", "result-status");
      if (ready) {
        status.className = "result-status ready";
        status.textContent = attempt.score != null
          ? "درجتك " + ar(attempt.score) + " من " + ar(attempt.total || attempt.count)
          : "تصحيحك جاهز";
      } else if (!(examsById[attempt.examId] && examsById[attempt.examId].written)) {
        /* امتحان اختياري ولسه من غير درجة: يعني ماسلّمش، مش «قيد التصحيح». */
        status.textContent = "لسه مسلّمتش";
      } else if (isOverdue(attempt)) {
        status.textContent = "التصحيح لسه مخلصش";
      } else {
        status.textContent = "قيد التصحيح، النتيجة هتظهر " + dueLabel(attempt.dueAt || gradingDue(attempt.startedAt));
      }
      body.appendChild(status);

      if (ready) {
        body.appendChild(el("span", "result-open", "اعرف غلطك"));
      }

      card.appendChild(body);
      if (ready) {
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

  /* بيلف كل جزء لاتيني (معادلة أو كود) في bdi عشان يترسم شمال-يمين جوه سطر عربي. */
  var ARABIC_RUN = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+/;

  /* اتجاه نص من النص نفسه: عربي rtl وإنجليزي ltr. */
  function dirOf(text) {
    return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(String(text == null ? "" : text)) ? "rtl" : "ltr";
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
    var rest = noBreak(text);
    if (!/[\u0600-\u06FF]/.test(rest)) {
      var only = document.createElement("bdi");
      only.setAttribute("dir", "ltr");
      only.textContent = rest;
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

  function latinRun(text) {
    if (!/[A-Za-z]/.test(text)) return document.createTextNode(text);
    var frag = document.createDocumentFragment();
    var lead = text.match(/^\s+/);
    var trail = text.match(/\s+$/);
    var core = text;
    if (lead) { frag.appendChild(document.createTextNode(lead[0])); core = core.slice(lead[0].length); }
    if (trail && core.length > trail[0].length) { core = core.slice(0, core.length - trail[0].length); }
    var bdi = document.createElement("bdi");
    bdi.setAttribute("dir", "ltr");
    bdi.textContent = core;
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
    sheetBody.innerHTML = "";
    sheetBody.classList.remove("has-scroll");

    /* أرقام الأسئلة الغلط بتيجي من الشيت نص («'2، 3، 5»)، فبنفكها أرقام هنا
       قبل ما نعرضها، عشان ما تتقريش حرف حرف وتطلع «السؤال ليس رقمًا». */
    var wrongNums = normalizeWrong(attempt.wrong);

    /* ورقة الامتحان هي المرجع الحالي للسؤال والإجابة؛ بنك questions.js ممكن
       يفضل فيه ترقيم قديم. نستخدمه للمقاطع النصية وللامتحانات القديمة فقط. */
    var questionBank = (window.EXAM_QUESTIONS || {})[attempt.examId];
    var paperBank = (window.EXAM_PAPERS || {})[attempt.examId];
    var bank = questionBank;
    if (paperBank && Array.isArray(paperBank.questions)) {
      bank = {
        questions: paperBank.questions.map(function (q) {
          var copy = { n: q.n, text: q.text, options: q.options || [] };
          if (typeof q.correct === "number" && q.correct >= 0 && q.correct < copy.options.length) {
            copy.answer = String(copy.options[q.correct]);
          }
          return copy;
        }),
        passages: (questionBank && questionBank.passages) || paperBank.passages || {}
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

    /* أرقام الغلط ممكن توصل ملزوقة في بعضها (٢ و٩ تبقى ٢٩)، فلو عددها مش
       مطابق للدرجة، بنحسب الغلط من إجابات الطالب نفسه + بنك الأسئلة. */
    var expectedWrong = (attempt.total != null && attempt.score != null && Number(attempt.total) > Number(attempt.score))
      ? Number(attempt.total) - Number(attempt.score) : 0;
    if (bank && bank.questions && attempt.answers && (!wrongNums || wrongNums.length !== expectedWrong)) {
      var derived = [];
      bank.questions.forEach(function (q) {
        /* الأسئلة الكتابية مالهاش اختيارات، فمكانها مش هنا. */
        if (!q.options || !q.options.length) return;
        var mine = attempt.answers[q.n];
        var idx = mine == null ? -1 : MARKS.indexOf(String(mine));
        var rightIdx = q.options.indexOf(q.answer);
        if (idx < 0 || rightIdx < 0 || idx !== rightIdx) derived.push(String(q.n));
      });
      if (derived.length === expectedWrong) wrongNums = derived;
    }


    var subject = subjectsById[attempt.subjectId] || { name: attempt.subject, color: "#334155" };
    var head = el("div", "sheet-head");
    head.style.setProperty("--c", subject.color);
    head.appendChild(el("p", "sheet-subject", "امتحان " + (attempt.subject || "")));
    var title = el("h2", "sheet-title", "امتحان " + (attempt.subject || "") + " تم تصحيحه");
    title.id = "sheet-title";
    title.setAttribute("dir", "auto");
    head.appendChild(title);
    head.appendChild(
      el("p", "sheet-meta", "درجتك " + ar(attempt.score) + " من " + ar(attempt.total || attempt.count))
    );
    if (wrongNums && wrongNums.length) {
      head.appendChild(
        el("p", "sheet-meta2", "أخطأت في " + plural(wrongNums.length, WRONG_FORMS) + " من " + ar(attempt.total || attempt.count))
      );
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
        item.appendChild(lineWith("wrong-mine", "إجابتك: ", mine ? optionText(question, mine) : "ماسبتش إجابة"));
        if (question && question.answer != null) {
          item.appendChild(lineWith("wrong-right", "الصح: ", optionText(question, question.answer)));
        }
        wrap.appendChild(item);
      });
      /* الأسئلة الكتابية: بعد التصحيح بنورّي الطالب نقص فين ودرجته في كل سؤال. */
      var wrev = Array.isArray(attempt.writtenReview) ? attempt.writtenReview : [];
      /* الدرجة لازم رقم بين ٠ و١، وأي حاجة تانية بتتجاهل بدل ما تتعرض غلط. */
      function gradedMark(w) {
        if (!w || w.grade == null || w.grade === "") return null;
        var g = Number(w.grade);
        if (!isFinite(g) || g < 0 || g > 1) return null;
        return g;
      }
      function unanswered(w) {
        var st = String((w && w.state) || "").trim();
        return st === "غير مجابة" || st === "not answered";
      }
      var wGraded = wrev.filter(function (w) { var g = gradedMark(w); return g != null && g < 1; });
      var wWaiting = wrev.filter(function (w) { return w && gradedMark(w) == null && !unanswered(w); });
      if (wGraded.length) {
        wrap.appendChild(el("p", "wrong-sec", "الأسئلة الكتابية"));
        wGraded.forEach(function (w) {
          var bankQ = null;
          if (bank && bank.questions) {
            for (var bi = 0; bi < bank.questions.length; bi++) {
              if (String(bank.questions[bi].n) === String(w.n)) { bankQ = bank.questions[bi]; break; }
            }
          }
          var it = el("div", "wrong-item");
          it.appendChild(el("p", "wrong-n", "سؤال " + ar(w.n) + " (كتابي)"));
          var wq = (bankQ && bankQ.text) || w.q || ("سؤال " + ar(w.n) + " — نص السؤال مش متاح");
          var wline = lineWith("wrong-q", "", wq);
          wline.setAttribute("dir", dirOf(wq));
          it.appendChild(wline);
          it.appendChild(lineWith("wrong-mine", "إجابتك: ", w.a || "ماسبتش إجابة"));
          /* الإجابة النموذجية بتيجي من السكربت بعد التصحيح بس. */
          var right = String(w.answer || "");
          if (right) it.appendChild(lineWith("wrong-right", "الصح: ", right));
          it.appendChild(lineWith("wrong-grade", "درجتك: ", ar(gradedMark(w)) + " من ١"));
          wrap.appendChild(it);
        });
      }
      if (wWaiting.length) {
        wrap.appendChild(el("p", "wrong-sec", "فيه " + ar(wWaiting.length) + " سؤال كتابي لسه بيتصحح."));
      }
      var scroller = el("div", "sheet-scroll");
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
    sheetEl.hidden = false;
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
