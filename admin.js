/* لوحة المعلّم — الصفحة دي مش بتصحح ومفيش فيها بيانات طلبة.
   الدرجات بتتكتب في شيت النتائج، والصفحة دي بتوصّل له.

   كلمة السر مكانها في السطر اللي تحت وبس. */

(function () {
  "use strict";

  var ADMIN_PASSWORD = "20272027"; // ← كلمة السر هنا وبس

  var UNLOCK_KEY = "exams.adminUnlocked";
  var SHEET_URL = "https://docs.google.com/spreadsheets/d/1TwKpeHLiFHqWFx8I87SyiT6xDLJ6KNnfz1UwQMjTj4U/edit";

  var screenEl = document.getElementById("screen");
  var noticeEl = document.getElementById("notice");
  var ledeEl = document.getElementById("lede");

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function isUnlocked() {
    try { return sessionStorage.getItem(UNLOCK_KEY) === "1"; } catch (e) { return false; }
  }

  function setUnlocked(value) {
    try {
      if (value) sessionStorage.setItem(UNLOCK_KEY, "1");
      else sessionStorage.removeItem(UNLOCK_KEY);
    } catch (e) {}
  }

  function notice(text) {
    if (!text) { noticeEl.hidden = true; noticeEl.textContent = ""; return; }
    noticeEl.textContent = text;
    noticeEl.hidden = false;
  }

  /* ---------- الشاشة اللي بعد كلمة السر ---------- */

  function renderSheet() {
    ledeEl.textContent = "التصحيح من الشيت مباشرة.";
    notice("");
    screenEl.innerHTML = "";

    var card = el("section", "admin-card");
    card.appendChild(el("h2", "admin-title", "الدرجات بتتكتب من الشيت"));

    card.appendChild(
      el(
        "p",
        "admin-text",
        "الصفحة دي مش بتعرض درجات ومش بتصحح. الدرجة بتتكتب في عمود «الدرجة» في شيت النتائج، والطالب بيشوفها في صندوقه أول ما الشيت يحفظها."
      )
    );

    var link = el("a", "admin-open", "افتح شيت النتائج");
    link.href = SHEET_URL;
    link.target = "_blank";
    link.rel = "noopener";
    card.appendChild(link);

    card.appendChild(
      el(
        "p",
        "admin-note",
        "الصفحة دي مفيش فيها أسماء ولا درجات ولا أسئلة. لو فتحتها بالغلط، اقفلها وخلاص."
      )
    );

    var lock = el("button", "admin-lock", "اقفل الصفحة");
    lock.type = "button";
    lock.addEventListener("click", function () {
      setUnlocked(false);
      renderLogin();
    });
    card.appendChild(lock);

    screenEl.appendChild(card);
  }

  /* ---------- شاشة كلمة السر ---------- */

  function renderLogin(message) {
    ledeEl.textContent = "اكتب كلمة السر عشان تدخل.";
    notice("");
    screenEl.innerHTML = "";

    var card = el("section", "admin-card");
    card.appendChild(el("h2", "admin-title", "دخول المعلّم"));

    var form = el("form", "admin-form");
    form.noValidate = true;

    var label = el("label", "admin-label", "كلمة السر");
    label.setAttribute("for", "admin-pass");

    var row = el("div", "admin-pass-row");
    var input = el("input", "admin-input admin-pass-input");
    input.id = "admin-pass";
    input.type = "password";
    input.autocomplete = "current-password";
    input.required = true;
    input.enterKeyHint = "go";
    input.setAttribute("aria-describedby", "admin-pass-error");

    var toggle = el("button", "admin-toggle", "إظهار");
    toggle.type = "button";
    toggle.setAttribute("aria-label", "إظهار كلمة السر");
    toggle.setAttribute("aria-pressed", "false");
    toggle.addEventListener("click", function () {
      var shown = input.type === "text";
      input.type = shown ? "password" : "text";
      toggle.textContent = shown ? "إظهار" : "إخفاء";
      toggle.setAttribute("aria-label", shown ? "إظهار كلمة السر" : "إخفاء كلمة السر");
      toggle.setAttribute("aria-pressed", shown ? "false" : "true");
      input.focus();
    });

    row.appendChild(input);
    row.appendChild(toggle);

    var err = el("p", "admin-error", message || "");
    err.id = "admin-pass-error";
    err.hidden = !message;

    var submit = el("button", "sheet-start", "دخول");
    submit.type = "submit";

    form.appendChild(label);
    form.appendChild(row);
    form.appendChild(err);
    form.appendChild(submit);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = input.value;
      if (!value) {
        err.textContent = "اكتب كلمة السر الأول.";
        err.hidden = false;
        input.focus();
        return;
      }
      if (value !== ADMIN_PASSWORD) {
        input.value = "";
        input.type = "password";
        toggle.textContent = "إظهار";
        toggle.setAttribute("aria-label", "إظهار كلمة السر");
        toggle.setAttribute("aria-pressed", "false");
        err.textContent = "كلمة السر غلط. جرّب تاني.";
        err.hidden = false;
        input.focus();
        return;
      }
      setUnlocked(true);
      renderSheet();
    });

    card.appendChild(form);
    card.appendChild(
      el(
        "p",
        "admin-note",
        "الصفحة دي مش متوصّلة من الموقع، ومفيش فيها أسماء ولا درجات. الدخول بيفضل مفتوح لحد ما تقفل التاب."
      )
    );

    screenEl.appendChild(card);
    setTimeout(function () { input.focus(); }, 60);
  }

  /* ---------- البداية ---------- */

  if (isUnlocked()) renderSheet();
  else renderLogin();
})();
