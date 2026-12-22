/* لوحة المعلّم — الصفحة دي مش بتصحح ومفيش فيها بيانات طلبة.
   الدرجات بتتكتب في شيت النتائج، والصفحة دي بتوصّل له.

   كلمة السر مش هنا خالص: الصفحة بتبعت اللي المستخدم كتبه للسكريبت
   (Apps Script)، والسكريبت هو اللي بيتحقق ويرجّع لينك الشيت لو الكلمة صح.
   يعني أي حد يقرا الملف ده مش هيلاقي فيه كلمة سر. */

(function () {
  "use strict";

  /* نفس لينك النشر اللي في exams.js (window.RESULTS_ENDPOINT). */
  var ENDPOINT = String(window.RESULTS_ENDPOINT || "").trim();

  var UNLOCK_KEY = "exams.adminUnlocked";
  var SHEET_KEY = "exams.adminSheet";

  var screenEl = document.getElementById("screen");
  var noticeEl = document.getElementById("notice");
  var ledeEl = document.getElementById("lede");

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function get(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }

  function set(key, value) {
    try {
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch (e) {}
  }

  function notice(text) {
    if (!text) { noticeEl.hidden = true; noticeEl.textContent = ""; return; }
    noticeEl.textContent = text;
    noticeEl.hidden = false;
  }

  /* ---------- التحقق من كلمة السر على السيرفر ---------- */

  function askServer(password) {
    if (!ENDPOINT) return Promise.resolve({ ok: false, error: "no_endpoint" });
    return fetch(ENDPOINT, {
      method: "POST",
      /* نص عادي بدل application/json عشان مايحتاجش preflight. */
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "adminLogin", password: password })
    })
      .then(function (res) { return res.json(); })
      .catch(function () { return { ok: false, error: "network" }; });
  }

  function errorText(code) {
    if (code === "wrong_password") return "كلمة السر غلط. جرّب تاني.";
    if (code === "no_password_set") return "لسه مفيش كلمة سر متسجلة في السكريبت. المعلّم لازم يحطها في سطر TEACHER_PASSWORD وينشر نسخة جديدة.";
    if (code === "too_many") return "محاولات كتير غلط. استنى شوية وجرّب تاني.";
    if (code === "no_endpoint") return "الصفحة مش متوصّلة بالسكريبت لسه (RESULTS_ENDPOINT فاضي في exams.js).";
    if (code === "unknown_action") return "السكريبت اللي منشور لسه النسخة القديمة. لازم تلزق كود النسخة ٧ في Apps Script وتعمل Deploy من جديد.";
    if (code === "network") return "مش عارف أوصل للسيرفر. اتأكد من النت وجرّب تاني.";
    return "حصلت مشكلة. جرّب تاني.";
  }

  /* ---------- الشاشة اللي بعد كلمة السر ---------- */

  function renderSheet() {
    var sheetUrl = get(SHEET_KEY) || "";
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

    if (sheetUrl) {
      var link = el("a", "admin-open", "افتح شيت النتائج");
      link.href = sheetUrl;
      link.target = "_blank";
      link.rel = "noopener";
      card.appendChild(link);
    }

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
      set(UNLOCK_KEY, "");
      set(SHEET_KEY, "");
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

      submit.disabled = true;
      submit.textContent = "بنتأكد...";
      notice("");

      askServer(value).then(function (res) {
        submit.disabled = false;
        submit.textContent = "دخول";

        if (!res || !res.ok) {
          input.value = "";
          input.type = "password";
          toggle.textContent = "إظهار";
          toggle.setAttribute("aria-label", "إظهار كلمة السر");
          toggle.setAttribute("aria-pressed", "false");
          err.textContent = errorText(res && res.error);
          err.hidden = false;
          input.focus();
          return;
        }

        set(UNLOCK_KEY, "1");
        set(SHEET_KEY, res.sheetUrl || "");
        renderSheet();
      });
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

  if (get(UNLOCK_KEY) === "1" && get(SHEET_KEY)) renderSheet();
  else renderLogin();
})();
