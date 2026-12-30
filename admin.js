/* لوحة المعلّم — نتايج الطلبة ورسايلهم، الاتنين جوه الصفحة نفسها.
   مفيش أي بيانات محفوظة في ملفات الموقع، ومفيش كلمة سر هنا خالص:

   - الصفحة بتبعت كلمة السر للسكريبت (Apps Script)، والسكريبت هو اللي بيتحقق
     وبيرجّع توكن صالح ٦ ساعات.
   - التوكن بيتحفظ في sessionStorage (بيتمسح لما تقفل التاب)، والنتايج والرسايل
     بتتجاب بيه من غير ما كلمة السر تتحفظ في المتصفح.
   - أي حد يقرا الملف ده مش هيلاقي فيه كلمة سر ولا نتايج ولا رسايل. */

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
    tab: "results",
    rows: [],
    count: 0,
    pending: 0,
    messages: [],
    msgCount: 0,
    query: "",
    updatedAt: ""
  };

  /* رقم إصدار الطلب: أي طلب قديم رجع بعد قفل/دخول جديد بيتجاهل. */
  var requestVersion = 0;

  var tbodyEl = null;
  var metaEl = null;
  var msgListEl = null;
  var bodyEl = null;
  var tabsEl = null;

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
      .then(function (res) {
        if (!res.ok) throw new Error("http_" + res.status);
        return res.json();
      })
      .catch(function () { return { ok: false, error: "network" }; });
  }

  function askLogin(password) {
    return post({ action: "adminLogin", password: password });
  }

  function askList(token) {
    return post({ action: "list", token: token });
  }

  function askMessages(token) {
    return post({ action: "messages", token: token });
  }

  function errorText(code) {
    if (code === "wrong_password") return "كلمة السر غلط. جرّب تاني.";
    if (code === "no_password_set") return "لسه مفيش كلمة سر متسجلة في السكريبت. المعلّم لازم يحطها في سطر TEACHER_PASSWORD وينشر نسخة جديدة.";
    if (code === "too_many") return "محاولات كتير غلط. استنى شوية وجرّب تاني.";
    if (code === "busy") return "السيرفر مشغول دلوقتي. استنى لحظة وجرّب تاني.";
    if (code === "no_endpoint") return "الصفحة مش متوصّلة بالسكريبت لسه (RESULTS_ENDPOINT فاضي في exams.js).";
    if (code === "unknown_action") return "السكريبت اللي منشور لسه النسخة القديمة. لازم تلزق كود النسخة ١٤ في Apps Script وتعمل Deploy من جديد.";
    if (code === "need_password") return "الجلسة خلصت. اكتب كلمة السر تاني.";
    if (code === "network") return "مش عارف أوصل للسيرفر. اتأكد من النت وجرّب تاني.";
    return "حصلت مشكلة. جرّب تاني.";
  }

  function replyError(code) {
    if (code === "short_message") return "اكتب الرد الأول.";
    if (code === "no_message") return "الرسالة دي مش موجودة في الشيت (ممكن تكون اتمسحت).";
    if (code === "busy") return "السيرفر مشغول دلوقتي. جرّب تاني بعد لحظة.";
    if (code === "network") return "مش عارف أوصل للسيرفر. اتأكد من النت وجرّب تاني.";
    if (code === "need_password" || code === "wrong_password" || code === "too_many" || code === "no_password_set") {
      return "الجلسة خلصت. اكتب كلمة السر تاني.";
    }
    return "الرد مابعتش. جرّب تاني.";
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

  function tabsBar() {
    var bar = el("div", "admin-tabs");
    bar.setAttribute("role", "tablist");
    [["results", "النتايج"], ["messages", "الرسايل"]].forEach(function (pair) {
      var button = el("button", "admin-tab", pair[1]);
      button.type = "button";
      button.setAttribute("role", "tab");
      button.setAttribute("data-tab", pair[0]);
      button.setAttribute("aria-selected", state.tab === pair[0] ? "true" : "false");
      button.addEventListener("click", function () {
        if (state.tab === pair[0]) return;
        state.tab = pair[0];
        renderTab();
      });
      if (pair[0] === "messages") {
        var badge = el("span", "admin-tab-badge", "");
        badge.setAttribute("data-badge", "messages");
        badge.hidden = true;
        button.appendChild(badge);
      }
      bar.appendChild(button);
    });
    return bar;
  }

  function paintTabs() {
    if (!tabsEl) return;
    var buttons = tabsEl.querySelectorAll("[data-tab]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.setAttribute("aria-selected", button.getAttribute("data-tab") === state.tab ? "true" : "false");
    });
    var badge = tabsEl.querySelector("[data-badge=messages]");
    if (badge) {
      var count = state.msgCount || state.messages.length;
      badge.textContent = ar(count);
      badge.hidden = !count;
    }
  }

  function renderApp() {
    ledeEl.textContent = "نتايج الطلبة اللي وصلت الشيت، ورسايلهم.";
    notice("");
    screenEl.innerHTML = "";
    tbodyEl = null;
    metaEl = null;
    msgListEl = null;

    var card = el("section", "admin-card admin-card-wide");

    tabsEl = tabsBar();
    card.appendChild(tabsEl);

    var bar = el("div", "admin-toolbar");
    metaEl = el("p", "admin-meta-line", "");
    var refresh = el("button", "admin-refresh", "تحديث");
    refresh.type = "button";
    refresh.addEventListener("click", function () {
      if (refresh.disabled) return;
      refresh.disabled = true;
      refresh.textContent = "بنحدّث…";
      loadAll().catch(function () {}).then(function () {
        refresh.disabled = false;
        refresh.textContent = "تحديث";
      });
    });
    bar.appendChild(metaEl);
    bar.appendChild(refresh);
    card.appendChild(bar);

    bodyEl = el("div", "admin-tab-body");
    card.appendChild(bodyEl);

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
      state.messages = [];
      state.msgCount = 0;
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
        "النتايج والرسايل بتتجاب من شيت النتائج كل مرة تدوس «تحديث». التصحيح اليدوي بيتعمل في الشيت زي الأول."
      )
    );

    screenEl.appendChild(card);

    renderTab();
    loadAll();
  }

  function renderTab() {
    if (!bodyEl) return;
    bodyEl.innerHTML = "";
    tbodyEl = null;
    msgListEl = null;
    if (state.tab === "messages") renderMessagesBody();
    else renderResultsBody();
    paintTabs();
    paintMeta();
  }

  /* ---------- تاب النتايج ---------- */

  function renderResultsBody() {
    var search = el("input", "admin-input admin-search");
    search.type = "search";
    search.placeholder = "ابحث بالاسم أو الامتحان";
    search.setAttribute("aria-label", "ابحث بالاسم أو الامتحان");
    search.autocomplete = "off";
    search.value = state.query;
    search.addEventListener("input", function () {
      state.query = search.value;
      renderRows();
    });
    bodyEl.appendChild(search);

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
    bodyEl.appendChild(wrap);

    if (!state.rows.length) loading("بنجيب النتايج…");
    else renderRows();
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
        loadAll();
      });
      td.appendChild(document.createElement("br"));
      td.appendChild(btn);
    }
    tr.appendChild(td);
    tbodyEl.appendChild(tr);
    if (metaEl && !keepMeta) metaEl.textContent = "";
  }

  function paintMeta() {
    if (!metaEl) return;
    var text;
    if (state.tab === "messages") {
      var total = state.msgCount || state.messages.length;
      text = total ? ar(total) + (total === 1 ? " رسالة" : " رسالة") : "";
    } else {
      var shown = filtered().length;
      var count = state.count || state.rows.length;
      text = shown === count
        ? ar(count) + " نتيجة"
        : ar(shown) + " من " + ar(count);
      if (!count) text = "";
    }
    if (text && state.updatedAt) text += " · آخر تحديث " + state.updatedAt;
    metaEl.textContent = text;
  }

  function renderRows() {
    if (!tbodyEl) return;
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
        pctCell.appendChild(el("span", "admin-pct", pct));
      } else {
        pctCell.appendChild(el("span", "admin-dash", "—"));
      }
      tr.appendChild(pctCell);

      var dateCell = el("td", "admin-cell-date");
      dateCell.setAttribute("data-label", "التاريخ");
      dateCell.appendChild(el("bdi", null, row.at || "—"));
      tr.appendChild(dateCell);

      var wrongCell = el("td", "admin-cell-wrong");
      wrongCell.setAttribute("data-label", "غلط");
      if (row.wrongCount == null || row.wrongCount === 0) {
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
    paintMeta();
  }

  /* ---------- تاب الرسايل ---------- */

  function renderMessagesBody() {
    msgListEl = el("ul", "msg-list");
    bodyEl.appendChild(msgListEl);
    renderMessages();
  }

  function renderMessages() {
    if (!msgListEl) return;
    msgListEl.innerHTML = "";

    if (!state.messages.length) {
      var empty = el(
        "li",
        "msg-empty",
        state.messagesError
          ? state.messagesError
          : "لسه مفيش رسايل من الطلبة. أي رسالة تتبعت من صفحة «ابعت رسالة» هتظهر هنا."
      );
      msgListEl.appendChild(empty);
      return;
    }

    state.messages.forEach(function (row) {
      var item = el("li", "msg-item");

      var head = el("div", "msg-item-head");
      head.appendChild(el("span", "msg-item-name", row.name || "طالب"));
      if (row.kind) head.appendChild(el("span", "msg-item-kind", row.kind));
      var time = el("time", "msg-item-time", row.at || "");
      /* التاريخ والوقت أرقام لاتينية: من غير dir=ltr الترتيب بيتقلب في صفحة عربية. */
      time.setAttribute("dir", "ltr");
      if (row.at) time.setAttribute("datetime", String(row.at).replace(" ", "T"));
      head.appendChild(time);
      item.appendChild(head);

      if (row.exam) item.appendChild(el("p", "msg-item-exam", "الامتحان: " + row.exam));
      var text = el("p", "msg-item-text", row.text || "");
      text.setAttribute("dir", "auto");
      item.appendChild(text);

      item.appendChild(replyBox(row));
      msgListEl.appendChild(item);
    });
  }

  /* خانة الرد: بتورّي الرد اللي اتبعت، وتحتها مكان الرد أو تعديله. */
  function replyBox(row) {
    var box = el("div", "msg-reply");

    if (row.reply) {
      var head = el("div", "msg-reply-head");
      head.appendChild(el("span", "msg-reply-label", "ردّك"));
      if (row.repliedAt) {
        var time = el("span", "msg-reply-time", row.repliedAt);
        time.setAttribute("dir", "ltr");
        head.appendChild(time);
      }
      box.appendChild(head);
      var shown = el("p", "msg-reply-text", row.reply);
      shown.setAttribute("dir", "auto");
      box.appendChild(shown);
    }

    var area = el("textarea", "admin-input msg-reply-input");
    area.rows = 2;
    area.maxLength = 1000;
    area.value = row.reply || "";
    area.placeholder = row.reply ? "عدّل ردك…" : "اكتب ردك هنا…";
    area.setAttribute("aria-label", "الرد على " + (row.name || "الطالب"));
    box.appendChild(area);

    var err = el("p", "admin-error", "");
    err.hidden = true;
    box.appendChild(err);

    var button = el("button", "admin-reply-btn", row.reply ? "عدّل الرد" : "ابعت الرد");
    button.type = "button";
    button.addEventListener("click", function () {
      if (button.disabled) return;
      var text = area.value.replace(/\s+$/, "").trim();
      if (!text) {
        err.textContent = "اكتب الرد الأول.";
        err.hidden = false;
        area.focus();
        return;
      }
      button.disabled = true;
      var label = button.textContent;
      button.textContent = "بنبعت…";
      err.hidden = true;

      post({ action: "reply", token: state.token, id: row.id || "", row: row.row || 0, text: text })
        .then(function (res) {
          button.disabled = false;
          if (!res || !res.ok) {
            var code = res && res.error;
            if (isAuthError(code)) {
              set(TOKEN_KEY, "");
              state.token = "";
              renderLogin(errorText(code));
              return;
            }
            button.textContent = label;
            err.textContent = replyError(code);
            err.hidden = false;
            return;
          }
          row.reply = text;
          row.repliedAt = res.at || "";
          renderMessages();
        });
    });
    box.appendChild(button);

    return box;
  }

  /* ---------- تحميل البيانات ---------- */

  function loadAll() {
    var version = ++requestVersion;
    var token = state.token;

    return Promise.all([askList(token), askMessages(token)]).then(function (results) {
      /* الجلسة اتقفلت أو اتغيرت والطلب ده بقى قديم — مفيش داعي نلمس الشاشة. */
      if (version !== requestVersion || token !== state.token) return;

      var list = results[0];
      var messages = results[1];

      var authCode = "";
      if (!list || !list.ok) {
        if (isAuthError(list && list.error)) authCode = list.error;
      }
      if (!messages || !messages.ok) {
        if (isAuthError(messages && messages.error)) authCode = messages.error;
      }
      if (authCode) {
        set(TOKEN_KEY, "");
        state.token = "";
        renderLogin(errorText(authCode));
        return;
      }

      if (list && list.ok) {
        state.rows = list.rows || [];
        state.count = Number(list.count || state.rows.length);
        state.pending = Number(list.pending || 0);
        state.updatedAt = clock();
      }

      /* السكريبت المنشور لسه مش فيه أكشن الرسايل (نسخة قديمة): النتايج تفضل
         شغالة، والرسايل تقول للمعلّم إنه محتاج ينشر النسخة الجديدة. */
      if (messages && messages.ok) {
        state.messages = messages.rows || [];
        state.msgCount = Number(messages.count || state.messages.length);
        state.messagesError = "";
      } else {
        state.messages = [];
        state.msgCount = 0;
        state.messagesError = messages && messages.error === "unknown_action"
          ? "الرسايل هتظهر هنا أول ما تتشغّل النسخة الجديدة من السكريبت (v13)."
          : errorText(messages && messages.error);
      }

      if (state.tab === "results") {
        if (list && list.ok) renderRows();
        else stateRow(errorText(list && list.error), true);
      } else {
        renderMessages();
      }
      paintTabs();
      paintMeta();
    });
  }

  function clock() {
    var d = new Date();
    return ar(("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2));
  }

  /* ---------- شاشة كلمة السر ---------- */

  function renderLogin(message) {
    ledeEl.textContent = "اكتب كلمة السر عشان تدخل.";
    notice("");
    tbodyEl = null;
    metaEl = null;
    msgListEl = null;
    bodyEl = null;
    tabsEl = null;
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
        state.tab = "results";
        state.rows = [];
        state.count = 0;
        state.pending = 0;
        state.messages = [];
        state.msgCount = 0;
        state.messagesError = "";
        state.query = "";
        state.updatedAt = "";
        set(TOKEN_KEY, state.token);
        renderApp();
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
    renderApp();
  } else {
    renderLogin();
  }
})();
