/* صفحة الامتحان — بتقرا الورقة من papers.js، وبتسجّل المحاولة في نفس
   صندوق النتايج اللي على الموقع (نفس الـ localStorage) وتبعت النتيجة للشيت.

   اللينك اللي بييجي من الموقع: exam.html?student=…&exam=…&attempt=…
   الورقة بتتحدد بالـ id اللي في ?exam=.
*/

(function () {
  "use strict";

  var IDENTITY_KEY = "exams.identity";
  var ATTEMPTS_KEY = "exams.attempts";
  var MARKS = ["أ", "ب", "ج", "د"];
  var SITE_NAME = "امتحاناتي";

  var params = new URLSearchParams(location.search);
  var examId = String(params.get("exam") || "").trim();
  var studentIdParam = String(params.get("student") || "").trim();
  var attemptId = String(params.get("attempt") || "").trim();

  var paper = (window.EXAM_PAPERS || {})[examId] || null;
  var questions = cleanQuestions(paper);

  var screenEl = document.getElementById("screen");
  var subjectEl = document.getElementById("subject");
  var titleEl = document.getElementById("title");
  var progressEl = document.getElementById("progress");
  var barEl = document.getElementById("bar-fill");
  var counterEl = document.getElementById("counter");
  var footEl = document.getElementById("foot");
  var prevBtn = document.getElementById("prev");
  var nextBtn = document.getElementById("next");
  var gateEl = document.getElementById("gate");
  var gateForm = document.getElementById("gate-form");
  var gateName = document.getElementById("gate-name");
  var gateNote = document.getElementById("gate-note");

  var identity = readIdentity();
  var answers = {};      /* رقم السؤال -> ترتيب الاختيار */
  var current = 0;
  var sentState = "";    /* "sent" | "local" | "" */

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

  function cleanQuestions(source) {
    if (!source || !Array.isArray(source.questions)) return [];
    var out = [];
    source.questions.forEach(function (q, i) {
      if (!q || !Array.isArray(q.options) || q.options.length < 2) return;
      if (typeof q.correct !== "number" || q.correct < 0 || q.correct >= q.options.length) return;
      out.push({
        n: typeof q.n === "number" ? q.n : i + 1,
        text: String(q.text || ""),
        options: q.options.map(function (o) { return String(o); }),
        correct: q.correct
      });
    });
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
      studentId: (identity && identity.studentId) || studentIdParam || newStudentId(),
      savedAt: new Date().toISOString()
    };
    try {
      localStorage.setItem(IDENTITY_KEY, JSON.stringify(saved));
      identity = readIdentity() || saved;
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

  function writeAttempts(list) {
    try { localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(list.slice(-60))); } catch (e) {}
  }

  function findAttempt() {
    if (!attemptId) return null;
    var list = readAttempts();
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i] && list[i].id === attemptId) return list[i];
    }
    return null;
  }

  /* ---------- رأس الصفحة ---------- */

  if (paper) {
    if (paper.subject) subjectEl.textContent = paper.subject;
    titleEl.textContent = paper.title || "امتحان";
    document.title = (paper.title || "امتحان") + " · " + SITE_NAME;
  }

  /* ---------- رسايل عامة ---------- */

  function showCard(title, text, linkLabel) {
    progressEl.hidden = true;
    footEl.hidden = true;
    screenEl.innerHTML = "";
    var card = el("div", "card-msg");
    card.appendChild(el("h2", null, title));
    if (text) card.appendChild(el("p", null, text));
    var a = el("a", "btn-link btn-ghost", linkLabel || "رجّع للامتحانات");
    a.href = "./";
    card.appendChild(a);
    screenEl.appendChild(card);
  }

  /* ---------- شاشة السؤال ---------- */

  function renderQuestion(index) {
    if (!questions.length) return;
    current = Math.max(0, Math.min(index, questions.length - 1));
    var q = questions[current];

    progressEl.hidden = false;
    footEl.hidden = false;
    barEl.style.width = Math.round(((current + 1) / questions.length) * 100) + "%";
    counterEl.textContent = "السؤال " + ar(current + 1) + " من " + ar(questions.length);

    screenEl.innerHTML = "";
    var card = el("div", "q-card");
    card.appendChild(el("span", "q-tag", "السؤال " + ar(current + 1)));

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

    var sheet = el("div", "sheet");
    var card = el("div", "sheet-card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.appendChild(el("h2", null, "لسه فيه " + ar(left) + " سؤال من غير إجابة"));
    card.appendChild(el("p", null, "لو سلّمت دلوقتي، الأسئلة اللي من غير إجابة بتتحسب غلط."));

    var actions = el("div", "sheet-actions");
    var go = el("button", "sheet-go", "سلّم برضه");
    go.type = "button";
    go.addEventListener("click", function () {
      document.body.removeChild(sheet);
      doSubmit();
    });
    var back = el("button", "sheet-back", "راجع الأسئلة");
    back.type = "button";
    back.addEventListener("click", function () { document.body.removeChild(sheet); });

    actions.appendChild(go);
    actions.appendChild(back);
    card.appendChild(actions);
    sheet.appendChild(card);
    document.body.appendChild(sheet);
    setTimeout(function () { go.focus(); }, 40);
  }

  function doSubmit() {
    var score = 0;
    var wrong = [];
    var picked = {};

    questions.forEach(function (q) {
      var choice = answers[q.n];
      if (choice === q.correct) {
        score++;
      } else {
        wrong.push(q.n);
      }
      picked[q.n] = choice == null ? "" : (MARKS[choice] || String(choice + 1));
    });

    var name = identity ? identity.name : "";
    var studentId = (identity && identity.studentId) || studentIdParam;

    recordLocal(name, score, wrong, picked);
    showDone(score, wrong);

    sendToSheet({ name: name, studentId: studentId, score: score, wrong: wrong }).then(function (ok) {
      sentState = ok ? "sent" : "local";
      var note = document.getElementById("done-send");
      if (note && !ok) note.hidden = false;
    });
  }

  function recordLocal(name, score, wrong, picked) {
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
        name: name
      };
      list.push(entry);
    }
    entry.score = score;
    entry.total = questions.length;
    entry.wrong = wrong;
    entry.answers = picked;
    entry.seenAt = null;
    entry.submittedAt = now;
    entry.name = name;
    writeAttempts(list);
  }

  function sendToSheet(payload) {
    var endpoint = String(window.RESULTS_ENDPOINT || "").trim();
    if (!endpoint) return Promise.resolve(false);
    return fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "save",
        name: payload.name,
        exam: paper.title || "",
        total: questions.length,
        score: payload.score,
        studentId: payload.studentId,
        attemptId: attemptId,
        wrong: payload.wrong
      })
    })
      .then(function (res) { return res.json(); })
      .then(function (res) { return !!(res && res.ok); })
      .catch(function () { return false; });
  }

  /* ---------- شاشة الخلاص ---------- */

  function showDone(score, wrong) {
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

    var sendNote = el("p", "done-note", "النتيجة محفوظة على الجهاز، وهتظهر في صندوقك.");
    sendNote.id = "done-send";
    sendNote.hidden = sentState !== "local";
    sendNote.style.marginTop = "10px";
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
    boot();
  });

  /* ---------- التشغيل ---------- */

  prevBtn.addEventListener("click", function () {
    if (current > 0) renderQuestion(current - 1);
  });

  nextBtn.addEventListener("click", function () {
    if (current < questions.length - 1) renderQuestion(current + 1);
    else confirmSubmit();
  });

  function boot() {
    if (!paper) {
      showCard("الامتحان مش موجود", "اللينك اللي فتحته مش مضبوط، أو الامتحان اتشال.", "رجّع للامتحانات");
      return;
    }
    if (!questions.length) {
      showCard("الامتحان لسه مش جاهز", "الأسئلة مش متسجلة على الموقع. جرّب تاني بعد شوية.", "رجّع للامتحانات");
      return;
    }

    var done = findAttempt();
    if (done && done.score != null) {
      sentState = "sent";
      showDone(Number(done.score), Array.isArray(done.wrong) ? done.wrong : []);
      return;
    }

    if (!identity) { openGate(); return; }

    renderQuestion(0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
