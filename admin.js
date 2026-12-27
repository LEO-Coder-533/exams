/* لوحة المعلّم — بتعرض نتايج الطلبة اللي وصلت الشيت جوه الصفحة نفسها.
   مفيش أي بيانات محفوظة في ملفات الموقع، ومفيش كلمة سر هنا خالص:

   - الصفحة بتبعت كلمة السر للسكريبت (Apps Script)، والسكريبت هو اللي بيتحقق
     وبيرجّع توكن صالح ٦ ساعات.
   - التوكن بيتحفظ في sessionStorage (بيتمسح لما تقفل التاب)، والنتايج بتتجاب
     بيه من غير ما كلمة السر تتحفظ في المتصفح.
   - أي حد يقرا الملف ده مش هيلاقي فيه كلمة سر ولا نتايج. */

(function () {
  "use strict";

  /* نفس لينك النشر اللي في exams.js (window.RESULTS_ENDPOINT). */
  var ENDPOINT = String(window.RESULTS_ENDPOINT || "").trim();

  var TOKEN_KEY = "exams.adminToken";

  var screenEl = document.getElementById("screen");
  var noticeEl = document.getElementById("notice");
  var ledeEl = document.getElementById("lede");

  var state = {
    token: "",
    rows: [],
    count: 0,
    pending: 0,
    query: "",
    updatedAt: ""
  };

  /* رقم إصدار الطلب: أي طلب قديم رجع بعد قفل/دخول جديد بيتجاهل. */
  var requestVersion = 0;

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

  function ar(n) {
    return String(n).replace(/[0-9]/g, function (d) {
      return "٠١٢٣٤٥٦٧٨٩".charAt(Number(d));
    });
  }

  /* ---------- الاتصال بالسكريبت ---------- */

  function post(body) {
    if (!ENDPOINT) return Promise.resolve({ ok: false, error: "no_endpoint" });
    return fetch(ENDPOINT, {
      method: "POST",
      /* نص عادي بدل application/json عشان مايحتاجش preflight. */
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    })
      .then(function (res) { return res.json(); })
      .catch(function () { return { ok: false, error: "network" }; });
  }

  function askLogin(password) {
    return post({ action: "adminLogin", password: password });
  }

  function askList(token) {
    return post({ action: "list", token: token });
  }

  function errorText(code) {
    if (code === "wrong_password") return "كلمة السر غلط. جرّب تاني.";
    if (code === "no_password_set") return "لسه مفيش كلمة سر متسجلة في السكريبت. المعلّم لازم يحطها في سطر TEACHER_PASSWORD وينشر نسخة جديدة.";
    if (code === "too_many") return "محاولات كتير غلط. استنى شوية وجرّب تاني.";
    if (code === "busy") return "السيرفر مشغول دلوقتي. استنى لحظة وجرّب تاني.";
    if (code === "no_endpoint") return "الصفحة مش متوصّلة بالسكريبت لسه (RESULTS_ENDPOINT فاضي في exams.js).";
    if (code === "unknown_action") return "السكريبت اللي منشور لسه النسخة القديمة. لازم تلزق كود النسخة ٨ في Apps Script وتعمل Deploy من جديد.";
    if (code === "need_password") return "الجلسة خلصت. اكتب كلمة السر تاني.";
    if (code === "network") return "مش عارف أوصل للسيرفر. اتأكد من النت وجرّب تاني.";
    return "حصلت مشكلة. جرّب تاني.";
  }

  function isAuthError(code) {
    return code === "wrong_password" || code === "too_many" || code === "no_password_set" || code === "need_password";
  }

  /* ---------- البحث ---------- */

  /* بيتجاهل الهمزات والتشكيل والمد، عشان البحث يلاقي مهما كتب. */
  function fold(text) {
    return String(text == null ? "" : text)
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/\s+/g, " ")
      .trim();
  }

  function filtered() {
    var q = fold(state.query);
    if (!q) return state.rows;
    var parts = q.split(" ").filter(function (w) { return w; });
    return state.rows.filter(function (row) {
      var hay = fold(row.name + " " + row.exam);
      for (var i = 0; i < parts.length; i++) {
        if (hay.indexOf(parts[i]) < 0) return false;
      }
      return true;
    });
  }

  /* ---------- الشاشة اللي بعد كلمة السر ---------- */

  var tbodyEl = null;
  var metaEl = null;
  var pendingEl = null;

  function renderResults() {
    ledeEl.textContent = "نتايج الطلبة اللي وصلت الشيت.";
    notice("");
    screenEl.innerHTML = "";

    var card = el("section", "admin-card admin-card-wide");
    card.appendChild(el("h2", "admin-title", "نتايج الطلبة"));

    pendingEl = el("p", "admin-pending");
    card.appendChild(pendingEl);

    var search = el("input", "admin-input admin-search");
    search.type = "search";
    search.placeholder = "ابحث بالاسم أو الامتحان";
    search.setAttribute("aria-label", "ابحث بالاسم أو الامتحان");
    search.autocomplete = "off";
    search.addEventListener("input", function () {
      state.query = search.value;
      renderRows();
    });
    card.appendChild(search);

    var bar = el("div", "admin-toolbar");
    metaEl = el("p", "admin-meta-line", "");
    var refresh = el("button", "admin-refresh", "تحديث");
    refresh.type = "button";
    refresh.addEventListener("click", function () {
      if (refresh.disabled) return;
      refresh.disabled = true;
      refresh.textContent = "بنحدّث…";
      loadData().catch(function () {}).then(function () {
        refresh.disabled = false;
        refresh.textContent = "تحديث";
      });
    });
    bar.appendChild(metaEl);
    bar.appendChild(refresh);
    card.appendChild(bar);

    var wrap = el("div", "admin-tablewrap");
    var table = el("table", "admin-table");
    var thead = el("thead");
    var headRow = el("tr");
    [
      ["الاسم", "name"],
      ["الامتحان", "exam"],
      ["الدرجة", "score"],
      ["النسبة", "percent"],
      ["التاريخ", "at"],
      ["غلط", "wrong"]
    ].forEach(function (pair) {
      var th = el("th", null, pair[0]);
      th.scope = "col";
      th.setAttribute("data-col", pair[1]);
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    tbodyEl = el("tbody");
    table.appendChild(tbodyEl);
    wrap.appendChild(table);
    card.appendChild(wrap);

    var lock = el("button", "admin-lock", "اقفل الصفحة");
    lock.type = "button";
    lock.addEventListener("click", function () {
      var token = state.token;
      requestVersion++;          /* أي طلب لسه شغال بيتلغي */
      set(TOKEN_KEY, "");
      state.token = "";
      state.rows = [];
      state.count = 0;
      state.pending = 0;
      state.query = "";
      renderLogin();
      /* بنبطّل التوكن على السيرفر كمان، مش بس في المتصفح. */
      if (token) post({ action: "logout", token: token }).catch(function () {});
    });
    card.appendChild(lock);

    card.appendChild(
      el(
        "p",
        "admin-note",
        "النتايج بتتجاب من شيت النتائج كل مرة تدوس «تحديث». التصحيح اليدوي بيتعمل في الشيت زي الأول."
      )
    );

    screenEl.appendChild(card);

    loading("بنجيب النتايج…");
    loadData();
  }

  function loading(text) {
    if (!tbodyEl) return;
    tbodyEl.innerHTML = "";
    var tr = el("tr", "admin-tr-state");
    var td = el("td", "admin-state", text);
    td.colSpan = 6;
    tr.appendChild(td);
    tbodyEl.appendChild(tr);
  }

  function stateRow(text, retry, keepMeta) {
    if (!tbodyEl) return;
    tbodyEl.innerHTML = "";
    var tr = el("tr", "admin-tr-state");
    var td = el("td", "admin-state", text);
    td.colSpan = 6;
    if (retry) {
      var btn = el("button", "admin-refresh admin-retry", "جرّب تاني");
      btn.type = "button";
      btn.addEventListener("click", function () {
        loading("بنجيب النتايج…");
        loadData();
      });
      td.appendChild(document.createElement("br"));
      td.appendChild(btn);
    }
    tr.appendChild(td);
    tbodyEl.appendChild(tr);
    if (metaEl && !keepMeta) metaEl.textContent = "";
  }

  function loadData() {
    var version = ++requestVersion;
    var token = state.token;

    return askList(token).then(function (res) {
      /* الجلسة اتقفلت أو اتغيرت والطلب ده بقى قديم — مفيش داعي نلمس الشاشة. */
      if (version !== requestVersion || token !== state.token) return;

      if (!res || !res.ok) {
        var code = res && res.error;
        if (isAuthError(code)) {
          set(TOKEN_KEY, "");
          state.token = "";
          renderLogin(errorText(code));
          return;
        }
        stateRow(errorText(code), true);
        return;
      }

      state.rows = res.rows || [];
      state.count = Number(res.count || state.rows.length);
      state.pending = Number(res.pending || 0);
      state.updatedAt = clock();
      renderRows();
    });
  }

  function clock() {
    var d = new Date();
    return ar(("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2));
  }

  function pendingLine() {
    if (!pendingEl) return;
    if (state.pending > 0) {
      pendingEl.textContent = "فيه " + ar(state.pending) + " إجابة كتابة مستنية تصحيح.";
      pendingEl.classList.add("is-on");
    } else {
      pendingEl.textContent = "مفيش إجابات كتابة مستنية تصحيح.";
      pendingEl.classList.remove("is-on");
    }
  }

  function renderRows() {
    if (!tbodyEl) return;
    pendingLine();

    var rows = filtered();
    tbodyEl.innerHTML = "";

    if (!state.rows.length) {
      stateRow("لسه مفيش نتايج متسجلة في الشيت.");
      return;
    }

    if (!rows.length) {
      stateRow("مفيش نتيجة بالاسم أو الامتحان ده.", false, true);
      return;
    }

    var frag = document.createDocumentFragment();
    rows.forEach(function (row) {
      var tr = el("tr");

      var nameCell = el("td", "admin-cell-name");
      nameCell.setAttribute("data-label", "الاسم");
      nameCell.appendChild(el("span", "admin-strong", row.name || "—"));
      if (row.repeat === "مكررة") nameCell.appendChild(el("span", "admin-tag", "مكررة"));
      tr.appendChild(nameCell);

      var examCell = el("td", "admin-cell-exam");
      examCell.setAttribute("data-label", "الامتحان");
      examCell.appendChild(el("span", "admin-exam-name", row.exam || "—"));
      if (row.pending > 0) {
        examCell.appendChild(
          el("span", "admin-tag is-pending", ar(row.pending) + " مستنية تصحيح")
        );
      }
      tr.appendChild(examCell);

      var scoreCell = el("td", "admin-cell-score");
      scoreCell.setAttribute("data-label", "الدرجة");
      if (row.score == null) {
        scoreCell.appendChild(el("span", "admin-dash", "—"));
      } else if (row.total == null) {
        scoreCell.appendChild(el("span", "admin-score-num", ar(row.score)));
      } else {
        scoreCell.appendChild(el("span", "admin-score-num", ar(row.score) + " من " + ar(row.total)));
      }
      tr.appendChild(scoreCell);

      var pctCell = el("td", "admin-cell-percent");
      pctCell.setAttribute("data-label", "النسبة");
      var pct = row.percent ? ar(row.percent).replace("%", "٪") : "";
      if (pct) {
        var strong = el("span", "admin-pct", pct);
        pctCell.appendChild(strong);
      } else {
        pctCell.appendChild(el("span", "admin-dash", "—"));
      }
      tr.appendChild(pctCell);

      var dateCell = el("td", "admin-cell-date");
      dateCell.setAttribute("data-label", "التاريخ");
      var bdi = el("bdi", null, row.at || "—");
      dateCell.appendChild(bdi);
      tr.appendChild(dateCell);

      var wrongCell = el("td", "admin-cell-wrong");
      wrongCell.setAttribute("data-label", "غلط");
      if (row.wrongCount == null) {
        wrongCell.appendChild(el("span", "admin-dash", "—"));
      } else if (row.wrongCount === 0) {
        wrongCell.appendChild(el("span", "admin-dash", "—"));
      } else {
        wrongCell.appendChild(el("span", "admin-wrong-count", ar(row.wrongCount)));
        if (row.wrong) {
          var nums = el("span", "admin-wrong-nums");
          nums.appendChild(el("bdi", null, ar(row.wrong)));
          wrongCell.appendChild(nums);
        }
      }
      tr.appendChild(wrongCell);

      frag.appendChild(tr);
    });
    tbodyEl.appendChild(frag);

    if (metaEl) {
      var shown = rows.length;
      var total = state.count || state.rows.length;
      metaEl.textContent = shown === total
        ? ar(total) + (total === 1 ? " نتيجة" : " نتيجة")
        : ar(shown) + " من " + ar(total);
      if (state.updatedAt) metaEl.textContent += " · آخر تحديث " + state.updatedAt;
    }
  }

  /* ---------- شاشة كلمة السر ---------- */

  function renderLogin(message) {
    ledeEl.textContent = "اكتب كلمة السر عشان تدخل.";
    notice("");
    tbodyEl = null;
    metaEl = null;
    pendingEl = null;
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

      askLogin(value).then(function (res) {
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

        state.token = String(res.token || "");
        state.rows = [];
        state.count = 0;
        state.pending = 0;
        state.query = "";
        state.updatedAt = "";
        set(TOKEN_KEY, state.token);
        renderResults();
      });
    });

    card.appendChild(form);
    card.appendChild(
      el(
        "p",
        "admin-note",
        "الصفحة دي مش متوصّلة من الموقع، ومفيش فيها أسماء ولا درجات قبل الدخول. الجلسة بتفضل مفتوحة لحد ما تقفل التاب."
      )
    );

    screenEl.appendChild(card);
    setTimeout(function () { input.focus(); }, 60);
  }

  /* ---------- البداية ---------- */

  var saved = get(TOKEN_KEY);
  if (saved) {
    state.token = saved;
    renderResults();
  } else {
    renderLogin();
  }
})();
