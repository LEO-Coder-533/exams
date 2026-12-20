/* لوحة المعلّم — كلمة السر بتتحقق في سكريبت جوجل، مش في الصفحة.
   الصفحة دي مفيش فيها أي كلمة سر ولا أي بيانات طلبة. كل حاجة بتيجي من السكريبت. */

(function () {
  "use strict";

  /* عنوان السكريبت — بيتحط بعد ما يتعمل النشر.
     سيبها فاضية لحد ساعتها، والصفحة هتقول إن السكريبت لسه محتاج موافقة. */
  var ENDPOINT = window.ADMIN_ENDPOINT || "";

  /* كلمة السر — مكانها هنا وبس. غيّرها من السطر ده وخلاص. */
  var ADMIN_PASSWORD = "20272027";

  var TOKEN_KEY = "exams.adminToken";
  var screenEl = document.getElementById("screen");
  var noticeEl = document.getElementById("notice");
  var ledeEl = document.getElementById("lede");

  function arNum(n) {
    return String(n == null ? "" : n).replace(/[0-9]/g, function (d) {
      return "٠١٢٣٤٥٦٧٨٩"[Number(d)];
    });
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function token() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }

  function setToken(value) {
    try {
      if (value) sessionStorage.setItem(TOKEN_KEY, value);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }

  function notice(text) {
    if (!text) { noticeEl.hidden = true; noticeEl.textContent = ""; return; }
    noticeEl.textContent = text;
    noticeEl.hidden = false;
  }

  function post(payload) {
    return fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.text().then(function (raw) {
        try { return JSON.parse(raw); }
        catch (e) { throw new Error("bad_response"); }
      });
    });
  }

  /* ---------- الشاشات ---------- */

  function renderLocked() {
    ledeEl.textContent = "بتدخل بكلمة السر، وتكتب درجة كل طالب.";
    screenEl.innerHTML = "";

    var card = el("section", "admin-card");
    card.appendChild(el("h2", "admin-title", "السكريبت لسه محتاج موافقة"));

    var p1 = el("p", "admin-text",
      "لوحة المعلّم بتشتغل من سكريبت جوجل اللي بيسجل النتايج. السكريبت مكتوب ومحفوظ، بس محتاج ضغطة موافقة واحدة من صاحب الحساب عشان يشتغل.");
    var p2 = el("p", "admin-text",
      "قبل الموافقة دي، مفيش قايمة طلبة ولا حفظ درجات. الصفحة مش هتدّعي إنها شغالة.");

    card.appendChild(p1);
    card.appendChild(p2);

    var btn = el("button", "sheet-start", "الدخول مش متاح دلوقتي");
    btn.type = "button";
    btn.disabled = true;
    btn.setAttribute("aria-disabled", "true");
    card.appendChild(btn);

    var note = el("p", "admin-note",
      "كلمة السر مش مكتوبة في الصفحة دي ولا هتتكتب. الصفحة بتبعت كلمة السر للسكريبت وهو اللي بيقرر إذا كانت صح، عشان مفيش طالب يقدر يفتح كود الصفحة وياخد الدرجة.");
    card.appendChild(note);

    screenEl.appendChild(card);
  }

  function renderLogin(message) {
    ledeEl.textContent = "اكتب كلمة السر عشان تدخل.";
    screenEl.innerHTML = "";

    var card = el("section", "admin-card");
    card.appendChild(el("h2", "admin-title", "دخول المعلّم"));

    var form = el("form", "admin-form");
    form.noValidate = true;

    var label = el("label", "admin-label", "كلمة السر");
    label.setAttribute("for", "admin-pass");
    var input = el("input", "admin-input");
    input.id = "admin-pass";
    input.type = "password";
    input.autocomplete = "current-password";
    input.required = true;
    input.enterKeyHint = "go";

    var submit = el("button", "sheet-start", "دخول");
    submit.type = "submit";

    var err = el("p", "admin-error", message || "");
    err.hidden = !message;

    form.appendChild(label);
    form.appendChild(input);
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
        err.textContent = "كلمة السر غلط.";
        err.hidden = false;
        input.focus();
        return;
      }

      setToken("open");
      if (!ENDPOINT) {
        renderLocked();
        return;
      }
      renderList();
    });

    if (!ENDPOINT) {
      var warn = el("p", "admin-note",
        "سكريبت النتائج لسه محتاج موافقة. بعد ما تتفعل، الدخول هيفتح قايمة الطلبة — قبل كده مفيش حاجة هتظهر.");
      form.appendChild(warn);
    }

    card.appendChild(form);
    screenEl.appendChild(card);
    setTimeout(function () { input.focus(); }, 60);
  }

  /* السكريبت مبقاش فيه أي صلاحية إدارية، والتصحيح بقى من الشيت نفسه. */
  function renderSheetOnly() {
    ledeEl.textContent = "التصحيح من الشيت مباشرة.";
    screenEl.innerHTML = "";
    var card = el("section", "admin-card");
    card.appendChild(el("h2", "admin-title", "الدرجات بتتكتب من الشيت"));
    card.appendChild(
      el("p", "admin-text", "لوحة الدرجات هنا اتشالت. الدرجة بتتكتب في عمود «الدرجة» في شيت النتائج، والطالب بيشوفها أول ما الشيت يحفظها.")
    );
    var link = el("a", "admin-open", "افتح شيت النتائج");
    link.href = "https://docs.google.com/spreadsheets/d/1TwKpeHLiFHqWFx8I87SyiT6xDLJ6KNnfz1UwQMjTj4U/edit";
    link.target = "_blank";
    link.rel = "noopener";
    card.appendChild(link);
    screenEl.appendChild(card);
  }

  function renderList() {
    ledeEl.textContent = "الإجابات اللي مستنية تصحيح.";
    screenEl.innerHTML = "";
    notice("");

    var loading = el("p", "empty", "بنجيب الإجابات…");
    screenEl.appendChild(loading);

    post({ action: "list", password: ADMIN_PASSWORD }).then(function (res) {
      if (res && res.error === "bad_token") {
        setToken("");
        renderLogin("الجلسة خلصت. ادخل تاني.");
        return;
      }
      if (res && (res.error === "unknown_action" || res.error === "no_admin")) {
        renderSheetOnly();
        return;
      }
      if (!res || !res.ok) {
        loading.textContent = "مش عارف أجيب الإجابات دلوقتي. جرّب تحديث الصفحة.";
        return;
      }
      drawRows(res.rows || []);
    }).catch(function () {
      loading.textContent = "مش عارف أوصل للسكريبت. اتأكد إن النت شغالة وجرّب تحديث الصفحة.";
    });
  }

  function drawRows(rows) {
    screenEl.innerHTML = "";

    if (!rows.length) {
      screenEl.appendChild(el("p", "empty", "مفيش إجابات مستنية التصحيح دلوقتي."));
      return;
    }

    var list = el("ul", "admin-list");
    rows.forEach(function (row) {
      list.appendChild(makeRow(row));
    });
    screenEl.appendChild(list);
  }

  function makeRow(row) {
    var item = el("li", "admin-row");
    var head = el("div", "admin-row-head");
    head.appendChild(el("span", "admin-name", row.name || "من غير اسم"));
    head.appendChild(el("span", "admin-meta", row.exam || ""));
    item.appendChild(head);

    var meta = el("p", "admin-meta2",
      (row.subject ? row.subject + " · " : "") + (row.submittedAt || ""));
    item.appendChild(meta);

    var form = el("form", "admin-score");
    var input = el("input", "admin-input admin-score-input");
    input.type = "number";
    input.min = "0";
    input.max = String(row.total || 999);
    input.step = "1";
    input.inputMode = "numeric";
    input.placeholder = "الدرجة";
    input.setAttribute("aria-label", "درجة " + (row.name || "الطالب"));
    if (row.score != null && row.score !== "") input.value = row.score;

    var of = el("span", "admin-of", "من " + (row.total ? arNum(row.total) : "—"));
    var save = el("button", "admin-save", "حفظ الدرجة");
    save.type = "submit";

    var savedValue = row.score != null && row.score !== "" ? String(row.score) : "";
    var statusEl = el("span", "admin-status", "");
    item.appendChild(statusEl);

    function sync() {
      var v = input.value.trim();
      var changed = v !== savedValue;
      save.textContent = savedValue === "" ? "حفظ الدرجة" : changed ? "حفظ التعديل" : "تم الحفظ";
      save.disabled = savedValue !== "" && !changed;
      statusEl.textContent = changed
        ? "تعديلات غير محفوظة"
        : savedValue ? "تم التصحيح" : "بانتظار التصحيح";
      statusEl.className = "admin-status" + (changed ? " is-dirty" : savedValue ? " is-done" : "");
    }
    input.addEventListener("input", sync);
    sync();

    form.appendChild(input);
    form.appendChild(of);
    form.appendChild(save);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = input.value.trim();
      var total = Number(row.total) || 0;
      if (value === "" || !/^\d+$/.test(value)) {
        notice("اكتب الدرجة كرقم صحيح.");
        input.focus();
        return;
      }
      if (Number(value) < 0 || (total && Number(value) > total)) {
        notice("الدرجة لازم تكون بين ٠ و" + total + ".");
        input.focus();
        return;
      }
      save.disabled = true;
      save.textContent = "بيحفظ…";
      post({
        action: "score",
        password: ADMIN_PASSWORD,
        attemptId: row.attemptId,
        score: value
      }).then(function (res) {
        save.disabled = false;
        if (res && res.ok) {
          savedValue = value;
          save.classList.add("saved");
          item.classList.add("done");
          sync();
          notice("الدرجة اتحفظت لـ " + (row.name || "الطالب") + ".");
          return;
        }
        save.textContent = "حفظ الدرجة";
        if (res && res.error === "bad_token") {
          setToken("");
          renderLogin("الجلسة خلصت. ادخل تاني.");
          return;
        }
        notice("الدرجة محصلتش. جرّب تاني.");
      }).catch(function () {
        save.disabled = false;
        save.textContent = "حفظ الدرجة";
        notice("مش عارف أوصل للسكريبت. جرّب تاني.");
      });
    });

    item.appendChild(form);
    return item;
  }

  /* ---------- البداية ---------- */

  renderLogin();
})();
