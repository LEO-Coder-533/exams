/* صفحة الامتحان — بتقرا الورقة من papers.js، وبتسجّل المحاولة في نفس
   صندوق النتايج اللي على الموقع (نفس الـ localStorage) وتبعت النتيجة للشيت.

   اللينك اللي بييجي من الموقع: exam.html?student=…&exam=…&attempt=…
   الورقة بتتحدد بالـ id اللي في ?exam=.
*/

(function () {
  "use strict";

  var IDENTITY_KEY = "exams.identity";
  var ATTEMPTS_KEY = "exams.attempts";
  var DRAFTS_KEY = "exams.drafts";
  var MARKS = ["أ", "ب", "ج", "د"];
  var SITE_NAME = "امتحاناتي";

  var params = new URLSearchParams(location.search);
  var examId = String(params.get("exam") || "").trim();
  var studentIdParam = String(params.get("student") || "").trim();
  var attemptId = String(params.get("attempt") || "").trim();

  /* الورقة بتيجي من السكريبت: الأسئلة والاختيارات بس، مفيش إجابة صح في الصفحة.
     papers.js و questions.js بقوا فاضيين. */
  var paper = null;
  var questions = [];
  var paperState = "loading";   /* loading | ready | missing | error */

  var screenEl = document.getElementById("screen");
  var subjectEl = document.getElementById("subject");
  var titleEl = document.getElementById("title");
  var progressEl = document.getElementById("progress");
  var barEl = document.getElementById("bar-fill");
  var counterEl = document.getElementById("counter");
  var answeredEl = document.getElementById("answered");
  var footEl = document.getElementById("foot");
  var prevBtn = document.getElementById("prev");
  var nextBtn = document.getElementById("next");
  var gateEl = document.getElementById("gate");
  var gateForm = document.getElementById("gate-form");
  var gateName = document.getElementById("gate-name");
  var gateNote = document.getElementById("gate-note");

  var identity = readIdentity();
  var studentId = resolveStudentId();
  var answers = {};        /* رقم السؤال -> ترتيب الاختيار */
  var current = 0;
  var isSubmitting = false;
  var lastFocus = null;

  /* ---------- أدوات ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function ar(n) { return Number(n).toLocaleString("ar-EG"); }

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

  /* الهوية: معرّف الطالب اللي في اللينك هو صاحب المحاولة. هوية الجهاز
     بتستخدم بس لو اللينك مش جايب معرّف، عشان جهاز مشترك مايسجّلش
     نتيجة الطالب اللي قبله. */
  function resolveStudentId() {
    if (studentIdParam) return studentIdParam;
    if (identity && identity.studentId) return identity.studentId;
    return newStudentId();
  }

  function cleanQuestions(source, id) {
    if (!source || !Array.isArray(source.questions)) return [];
    var out = [];
    var seen = {};
    source.questions.forEach(function (q, i) {
      if (!q || !Array.isArray(q.options) || q.options.length !== 4) return;
      if (typeof q.text !== "string" || !q.text.trim()) return;
      /* الإجابة الصح مش في الصفحة خلاص. لو جاية مع الورقة (ورقة قديمة) بنقبلها، وإلا عادي. */
      var hasCorrect = typeof q.correct === "number" && q.correct % 1 === 0 && q.correct >= 0 && q.correct <= 3;
      var n = typeof q.n === "number" && q.n % 1 === 0 && q.n > 0 ? q.n : i + 1;
      if (seen[n]) return;
      var options = [];
      var empty = false;
      q.options.forEach(function (o) {
        var text = String(o == null ? "" : o).trim();
        if (!text) empty = true;
        options.push(text);
      });
      if (empty) return;
      seen[n] = true;
      out.push({ n: n, text: q.text, options: options, correct: hasCorrect ? q.correct : null });
    });
    var expected = Number(source.count);
    if (isFinite(expected) && expected > 0 && out.length !== expected) {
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
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(list.slice(-60)));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* المحاولة لازم تكون بنفس المعرّف والامتحان والطالب. */
  function findAttempt() {
    if (!attemptId) return null;
    var list = readAttempts();
    for (var i = list.length - 1; i >= 0; i--) {
      var entry = list[i];
      if (!entry || entry.id !== attemptId) continue;
      if (entry.examId && entry.examId !== examId) continue;
      if (entry.studentId && entry.studentId !== studentId) continue;
      return entry;
    }
    return null;
  }

  function updateAttempt(patch) {
    var list = readAttempts();
    for (var i = list.length - 1; i >= 0; i--) {
      if (!list[i] || list[i].id !== attemptId) continue;
      for (var key in patch) {
        if (Object.prototype.hasOwnProperty.call(patch, key)) list[i][key] = patch[key];
      }
      return writeAttempts(list);
    }
    return false;
  }

  /* ---------- مسودة الإجابات ---------- */

  function readDrafts() {
    try {
      var all = JSON.parse(localStorage.getItem(DRAFTS_KEY) || "{}");
      return all && typeof all === "object" ? all : {};
    } catch (e) {
      return {};
    }
  }

  function saveDraft() {
    if (!attemptId) return;
    try {
      var all = readDrafts();
      all[attemptId] = { answers: answers, savedAt: new Date().toISOString() };
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
    } catch (e) {}
  }

  function loadDraft() {
    if (!attemptId) return;
    var all = readDrafts();
    var draft = all[attemptId];
    if (!draft || !draft.answers || typeof draft.answers !== "object") return;
    questions.forEach(function (q) {
      var pick = draft.answers[q.n];
      if (typeof pick === "number" && pick >= 0 && pick < q.options.length) answers[q.n] = pick;
    });
  }

  function clearDraft() {
    if (!attemptId) return;
    try {
      var all = readDrafts();
      delete all[attemptId];
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
    } catch (e) {}
  }

  /* ---------- رأس الصفحة ---------- */

  function setHeader() {
    if (!paper) return;
    if (paper.subject) subjectEl.textContent = paper.subject;
    titleEl.textContent = paper.title || "امتحان";
    document.title = (paper.title || "امتحان") + " — " + SITE_NAME;
  }

  function showCard(title, text) {
    progressEl.hidden = true;
    footEl.hidden = true;
    screenEl.innerHTML = "";
    var card = el("div", "card-msg");
    card.appendChild(el("h2", null, title));
    if (text) card.appendChild(el("p", null, text));
    var a = el("a", "btn-link btn-ghost", "رجّع للامتحانات");
    a.href = "./";
    card.appendChild(a);
    screenEl.appendChild(card);
  }

  /* ---------- شاشة السؤال ---------- */

  function paintProgress() {
    var total = questions.length;
    barEl.style.width = Math.round(((current + 1) / total) * 100) + "%";
    counterEl.textContent = "السؤال " + ar(current + 1) + " من " + ar(total);
    if (answeredEl) answeredEl.textContent = "أجبت " + ar(answeredCount()) + " من " + ar(total);
  }

  function renderQuestion(index) {
    if (!questions.length) return;
    current = Math.max(0, Math.min(index, questions.length - 1));
    var q = questions[current];

    progressEl.hidden = false;
    footEl.hidden = false;
    paintProgress();

    screenEl.innerHTML = "";
    var card = el("div", "q-card");

    var text = el("p", "q-text", q.text);
    text.id = "q-text";
    text.setAttribute("tabindex", "-1");
    text.setAttribute("dir", "auto");
    card.appendChild(text);

    var group = el("div", "opts");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-labelledby", "q-text");

    q.options.forEach(function (option, i) {
      var label = el("label", "opt");
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "q";
      input.value = String(i);
      input.checked = answers[q.n] === i;
      if (input.checked) label.classList.add("sel");
      input.addEventListener("change", function () {
        answers[q.n] = i;
        var labels = group.querySelectorAll(".opt");
        for (var k = 0; k < labels.length; k++) {
          if (k === i) labels[k].classList.add("sel");
          else labels[k].classList.remove("sel");
        }
        saveDraft();
        paintProgress();
      });
      label.appendChild(input);
      label.appendChild(el("span", "mark", MARKS[i] || String(i + 1)));
      var txt = el("span", "opt-txt", option);
      txt.setAttribute("dir", "auto");
      label.appendChild(txt);
      group.appendChild(label);
    });

    card.appendChild(group);
    screenEl.appendChild(card);

    prevBtn.disabled = current === 0;
    nextBtn.textContent = current === questions.length - 1 ? "سلّم الامتحان" : "التالي";

    window.scrollTo(0, 0);
    try { text.focus({ preventScroll: true }); } catch (e) { text.focus(); }
  }

  /* ---------- التسليم ---------- */

  function answeredCount() {
    var n = 0;
    questions.forEach(function (q) { if (answers[q.n] != null) n++; });
    return n;
  }

  function confirmSubmit() {
    var left = questions.length - answeredCount();
    if (!left) { doSubmit(); return; }

    lastFocus = nextBtn;
    var sheet = el("div", "sheet");
    var card = el("div", "sheet-card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-labelledby", "sheet-title");

    var heading = el("h2", null, "لسه فيه " + ar(left) + (left === 1 ? " سؤال" : " أسئلة") + " من غير إجابة");
    heading.id = "sheet-title";
    card.appendChild(heading);
    card.appendChild(
      el("p", null, "أجبت " + ar(answeredCount()) + " من " + ar(questions.length) + ". الأسئلة اللي من غير إجابة بتتحسب غلط.")
    );

    var actions = el("div", "sheet-actions");
    var go = el("button", "sheet-go", "سلّم برضه");
    go.type = "button";
    var back = el("button", "sheet-back", "راجع الأسئلة");
    back.type = "button";

    function closeSheet(restore) {
      if (sheet.parentNode) document.body.removeChild(sheet);
      document.removeEventListener("keydown", onKey, true);
      var main = document.getElementById("exam");
      if (main) main.inert = false;
      if (restore && lastFocus && lastFocus.focus) {
        try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); }
      }
    }

    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSheet(true);
        return;
      }
      if (event.key !== "Tab") return;
      var items = [go, back];
      var first = items[0];
      var last = items[1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    go.addEventListener("click", function () {
      closeSheet(false);
      doSubmit();
    });
    back.addEventListener("click", function () { closeSheet(true); });

    actions.appendChild(go);
    actions.appendChild(back);
    card.appendChild(actions);
    sheet.appendChild(card);

    var main = document.getElementById("exam");
    if (main) main.inert = true;
    document.body.appendChild(sheet);
    document.addEventListener("keydown", onKey, true);
    setTimeout(function () { go.focus(); }, 40);
  }

  function doSubmit() {
    if (isSubmitting) return;
    isSubmitting = true;

    var picked = {};
    questions.forEach(function (q) {
      var choice = answers[q.n];
      picked[q.n] = choice == null ? "" : (MARKS[choice] || String(choice + 1));
    });

    var name = identity ? identity.name : "";
    showSending();

    /* السيرفر هو اللي بيصحح: بنبعت اختياراتنا، وهو بيرجّع الدرجة والغلط. */
    sendAnswers(name).then(function (res) {
      isSubmitting = false;
      if (!res) { showSendFailed(); return; }
      var score = Number(res.score);
      var wrong = Array.isArray(res.wrong) ? res.wrong : [];
      var review = Array.isArray(res.review) ? res.review : [];
      var saved = recordLocal(name, score, wrong, picked, review);
      showDone(score, wrong, { saved: saved, sendState: "sent" });
    });
  }

  function showSending() {
    progressEl.hidden = true;
    footEl.hidden = true;
    screenEl.innerHTML = "";
    var card = el("div", "card-msg");
    card.appendChild(el("h2", null, "بنسلّم..."));
    card.appendChild(el("p", null, "بنصحح إجاباتك، ثانية واحدة."));
    screenEl.appendChild(card);
    window.scrollTo(0, 0);
  }

  function showSendFailed() {
    progressEl.hidden = true;
    footEl.hidden = true;
    screenEl.innerHTML = "";
    var card = el("div", "card-msg");
    card.appendChild(el("h2", null, "مقدرناش نسلّم"));
    card.appendChild(el("p", null, "النت مش واصل. إجاباتك لسه على الجهاز، جرّب تاني."));
    var retry = el("button", "btn-link btn-primary", "جرّب تاني");
    retry.type = "button";
    retry.addEventListener("click", function () { isSubmitting = false; doSubmit(); });
    card.appendChild(retry);
    var back = el("a", "btn-link btn-ghost", "رجّع للامتحانات");
    back.href = "./";
    card.appendChild(back);
    screenEl.appendChild(card);
    window.scrollTo(0, 0);
  }

  function recordLocal(name, score, wrong, picked, review) {
    if (!attemptId) attemptId = newAttemptId();
    var list = readAttempts();
    var entry = null;
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i] && list[i].id === attemptId) { entry = list[i]; break; }
    }
    var now = new Date().toISOString();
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
    entry.score = score;
    entry.total = questions.length;
    entry.wrong = wrong;
    entry.answers = picked;
    entry.review = Array.isArray(review) ? review : [];
    entry.seenAt = null;
    entry.submittedAt = now;
    entry.sendState = entry.sendState === "sent" ? "sent" : "pending";
    entry.name = name;
    var ok = writeAttempts(list);
    if (ok) clearDraft();
    return ok;
  }

  function sendToSheet(payload) {
    var endpoint = String(window.RESULTS_ENDPOINT || "").trim();
    if (!endpoint) return Promise.resolve(false);
    if (!attemptId) attemptId = newAttemptId();
    return fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "save",
        name: payload.name,
        exam: paper.title || "",
        total: questions.length,
        score: payload.score,
        studentId: studentId,
        attemptId: attemptId,
        wrong: payload.wrong
      })
    })
      .then(function (res) { return res.json(); })
      .then(function (res) { return !!(res && res.ok); })
      .catch(function () { return false; });
  }

  /* بيبعت اختيارات الطالب للسيرفر، والسيرفر بيصحح ويرجّع الدرجة والغلط. */
  function sendAnswers(name) {
    var endpoint = String(window.RESULTS_ENDPOINT || "").trim();
    if (!endpoint) return Promise.resolve(null);
    if (!attemptId) attemptId = newAttemptId();
    return fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "submit",
        exam: examId,
        name: name,
        studentId: studentId,
        attemptId: attemptId,
        answers: answers
      })
    })
      .then(function (res) { return res.json(); })
      .then(function (res) { return res && res.ok ? res : null; })
      .catch(function () { return null; });
  }

  /* بنجيب الورقة من السكريبت (من غير إجابة صح). */
  function loadPaper() {
    var endpoint = String(window.RESULTS_ENDPOINT || "").trim();
    if (!examId) { paperState = "missing"; return Promise.resolve(); }
    if (!endpoint) { paperState = "error"; return Promise.resolve(); }
    return fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "paper", exam: examId })
    })
      .then(function (res) { return res.json(); })
      .then(function (res) {
        if (!res || !res.ok || !res.paper) {
          paperState = res && res.error === "unknown_exam" ? "missing" : "error";
          return;
        }
        paper = res.paper;
        questions = cleanQuestions(paper, examId);
        paperState = "ready";
      })
      .catch(function () { paperState = "error"; });
  }

  /* ---------- شاشة الخلاص ---------- */

  function showDone(score, wrong, state) {
    progressEl.hidden = true;
    footEl.hidden = true;
    screenEl.innerHTML = "";

    var box = el("div", "done");
    box.appendChild(el("span", "done-badge", "تم التسليم"));

    var scoreEl = el("p", "score");
    scoreEl.appendChild(document.createTextNode(ar(score)));
    scoreEl.appendChild(el("small", null, "من " + ar(questions.length)));
    box.appendChild(scoreEl);

    var note = el("p", "done-note");
    if (!wrong.length) note.textContent = "كل الإجابات صح. تمام كده.";
    else note.textContent = "غلطت في " + ar(wrong.length) + (wrong.length === 1 ? " سؤال" : " أسئلة") + ". هتشوف غلطك والإجابة الصح في صندوقك.";
    box.appendChild(note);

    var sendNote = el("p", "done-note send-note");
    sendNote.id = "done-send";
    box.appendChild(sendNote);

    var actions = el("div", "done-actions");
    var toBox = el("a", "btn-link btn-primary", "شوف غلطك في الصندوق");
    toBox.href = "./#/box";
    var home = el("a", "btn-link btn-ghost", "رجّع للامتحانات");
    home.href = "./";
    actions.appendChild(toBox);
    actions.appendChild(home);
    box.appendChild(actions);

    screenEl.appendChild(box);
    window.scrollTo(0, 0);
    paintSendState(state && state.sendState ? state.sendState : "pending", !(state && state.saved === false));
  }

  function paintSendState(state, saved) {
    var note = document.getElementById("done-send");
    if (!note) return;
    if (saved === false) {
      note.hidden = false;
      note.textContent = "النتيجة مش متحفظة على الجهاز (المتصفح رافض التخزين). صوّر الشاشة دي قبل ما تقفل.";
      return;
    }
    if (state === "sent") {
      note.hidden = true;
      note.textContent = "";
      return;
    }
    note.hidden = false;
    note.textContent = "النتيجة محفوظة على الجهاز، ولسه بتتبعت للتصحيح. لو النت قطع هتتبعت تاني لما تفتح الصفحة.";
  }

  /* ---------- البوابة ---------- */

  function openGate() {
    gateEl.hidden = false;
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
    start();
  });

  /* ---------- التشغيل ---------- */

  prevBtn.addEventListener("click", function () {
    if (current > 0) renderQuestion(current - 1);
  });

  nextBtn.addEventListener("click", function () {
    if (current < questions.length - 1) renderQuestion(current + 1);
    else confirmSubmit();
  });

  function resumeIfScored(entry) {
    showDone(Number(entry.score), Array.isArray(entry.wrong) ? entry.wrong : [], {
      saved: true,
      sendState: entry.sendState || "sent"
    });
    if (entry.sendState !== "sent") {
      sendToSheet({
        name: entry.name || (identity ? identity.name : ""),
        score: Number(entry.score),
        wrong: Array.isArray(entry.wrong) ? entry.wrong : []
      }).then(function (ok) {
        if (ok) updateAttempt({ sendState: "sent", sentAt: new Date().toISOString() });
        paintSendState(ok ? "sent" : "failed", true);
      });
    }
  }

  function start() {
    if (paperState === "missing") {
      showCard("الامتحان مش موجود", "اللينك اللي فتحته مش مضبوط، أو الامتحان اتشال.");
      return;
    }
    if (paperState !== "ready") {
      showCard("مش قادرين نحمّل الامتحان", "اتأكد إن النت شغال، وبعدين حدّث الصفحة.");
      return;
    }
    setHeader();
    if (!questions.length) {
      showCard("الامتحان لسه مش جاهز", "الأسئلة مش متسجلة كاملة. جرّب تاني بعد شوية.");
      return;
    }

    var done = findAttempt();
    if (done && done.score != null) { resumeIfScored(done); return; }

    if (!identity) { openGate(); return; }

    loadDraft();
    renderQuestion(0);
  }

  function boot() {
    loadPaper().then(start);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
