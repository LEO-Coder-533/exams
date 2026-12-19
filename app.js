(function () {
  "use strict";

  var IDENTITY_KEY = "exams.identity";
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

  var CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var EXAM_FORMS = { one: "امتحان واحد", two: "امتحانين", few: "امتحانات", many: "امتحان" };

  /* ---------- helpers ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function ar(n) { return Number(n).toLocaleString("ar-EG"); }

  function plural(n, forms) {
    if (n === 1) return forms.one;
    if (n === 2) return forms.two;
    if (n >= 3 && n <= 10) return ar(n) + " " + forms.few;
    return ar(n) + " " + forms.many;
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
        url: url
      });
    });

    return { subjects: cleanSubjects, exams: cleanExams };
  }

  var data = buildData(window.EXAM_DATA);

  var subjectsById = {};
  data.subjects.forEach(function (s) { subjectsById[s.id] = s; });

  function examsOf(subjectId) {
    return data.exams.filter(function (exam) { return exam.subject === subjectId; });
  }

  if (data.exams.length) countEl.textContent = plural(data.exams.length, EXAM_FORMS) + " جاهز";
  else countEl.textContent = "مفيش امتحانات لسه";
  footEl.textContent = "أي امتحان جديد بيتضاف هنا أوتوماتيك";

  /* ---------- identity ---------- */

  var memoryIdentity = null;

  function newStudentId() {
    return "st" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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
      whoEl.textContent = "أهلاً " + identity.name + " · تغيير";
      whoEl.setAttribute("aria-label", "الاسم المحفوظ: " + identity.name + ". اضغط لتغيير الاسم");
    }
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

  /* ---------- screens ---------- */

  function examLink(exam) {
    var href = exam.url;
    var identity = readIdentity();
    if (!identity) return href;
    try {
      var target = new URL(exam.url, location.href);
      if (target.origin === location.origin) {
        target.searchParams.set("student", identity.studentId);
        target.searchParams.set("exam", exam.id);
        return target.toString();
      }
    } catch (e) {}
    return href;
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

    var body = el("span", "card-body");
    var title = el("span", "card-title", exam.title);
    title.setAttribute("dir", "auto");
    body.appendChild(title);

    var meta = el("span", "card-meta");
    meta.appendChild(el("span", "pill", exam.type));
    meta.appendChild(el("span", "sep"));
    meta.appendChild(el("span", null, ar(exam.count) + " " + exam.countWord));
    body.appendChild(meta);

    var go = el("span", "go");
    go.innerHTML = CHEVRON;

    a.appendChild(body);
    a.appendChild(go);
    item.appendChild(a);
    return item;
  }

  function renderHome() {
    document.body.dataset.screen = "home";
    ledeEl.hidden = false;
    screenEl.innerHTML = "";

    if (!data.subjects.length) {
      screenEl.appendChild(el("p", "empty", "مفيش امتحانات متسجلة لحد دلوقتي."));
      document.title = SITE_NAME + " · تالتة إعدادي";
      return;
    }

    var list = el("nav", "tiles");
    list.setAttribute("aria-label", "المواد");

    data.subjects.forEach(function (subject, index) {
      var exams = examsOf(subject.id);
      var hasExams = exams.length > 0;
      var tile = document.createElement(hasExams ? "a" : "div");
      tile.className = "tile" + (hasExams ? "" : " soon");
      tile.style.setProperty("--c", subject.color);
      tile.style.setProperty("--d", index);

      if (hasExams) {
        tile.href = "#/s/" + subject.id;
        tile.setAttribute("aria-label", subject.name + "، " + plural(exams.length, EXAM_FORMS));
      } else {
        tile.setAttribute("aria-disabled", "true");
      }

      var name = el("span", "tile-name", subject.name);
      name.setAttribute("dir", "auto");
      tile.appendChild(name);
      tile.appendChild(el("span", "tile-meta", hasExams ? plural(exams.length, EXAM_FORMS) : "قريبًا"));

      if (hasExams) {
        var go = el("span", "tile-go");
        go.innerHTML = CHEVRON;
        tile.appendChild(go);
      }

      list.appendChild(tile);
    });

    screenEl.appendChild(list);

    if (!data.exams.length) {
      screenEl.appendChild(
        el("p", "empty", "الامتحانات لسه بتتجهز. أول ما نعمل امتحان هيظهر هنا في مادته على طول.")
      );
    }

    document.title = SITE_NAME + " · تالتة إعدادي";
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
    head.appendChild(el("p", "subject-count", plural(exams.length, EXAM_FORMS)));

    screenEl.appendChild(back);
    screenEl.appendChild(head);

    if (!exams.length) {
      screenEl.appendChild(el("p", "empty", "لسه مفيش امتحانات في المادة دي."));
    } else {
      var cards = el("ul", "cards");
      exams.forEach(function (exam, index) {
        cards.appendChild(makeCard(exam, subject, index));
      });
      screenEl.appendChild(cards);
    }

    document.title = SITE_NAME + " · " + subject.name;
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
    if (parts[0] === "s" && parts[1] && subjectsById[parts[1]]) renderSubject(parts[1]);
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
})();
